import { useState } from 'react'
import LoginForm from './components/LoginForm'
import SearchUsers from './components/SearchUsers'
import ResultPanel from './components/ResultPanel'
import './App.css'

const API_BASE = 'http://localhost:4000'

export default function App() {
  const [activeTab, setActiveTab] = useState('login')
  const [result, setResult]       = useState(null)
  const [loading, setLoading]     = useState(false)

  // ── Login handler ───────────────────────────────────────────
  const handleLogin = async ({ username, password, mode }) => {
    setLoading(true)
    setResult(null)
    const endpoint = `${API_BASE}/api/${mode}/login`
    const startTime = performance.now()
    try {
      const res  = await fetch(endpoint, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ username, password }),
      })
      const duration = Math.round(performance.now() - startTime)
      const data = await res.json()
      setResult({ ...data, endpoint, statusCode: res.status, duration })
    } catch (err) {
      const duration = Math.round(performance.now() - startTime)
      setResult({ success: false, message: err.message, duration })
    } finally {
      setLoading(false)
    }
  }

  // ── Search handler ───────────────────────────────────────────
  const handleSearch = async ({ search, mode }) => {
    setLoading(true)
    setResult(null)
    const endpoint = `${API_BASE}/api/${mode}/users?search=${encodeURIComponent(search)}`
    const startTime = performance.now()
    try {
      const res  = await fetch(endpoint)
      const duration = Math.round(performance.now() - startTime)
      const data = await res.json()
      setResult({ ...data, endpoint, statusCode: res.status, duration })
    } catch (err) {
      const duration = Math.round(performance.now() - startTime)
      setResult({ success: false, message: err.message, duration })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      {/* Header */}
      <header className="app-header">
        <div className="header-content">
          <span className="header-icon">🔐</span>
          <div>
            <h1>SQL Injection Demo</h1>
            <p>ExpressJS + PostgreSQL + React | Vulnerable vs Secured</p>
          </div>
        </div>
      </header>

      <main className="app-main">
        {/* Tab selector */}
        <div className="tab-bar">
          <button
            className={`tab-btn ${activeTab === 'login' ? 'active' : ''}`}
            onClick={() => { setActiveTab('login'); setResult(null) }}
          >
            🔑 Login Demo
          </button>
          <button
            className={`tab-btn ${activeTab === 'search' ? 'active' : ''}`}
            onClick={() => { setActiveTab('search'); setResult(null) }}
          >
            🔍 Search Demo
          </button>
        </div>

        <div className="demo-grid">
          {/* Left panel – input */}
          <div className="panel input-panel">
            {activeTab === 'login'
              ? <LoginForm  onSubmit={handleLogin}  loading={loading} />
              : <SearchUsers onSubmit={handleSearch} loading={loading} />
            }
          </div>

          {/* Right panel – result */}
          <div className="panel result-panel-wrapper">
            <ResultPanel result={result} loading={loading} />
          </div>
        </div>

        {/* Payload reference */}
        <div className="payload-box">
          <h3>⚡ SQLi Payload Quick Reference (Đầy đủ các kỹ thuật tấn công)</h3>
          <div className="payload-grid">
            <div className="payload-item">
              <span className="payload-label">1. In-band: Auth Bypass (Comment)</span>
              <code>admin' --</code>
            </div>
            <div className="payload-item">
              <span className="payload-label">1. In-band: UNION Dump Table</span>
              <code>' UNION SELECT id,username,password FROM users --</code>
            </div>
            <div className="payload-item">
              <span className="payload-label">2. Blind: Boolean-based (True/False)</span>
              <code>admin' AND 1=1 --  vs  admin' AND 1=2 --</code>
            </div>
            <div className="payload-item">
              <span className="payload-label">2. Blind: Time-based (pg_sleep 3s)</span>
              <code>admin' AND (SELECT pg_sleep(3)) IS NULL --</code>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

