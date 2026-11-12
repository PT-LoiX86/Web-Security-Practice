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
    try {
      const res  = await fetch(endpoint, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ username, password }),
      })
      const data = await res.json()
      setResult({ ...data, endpoint, statusCode: res.status })
    } catch (err) {
      setResult({ success: false, message: err.message })
    } finally {
      setLoading(false)
    }
  }

  // ── Search handler ───────────────────────────────────────────
  const handleSearch = async ({ search, mode }) => {
    setLoading(true)
    setResult(null)
    const endpoint = `${API_BASE}/api/${mode}/users?search=${encodeURIComponent(search)}`
    try {
      const res  = await fetch(endpoint)
      const data = await res.json()
      setResult({ ...data, endpoint, statusCode: res.status })
    } catch (err) {
      setResult({ success: false, message: err.message })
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
          <h3>⚡ SQLi Payload Quick Reference</h3>
          <div className="payload-grid">
            <div className="payload-item">
              <span className="payload-label">Auth Bypass (comment)</span>
              <code>admin' --</code>
            </div>
            <div className="payload-item">
              <span className="payload-label">Auth Bypass (always-true)</span>
              <code>' OR '1'='1' --</code>
            </div>
            <div className="payload-item">
              <span className="payload-label">Auth Bypass (or true)</span>
              <code>' OR 1=1 --</code>
            </div>
            <div className="payload-item">
              <span className="payload-label">UNION Dump (search)</span>
              <code>' UNION SELECT id,username,password FROM users --</code>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

