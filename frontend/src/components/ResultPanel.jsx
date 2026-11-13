export default function ResultPanel({ result, loading }) {
  if (loading) {
    return (
      <div className="result-wrapper loading">
        <div className="spinner">⏳</div>
        <p>Đang gửi request...</p>
      </div>
    )
  }

  if (!result) {
    return (
      <div className="result-wrapper empty">
        <div className="empty-icon">📭</div>
        <p>Kết quả sẽ hiển thị tại đây.</p>
        <p className="empty-hint">Thử một payload SQLi với chế độ Vulnerable!</p>
      </div>
    )
  }

  const isSuccess = result.success
  const hasQuery  = result.executedQuery

  return (
    <div className={`result-wrapper ${isSuccess ? 'success' : 'failure'}`}>
      <h3 className="result-title">
        {isSuccess ? '✅ Kết quả' : '❌ Phản hồi'}
      </h3>

      {/* Status badge */}
      <div className="status-row">
        <span className={`badge ${isSuccess ? 'badge-success' : 'badge-fail'}`}>
          {isSuccess ? 'SUCCESS' : 'FAILED / ERROR'}
        </span>
        {result.statusCode && (
          <span className="badge badge-code">HTTP {result.statusCode}</span>
        )}
        {typeof result.duration === 'number' && (
          <span className={`badge ${result.duration >= 2000 ? 'badge-time-alert' : 'badge-time'}`}>
            ⏱️ {result.duration} ms
          </span>
        )}
      </div>

      {result.duration >= 2000 && (
        <div className="time-alert-box">
          ⚠️ <strong>Time-based Blind SQL Injection phát hiện:</strong> Database mất hơn <strong>{result.duration}ms (~{Math.round(result.duration/1000)}s)</strong> để phản hồi do hàm <code>pg_sleep()</code> được thực thi trên server!
        </div>
      )}

      {/* Message */}
      {result.message && (
        <div className="result-message">{result.message}</div>
      )}

      {/* Endpoint */}
      {result.endpoint && (
        <div className="result-section">
          <label>📡 Endpoint:</label>
          <code className="endpoint-code">{result.endpoint}</code>
        </div>
      )}

      {/* ⚠️ Executed query – the key evidence for the demo */}
      {hasQuery && (
        <div className="result-section query-section">
          <label>⚠️ Query thực thi trên DB:</label>
          <pre className="query-block">{result.executedQuery}</pre>
          <p className="query-warning">
            👆 Đây là câu SQL thực tế được gửi tới PostgreSQL.
            Nếu query bị biến dạng bởi input → <strong>SQLi thành công!</strong>
          </p>
        </div>
      )}

      {/* User data returned */}
      {result.user && (
        <div className="result-section">
          <label>👤 User data trả về:</label>
          <pre className="json-block">{JSON.stringify(result.user, null, 2)}</pre>
        </div>
      )}

      {/* Search data */}
      {result.data && (
        <div className="result-section">
          <label>📋 Data trả về ({result.count} rows):</label>
          <pre className="json-block">{JSON.stringify(result.data, null, 2)}</pre>
        </div>
      )}

      {/* DB error leak */}
      {result.error && (
        <div className="result-section error-section">
          <label>🚨 DB Error Leak (Information Disclosure!):</label>
          <pre className="error-block">{result.error}</pre>
        </div>
      )}
    </div>
  )
}

