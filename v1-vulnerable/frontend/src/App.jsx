import { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';
const SAMPLE_XSS_PAYLOAD = "<img src=x onerror=alert('XSS')>";

function generateSessionToken() {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export default function App() {
  const [comments, setComments] = useState([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchComments = async () => {
    try {
      setError('');
      const res = await fetch(`${API_URL}/api/comments`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load comments');
      }
      setComments(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (
      !document.cookie.includes('session_id=') ||
      document.cookie.includes('VICTIM_SESSION_SECRET_987654')
    ) {
      document.cookie = `session_id=${generateSessionToken()}; path=/; SameSite=Lax`;
    }
    fetchComments();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;

    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit comment');
      }
      setContent('');
      await fetchComments();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="container">
      <div className="banner banner-vulnerable">
        <strong>Version 1 — Unprotected (Vulnerable to Stored XSS):</strong>{' '}
        Comments are stored without sanitization and rendered with{' '}
        <code>dangerouslySetInnerHTML</code>.
      </div>

      <h1>Comment Board</h1>
      <p className="subtitle">
        Stored XSS Simulation — Educational &amp; Security Testing Demo
      </p>
      <p className="subtitle" style={{ fontSize: '0.85rem', marginTop: '-1rem' }}>
        Đang đăng nhập: <strong>Victim</strong> (<code>session_id</code> đã lưu trong Cookie)
      </p>

      <form className="comment-form" onSubmit={handleSubmit}>
        <label htmlFor="comment-input">Post a Comment</label>
        <textarea
          id="comment-input"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write a comment... (Try <img src=x onerror=alert('XSS')>)"
          required
        />
        <div className="form-actions">
          <button className="btn-primary" type="submit" disabled={loading}>
            {loading ? 'Posting...' : 'Submit Comment'}
          </button>
          <button
            className="btn-secondary"
            type="button"
            onClick={() => setContent(SAMPLE_XSS_PAYLOAD)}
          >
            Insert Sample XSS Payload
          </button>
        </div>
      </form>

      {error && <div className="error-box">{error}</div>}

      <section className="comments-section">
        <h2>Comments ({comments.length})</h2>
        {comments.length === 0 ? (
          <p className="empty-state">No comments yet. Be the first to post!</p>
        ) : (
          <div className="comment-list">
            {comments.map((comment) => (
              <article key={comment.id} className="comment-card">
                <div className="comment-meta">
                  #{comment.id} • {new Date(comment.created_at).toLocaleString()}
                </div>
                {/* VULNERABILITY: Rendering raw HTML from the database via dangerouslySetInnerHTML
                    allows any stored JavaScript payload (e.g., onerror handlers) to execute in the browser. */}
                <div
                  className="comment-content"
                  dangerouslySetInnerHTML={{ __html: comment.content }}
                />
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
