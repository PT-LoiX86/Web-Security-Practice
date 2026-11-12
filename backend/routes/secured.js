// ============================================================
//  routes/secured.js
//
//  ✅  SECURED – Parameterized Queries (Prepared Statements)
//
//  Cơ chế phòng ngừa:
//  1. Tách biệt hoàn toàn CODE (cấu trúc SQL) và DATA (input user).
//  2. pg driver gửi query template và parameters riêng biệt tới DB.
//  3. PostgreSQL compile query trước, sau đó bind data → không thể
//     thay đổi cấu trúc SQL dù input chứa ký tự đặc biệt.
// ============================================================
const express = require('express');
const router  = express.Router();
const pool    = require('../db');

/**
 * POST /api/secured/login
 *
 * Body: { username: string, password: string }
 *
 * ✅ SECURED: Parameterized Query
 *    Dù username = admin' --
 *    PostgreSQL coi toàn bộ chuỗi đó là giá trị của $1 (literal string)
 *    → không tìm thấy user nào khớp → đăng nhập thất bại đúng như mong đợi.
 */
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  // ================================================================
  // ✅ AN TOÀN – Parameterized Query: $1, $2 là placeholders
  //    pg library tự động escape và bind giá trị an toàn
  // ================================================================
  const query  = `SELECT * FROM users
                  WHERE username = $1
                    AND password = $2`;
  const values = [username, password]; // Data tách biệt hoàn toàn khỏi SQL
  // ================================================================

  console.log('[SECURED] Parameterized query with values:', values);

  try {
    const result = await pool.query(query, values);

    if (result.rows.length > 0) {
      const user = result.rows[0];
      return res.json({
        success: true,
        message: `Đăng nhập thành công! Chào, ${user.username} (role: ${user.role})`,
        user: {
          id:       user.id,
          username: user.username,
          role:     user.role,
          email:    user.email,
        },
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Sai tên đăng nhập hoặc mật khẩu.',
    });

  } catch (err) {
    // ✅ Không leak chi tiết lỗi DB ra ngoài
    console.error('[SECURED] DB Error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error. Please try again later.',
      // Không trả về err.message – tránh information disclosure
    });
  }
});

/**
 * GET /api/secured/users?search=...
 *
 * ✅ SECURED: Parameterized LIKE query
 *    Payload UNION-based sẽ được xử lý như literal string → an toàn.
 */
router.get('/users', async (req, res) => {
  const { search } = req.query;

  // ================================================================
  // ✅ AN TOÀN – % được nối trong JS, giá trị vẫn là parameter
  // ================================================================
  const query  = `SELECT id, username, email FROM users
                  WHERE username LIKE $1`;
  const values = [`%${search}%`]; // Pattern được tạo trong JS, không trong SQL
  // ================================================================

  console.log('[SECURED] Search query with values:', values);

  try {
    const result = await pool.query(query, values);
    return res.json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (err) {
    console.error('[SECURED] DB Error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
});

module.exports = router;

