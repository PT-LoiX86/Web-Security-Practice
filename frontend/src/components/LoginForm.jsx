import { useState } from 'react'

const PAYLOADS = [
  { label: "Normal login", username: "alice", password: "Alice!pass1" },
  { label: "Bypass: admin' --", username: "admin' --", password: "anything" },
  { label: "Bypass: OR 1=1", username: "' OR 1=1 --", password: "x" },
  { label: "Bypass: OR '1'='1'", username: "admin", password: "' OR '1'='1" },
]

export default function LoginForm({ onSubmit, loading }) {
  const [mode,     setMode]     = useState('vulnerable')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  const applyPayload = (p) => {
    setUsername(p.username)
    setPassword(p.password)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({ username, password, mode })
  }

  return (
    <div className="form-wrapper">
      <h2 className="form-title">🔑 Login Demo</h2>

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

      {/* Mode description */}
      <div className={`mode-desc ${mode}`}>
        {mode === 'vulnerable'
          ? '⚠️ Sử dụng String Concatenation – dễ bị SQL Injection!'
          : '🛡️ Sử dụng Parameterized Query – an toàn hoàn toàn!'
        }
      </div>

      {/* Quick payload buttons */}
      <div className="payload-shortcuts">
        <p className="shortcut-label">⚡ Quick Payloads:</p>
        {PAYLOADS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="shortcut-btn"
            onClick={() => applyPayload(p)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Login form */}
      <form onSubmit={handleSubmit} className="login-form">
        <div className="field">
          <label>Username</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. admin' --"
            required
          />
        </div>
        <div className="field">
          <label>Password</label>
          <input
            type="text"  // text thay vì password để thấy payload rõ
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="e.g. anything"
            required
          />
        </div>
        <button type="submit" className="submit-btn" disabled={loading}>
          {loading ? '⏳ Đang xử lý...' : `🚀 Gửi tới ${mode === 'vulnerable' ? '❌ Vulnerable' : '✅ Secured'} API`}
        </button>
      </form>
    </div>
  )
}

