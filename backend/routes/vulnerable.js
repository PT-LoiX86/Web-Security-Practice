// ============================================================
//  routes/vulnerable.js
//
//  ⚠️  VULNERABLE – SQL INJECTION (String Concatenation)
//  KHÔNG BAO GIỜ dùng pattern này trong production!
//
//  Lỗi cốt lõi: input của user được nối thẳng vào query string
//  → kẻ tấn công kiểm soát được cú pháp SQL thực thi trên DB.
// ============================================================
const express = require('express');
const router  = express.Router();
const pool    = require('../db');

/**
 * POST /api/vulnerable/login
 *
 * Body: { username: string, password: string }
 *
 * ❌ VULNERABLE: String Concatenation Query
 *    Nếu username = admin' --
 *    Query trở thành:
 *      SELECT * FROM users
 *      WHERE username = 'admin' --' AND password = '...'
 *    Phần AND password bị comment out → bypass hoàn toàn!
 */
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  // ================================================================
  // ❌ DÒNG LỖI – nối chuỗi trực tiếp, KHÔNG escape input
  // ================================================================
  const query = `SELECT * FROM users
                 WHERE username = '${username}'
                   AND password = '${password}'`;
  // ================================================================

  console.log('[VULNERABLE] Executing query:\n', query); // Log để demo rõ query bị inject

  try {
    const result = await pool.query(query);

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
        // Trả về query đã thực thi để demo rõ injection
        executedQuery: query,
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Sai tên đăng nhập hoặc mật khẩu.',
      executedQuery: query,
    });

  } catch (err) {
    // Lỗi DB được trả về nguyên văn → information disclosure!
    return res.status(500).json({
      success: false,
      message: 'Database error',
      error: err.message,         // ⚠️ Leak thông tin DB cho attacker
      executedQuery: query,
    });
  }
});

/**
 * GET /api/vulnerable/users?search=...
 *
 * ❌ VULNERABLE: UNION-based SQLi để dump toàn bộ bảng
 *    Payload ví dụ:
 *      ?search=' UNION SELECT id,username,password,role,email,created_at FROM users--
 */
router.get('/users', async (req, res) => {
  const { search } = req.query;

  // ================================================================
  // ❌ DÒNG LỖI – nối chuỗi trực tiếp
  // ================================================================
  const query = `SELECT id, username, email FROM users
                 WHERE username LIKE '%${search}%'`;
  // ================================================================

  console.log('[VULNERABLE] Search query:\n', query);

  try {
    const result = await pool.query(query);
    return res.json({
      success: true,
      count: result.rows.length,
      data: result.rows,
      executedQuery: query,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err.message,
      executedQuery: query,
    });
  }
});

module.exports = router;

