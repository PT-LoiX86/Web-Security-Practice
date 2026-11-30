import crypto from "node:crypto";
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db/index.js";
import { ipLoginRateLimiter } from "../middleware/rateLimiter.js";
import { sendMfaOtpEmail } from "../services/mailer.js";

const router = express.Router();
const BCRYPT_ROUNDS = 10;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const OTP_TTL_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 3;
const EMAIL_COOLDOWN_SECONDS = 60;

// Precomputed dummy hash to prevent timing-based username enumeration
const DUMMY_BCRYPT_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8.2M6R0xG9vX9zQ1wE3rT5yU7iO9pA";

function signToken(account) {
  return jwt.sign(
    { sub: account.id, username: account.username },
    process.env.JWT_SECRET,
    { expiresIn: "2h" },
  );
}

function hashOtp(otp) {
  return crypto
    .createHmac("sha256", process.env.OTP_SECRET || "fallback_otp_secret")
    .update(String(otp))
    .digest("hex");
}

function maskEmail(email) {
  const [local, domain] = email.split("@");
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

router.post("/register", async (req, res) => {
  const { username, email, password, fullName, roleTitle, bio } = req.body;

  if (!username || !email || !password || !fullName) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const accRes = await pool.query(
      `INSERT INTO account (username, email, password_hash, known_ips)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email`,
      [username.trim(), email.trim(), passwordHash, [req.effectiveClientIp]],
    );

    const account = accRes.rows[0];
    await pool.query(
      `INSERT INTO profile (account_id, full_name, role_title, bio)
       VALUES ($1, $2, $3, $4)`,
      [
        account.id,
        fullName.trim(),
        (roleTitle || "Member").trim(),
        (bio || "").trim(),
      ],
    );

    console.log(
      `[AUTH] Registered new user: ${account.username} (trusted IP: ${req.effectiveClientIp})`,
    );
    res.status(201).json({
      token: signToken(account),
      user: account,
    });
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ message: "Username or email already exists" });
    }
    console.error("[AUTH] Register error:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post("/login", ipLoginRateLimiter, async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: "Incorrect login credentials" });
  }

  try {
    const result = await pool.query(
      `SELECT id, username, email, password_hash, failed_attempts, locked_until, known_ips
       FROM account
       WHERE username = $1 OR email = $1`,
      [username.trim()],
    );

    const account = result.rows[0] || null;

    // Constant-time password check even when username does not exist
    const hashToVerify = account ? account.password_hash : DUMMY_BCRYPT_HASH;
    const passwordValid = await bcrypt.compare(password, hashToVerify);

    if (!account) {
      console.log(
        `[AUTH] Failed login (unknown user: "${username}") from ${req.effectiveClientIp}`,
      );
      return res.status(401).json({ message: "Incorrect login credentials" });
    }

    // Check per-account lockout without revealing account state to the caller
    if (account.locked_until && new Date(account.locked_until) > new Date()) {
      console.log(
        `[LOCKOUT] Blocked login for locked account "${account.username}" from ${req.effectiveClientIp}`,
      );
      return res.status(401).json({ message: "Incorrect login credentials" });
    }

    if (!passwordValid) {
      const nextAttempts = account.failed_attempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;

      await pool.query(
        `UPDATE account
         SET failed_attempts = $1,
             locked_until = CASE WHEN $2 THEN NOW() + ($3 || ' minutes')::INTERVAL ELSE NULL END
         WHERE id = $4`,
        [nextAttempts, shouldLock, LOCKOUT_MINUTES, account.id],
      );

      if (shouldLock) {
        console.log(
          `[LOCKOUT] Account "${account.username}" LOCKED after ${nextAttempts} failed attempts`,
        );
      } else {
        console.log(
          `[AUTH] Failed login (wrong password) for "${account.username}" (${nextAttempts}/${MAX_FAILED_ATTEMPTS}) from ${req.effectiveClientIp}`,
        );
      }

      // DEFENSE 1: Uniform error message prevents account enumeration
      return res.status(401).json({ message: "Incorrect login credentials" });
    }

    // Credentials are valid -> reset failed attempts
    await pool.query(
      `UPDATE account SET failed_attempts = 0, locked_until = NULL WHERE id = $1`,
      [account.id],
    );

    // DEFENSE 2: Check if effective IP is already trusted for this account
    const isKnownIp = (account.known_ips || []).includes(req.effectiveClientIp);

    if (isKnownIp) {
      console.log(
        `[AUTH] SUCCESS login from known IP (${req.effectiveClientIp}) for "${account.username}"`,
      );
      return res.json({
        token: signToken(account),
        user: {
          id: account.id,
          username: account.username,
          email: account.email,
        },
      });
    }

    // DEFENSE 3: Per-account email cooldown prevents SMTP spam/throttling
    const recentChallenge = await pool.query(
      `SELECT id FROM mfa_challenges
       WHERE account_id = $1
         AND created_at > NOW() - ($2 || ' seconds')::INTERVAL
       LIMIT 1`,
      [account.id, EMAIL_COOLDOWN_SECONDS],
    );

    if (recentChallenge.rows.length > 0) {
      console.log(
        `[MFA] Email cooldown active for "${account.username}" - skipped duplicate OTP email`,
      );
      return res.status(429).json({
        message:
          "A verification code was already sent recently. Please wait 60 seconds before retrying.",
      });
    }

    // Invalidate previous unconsumed OTP challenges for this account
    await pool.query(
      `UPDATE mfa_challenges SET consumed = TRUE WHERE account_id = $1 AND consumed = FALSE`,
      [account.id],
    );

    // Generate single-use 6-digit OTP and store only its HMAC-SHA256 hash
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpHashed = hashOtp(otpCode);

    const challengeRes = await pool.query(
      `INSERT INTO mfa_challenges (account_id, otp_hash, pending_ip, expires_at)
       VALUES ($1, $2, $3, NOW() + ($4 || ' minutes')::INTERVAL)
       RETURNING id`,
      [account.id, otpHashed, req.effectiveClientIp, OTP_TTL_MINUTES],
    );

    sendMfaOtpEmail({
      toEmail: account.email,
      username: account.username,
      otpCode,
      clientIp: req.effectiveClientIp,
    })
      .then(() => {
        console.log(
          `[MFA] Strange IP (${req.effectiveClientIp}) detected for "${account.username}". Hashed OTP stored & emailed to ${account.email}`,
        );
      })
      .catch((mailErr) => {
        console.error(
          `[MFA-MAIL-ERROR] Failed to email OTP to ${account.email}:`,
          mailErr.message,
        );
      });

    return res.status(202).json({
      mfaRequired: true,
      challengeId: challengeRes.rows[0].id,
      maskedEmail: maskEmail(account.email),
      message:
        "Unrecognized IP address detected. Enter the 6-digit verification code sent to your email.",
    });
  } catch (err) {
    console.error("[AUTH] Login error:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post("/verify-mfa", async (req, res) => {
  const { challengeId, otp } = req.body;

  if (!challengeId || !otp) {
    return res
      .status(400)
      .json({ message: "Challenge ID and 6-digit code are required" });
  }

  try {
    const resChallenge = await pool.query(
      `SELECT c.id, c.account_id, c.otp_hash, c.pending_ip, c.attempt_count, c.expires_at, c.consumed,
              a.username, a.email
       FROM mfa_challenges c
       JOIN account a ON a.id = c.account_id
       WHERE c.id = $1`,
      [challengeId],
    );

    if (resChallenge.rows.length === 0) {
      return res
        .status(400)
        .json({ message: "Invalid verification challenge" });
    }

    const challenge = resChallenge.rows[0];

    if (challenge.consumed || new Date(challenge.expires_at) <= new Date()) {
      return res.status(400).json({
        message: "Verification code has expired or already been used",
      });
    }

    if (challenge.attempt_count >= OTP_MAX_ATTEMPTS) {
      await pool.query(
        `UPDATE mfa_challenges SET consumed = TRUE WHERE id = $1`,
        [challenge.id],
      );
      return res.status(401).json({
        message: "Maximum verification attempts exceeded. Please log in again.",
      });
    }

    const submittedHash = hashOtp(otp.trim());
    const isMatch = crypto.timingSafeEqual(
      Buffer.from(submittedHash, "hex"),
      Buffer.from(challenge.otp_hash, "hex"),
    );

    if (!isMatch) {
      const nextCount = challenge.attempt_count + 1;
      const exhausted = nextCount >= OTP_MAX_ATTEMPTS;

      await pool.query(
        `UPDATE mfa_challenges
         SET attempt_count = $1, consumed = $2
         WHERE id = $3`,
        [nextCount, exhausted, challenge.id],
      );

      console.log(
        `[MFA] Invalid OTP attempt (${nextCount}/${OTP_MAX_ATTEMPTS}) for "${challenge.username}"`,
      );
      return res.status(401).json({
        message: exhausted
          ? "Too many invalid attempts. Challenge invalidated."
          : `Invalid verification code (${OTP_MAX_ATTEMPTS - nextCount} attempts left).`,
      });
    }

    // Mark OTP single-use consumed and trust the new IP
    await pool.query(
      `UPDATE mfa_challenges SET consumed = TRUE WHERE id = $1`,
      [challenge.id],
    );
    await pool.query(
      `UPDATE account
       SET known_ips = array_append(known_ips, $1)
       WHERE id = $2 AND NOT ($1 = ANY(known_ips))`,
      [challenge.pending_ip, challenge.account_id],
    );

    console.log(
      `[MFA] Verified OTP for "${challenge.username}". Added ${challenge.pending_ip} to known_ips`,
    );

    return res.json({
      token: signToken({
        id: challenge.account_id,
        username: challenge.username,
      }),
      user: {
        id: challenge.account_id,
        username: challenge.username,
        email: challenge.email,
      },
    });
  } catch (err) {
    console.error("[MFA] Verify error:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

export default router;
