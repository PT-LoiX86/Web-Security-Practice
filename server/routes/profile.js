import express from "express";
import { pool } from "../db/index.js";
import { requireAuth } from "../middleware/authJwt.js";

const router = express.Router();

router.get("/me", requireAuth, async (req, res) => {
  const result = await pool.query(
    `SELECT a.id, a.username, a.email, a.known_ips, a.created_at,
            p.full_name, p.role_title, p.bio
     FROM account a
     JOIN profile p ON p.account_id = a.id
     WHERE a.id = $1`,
    [req.user.sub],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ message: "Profile not found" });
  }

  res.json({
    profile: result.rows[0],
    currentIp: req.effectiveClientIp,
    realIp: req.realClientIp,
  });
});

export default router;
