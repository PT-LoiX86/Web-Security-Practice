import { useState } from 'react'

const SEARCH_PAYLOADS = [
  { label: 'Normal search', search: 'alice' },
  { label: "In-band: UNION dump users", search: "' UNION SELECT id,username,password FROM users--" },
  { label: "Blind Time: pg_sleep(3s)", search: "x' OR (SELECT pg_sleep(3)) IS NULL --" },
]

export default function SearchUsers({ onSubmit, loading }) {
  const [mode,   setMode]   = useState('vulnerable')
  const [search, setSearch] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({ search, mode })
  }

  return (
    <div className="form-wrapper">
      <h2 className="form-title">🔍 Search Demo</h2>

      {/* Mode toggle */}
      <div className="mode-toggle">
        <button
          className={`mode-btn vulnerable ${mode === 'vulnerable' ? 'active' : ''}`}
          onClick={() => setMode('vulnerable')}
          type="button"
        >
          ❌ Vulnerable
        </button>
        <button
          className={`mode-btn secured ${mode === 'secured' ? 'active' : ''}`}
          onClick={() => setMode('secured')}
          type="button"
        >
          ✅ Secured
        </button>
      </div>

      <div className={`mode-desc ${mode}`}>
        {mode === 'vulnerable'
          ? '⚠️ LIKE query nối chuỗi – UNION-based SQLi có thể dump toàn bộ DB!'
          : '🛡️ Parameterized LIKE query – payload được xử lý như literal string!'
        }
      </div>

      {/* Quick payloads */}
      <div className="payload-shortcuts">
        <p className="shortcut-label">⚡ Quick Payloads:</p>
        {SEARCH_PAYLOADS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="shortcut-btn"
            onClick={() => setSearch(p.search)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Search form */}
      <form onSubmit={handleSubmit} className="login-form">
        <div className="field">
          <label>Search keyword</label>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. alice hoặc UNION payload"
          />
        </div>
        <button type="submit" className="submit-btn" disabled={loading}>
          {loading ? '⏳ Đang xử lý...' : `🔎 Tìm kiếm qua ${mode === 'vulnerable' ? '❌ Vulnerable' : '✅ Secured'} API`}
        </button>
      </form>
    </div>
  )
}

