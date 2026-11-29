import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db/index.js";

const router = express.Router();
const BCRYPT_ROUNDS = 10;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

function signToken(account) {
  return jwt.sign(
    { sub: account.id, username: account.username },
    process.env.JWT_SECRET,
    { expiresIn: "2h" },
  );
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

    console.log(`[AUTH] Registered new user: ${account.username}`);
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

router.post("/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res
      .status(400)
      .json({ message: "Username and password are required" });
  }

  try {
    const result = await pool.query(
      `SELECT id, username, email, password_hash, failed_attempts, locked_until
       FROM account
       WHERE username = $1 OR email = $1`,
      [username.trim()],
    );

    // VULNERABILITY 1: Specific error reveals whether the username exists
    if (result.rows.length === 0) {
      console.log(
        `[AUTH] Failed login (Username not exist): "${username}" from ${req.effectiveClientIp}`,
      );
      return res.status(401).json({ message: "Username not exist" });
    }

    const account = result.rows[0];

    // Per-account lockout (defeats vertical brute-force, bypassed by horizontal spray)
    if (account.locked_until && new Date(account.locked_until) > new Date()) {
      console.log(
        `[LOCKOUT] Blocked login for locked account: "${account.username}"`,
      );
      return res.status(423).json({
        message: `Account locked due to ${MAX_FAILED_ATTEMPTS} failed attempts. Try again later.`,
      });
    }

    const passwordValid = await bcrypt.compare(password, account.password_hash);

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
          `[AUTH] Failed login (Incorrect password) for "${account.username}" (${nextAttempts}/${MAX_FAILED_ATTEMPTS}) from ${req.effectiveClientIp}`,
        );
      }

      // VULNERABILITY 2: Specific error confirms valid username with wrong password
      return res.status(401).json({ message: "Incorrect password" });
    }

    // Reset failed attempts on valid login
    await pool.query(
      `UPDATE account SET failed_attempts = 0, locked_until = NULL WHERE id = $1`,
      [account.id],
    );

    // VULNERABILITY 3: No IP rate limit & no new-IP MFA verification
    console.log(
      `[AUTH] SUCCESS login for "${account.username}" from ${req.effectiveClientIp}`,
    );
    return res.json({
      token: signToken(account),
      user: {
        id: account.id,
        username: account.username,
        email: account.email,
      },
    });
  } catch (err) {
    console.error("[AUTH] Login error:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

export default router;
