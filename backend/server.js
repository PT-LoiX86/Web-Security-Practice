// ============================================================
//  server.js – Entry point (ExpressJS)
// ============================================================
require('dotenv').config();
const express         = require('express');
const cors            = require('cors');
const vulnerableRoute = require('./routes/vulnerable');
const securedRoute    = require('./routes/secured');

const app  = express();
const PORT = process.env.PORT || 4000;

// ── Middleware ──────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ── Routes ──────────────────────────────────────────────────
app.use('/api/vulnerable', vulnerableRoute);  // ❌ Vulnerable endpoints
app.use('/api/secured',    securedRoute);     // ✅ Secured endpoints

// ── Health check ────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    endpoints: {
      vulnerable_login:  'POST /api/vulnerable/login',
      vulnerable_search: 'GET  /api/vulnerable/users?search=...',
      secured_login:     'POST /api/secured/login',
      secured_search:    'GET  /api/secured/users?search=...',
    },
  });
});

// ── 404 handler ─────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ── Start ────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀  Server running at http://localhost:${PORT}`);
  console.log(`📋  Health check: http://localhost:${PORT}/health`);
  console.log(`\n❌  Vulnerable: POST http://localhost:${PORT}/api/vulnerable/login`);
  console.log(`✅  Secured:    POST http://localhost:${PORT}/api/secured/login\n`);
});

