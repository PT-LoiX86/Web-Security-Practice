import { useCallback, useEffect, useMemo, useState } from "react";

const scenarioDetails = {
  horizontal: {
    label: "Horizontal password spray",
    tag: "Round-by-round · Filter + Spray",
    detail:
      "Sprays each saved password across all saved usernames/emails per round, pruning missing users on Round 1 when leaked.",
    warning:
      "Automatically handles HTTP 429 rate limits and HTTP 202 MFA challenges.",
  },
  vertical: {
    label: "Vertical brute-force attempt",
    tag: "6 attempts · First account",
    detail:
      "Sends 6 sequential attempts against the first username/email in your list using your saved passwords.",
    warning:
      "Compares unlimited retries on vulnerable vs. IP rate limiting (HTTP 429) on secured.",
  },
};

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

function outcomeClass(outcome = "") {
  const value = outcome.toLowerCase();
  if (value.includes("accepted")) return "good";
  if (value.includes("rate limited") || value.includes("locked"))
    return "blocked";
  if (value.includes("mfa")) return "notice";
  if (value.includes("unavailable") || value.includes("timed out"))
    return "bad";
  return "neutral";
}

function parseLines(text) {
  return Array.from(
    new Set(
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  );
}

export default function App() {
  const [status, setStatus] = useState(null);
  const [results, setResults] = useState([]);
  const [identifiersText, setIdentifiersText] = useState("");
  const [passwordsText, setPasswordsText] = useState("");
  const [savedWordlists, setSavedWordlists] = useState({
    identifiers: [],
    passwords: [],
  });
  const [ipProfile, setIpProfile] = useState("single");
  const [savingWordlists, setSavingWordlists] = useState(false);
  const [running, setRunning] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async (syncEditor = false) => {
    try {
      const [statusResponse, resultResponse] = await Promise.all([
        fetch("/api/status"),
        fetch("/api/results"),
      ]);
      if (!statusResponse.ok || !resultResponse.ok)
        throw new Error("Could not load runner status.");
      const statusData = await statusResponse.json();
      const resultData = await resultResponse.json();
      setStatus(statusData);
      setResults(resultData.results ?? []);

      if (statusData.wordlists) {
        setSavedWordlists(statusData.wordlists);
        if (syncEditor) {
          setIdentifiersText(statusData.wordlists.identifiers.join("\n"));
          setPasswordsText(statusData.wordlists.passwords.join("\n"));
        }
      }
      setError("");
    } catch (err) {
      setError(err.message || "Runner is unavailable.");
    }
  }, []);

  useEffect(() => {
    refresh(true);
  }, [refresh]);

  const draftIdentifiers = useMemo(
    () => parseLines(identifiersText),
    [identifiersText],
  );
  const draftPasswords = useMemo(
    () => parseLines(passwordsText),
    [passwordsText],
  );

  const hasUnsavedChanges = useMemo(() => {
    return (
      draftIdentifiers.join("\n") !== savedWordlists.identifiers.join("\n") ||
      draftPasswords.join("\n") !== savedWordlists.passwords.join("\n")
    );
  }, [draftIdentifiers, draftPasswords, savedWordlists]);

  const totalAttempts = useMemo(
    () => results.reduce((sum, item) => sum + (item.attemptCount || 0), 0),
    [results],
  );

  async function persistWordlists() {
    setSavingWordlists(true);
    try {
      const response = await fetch("/api/wordlists", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifiers: draftIdentifiers,
          passwords: draftPasswords,
        }),
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || "Could not save wordlists.");
      setSavedWordlists(payload.wordlists);
      setIdentifiersText(payload.wordlists.identifiers.join("\n"));
      setPasswordsText(payload.wordlists.passwords.join("\n"));
      return payload.wordlists;
    } finally {
      setSavingWordlists(false);
    }
  }

  async function handleSaveWordlists(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const saved = await persistWordlists();
      setNotice(
        `Saved ${saved.identifiers.length} account(s) and ${saved.passwords.length} password(s) to data/wordlists.json.`,
      );
    } catch (err) {
      setError(err.message || "Failed to save wordlists.");
    }
  }

  async function handleResetWordlists() {
    setError("");
    setNotice("");
    setSavingWordlists(true);
    try {
      const response = await fetch("/api/wordlists/reset", { method: "POST" });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || "Could not reset wordlists.");
      setSavedWordlists(payload.wordlists);
      setIdentifiersText(payload.wordlists.identifiers.join("\n"));
      setPasswordsText(payload.wordlists.passwords.join("\n"));
      setNotice("Reset data/wordlists.json to seed.js defaults.");
    } catch (err) {
      setError(err.message || "Failed to reset wordlists.");
    } finally {
      setSavingWordlists(false);
    }
  }

  async function runScenario(id) {
    setRunning(id);
    setError("");
    setNotice("");
    try {
      if (hasUnsavedChanges) {
        await persistWordlists();
      }
      const response = await fetch(`/api/run/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ipProfile }),
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || "Scenario could not be started.");
      setNotice(
        `${scenarioDetails[id].label} completed: ${payload.result.attemptCount} request(s) sent.`,
      );
      await refresh(false);
    } catch (err) {
      setError(err.message || "Scenario failed.");
    } finally {
      setRunning(null);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-mark">AS</div>
        <div>
          <p className="eyebrow">LOCAL CYBERSECURITY LAB</p>
          <h1>Authentication Security Demo</h1>
        </div>
        <div className="local-pill">
          <span className="pulse" /> Loopback only
        </div>
      </header>

      <section className="intro panel">
        <div>
          <p className="eyebrow">CONTROLLED TEST HARNESS</p>
          <h2>Compare vulnerable and secured authentication behavior.</h2>
          <p className="muted">
            Configure candidate usernames/emails and passwords below, persist
            them to <code>data/wordlists.json</code>, and execute Horizontal
            Spray or Vertical patterns against your local target.
          </p>
        </div>
        <div className="target-box">
          <span className="label">FIXED TARGET</span>
          <code>{status?.target ?? "127.0.0.1:4000/api/auth/login"}</code>
          <span className="target-note">
            Default handlers: 429 Rate Limit · 202 MFA
          </span>
        </div>
      </section>

      <form
        className="panel"
        onSubmit={handleSaveWordlists}
        style={{ padding: "1.25rem 1.5rem", marginBottom: "1rem" }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "0.75rem",
            marginBottom: "0.85rem",
          }}
        >
          <div>
            <p className="eyebrow">INPUT WORDLISTS (data/wordlists.json)</p>
            <h3 style={{ margin: 0 }}>Candidate Accounts &amp; Passwords</h3>
          </div>
          <span className="bound-label">
            {draftIdentifiers.length}/{status?.maxIdentifiers ?? 15} accounts ·{" "}
            {draftPasswords.length}/{status?.maxPasswords ?? 10} passwords
            {hasUnsavedChanges ? " · Unsaved changes" : " · Saved"}
          </span>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "1rem",
            marginBottom: "0.9rem",
          }}
        >
          <label
            style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}
          >
            <span className="label">USERNAMES OR EMAILS (ONE PER LINE)</span>
            <textarea
              rows={6}
              value={identifiersText}
              onChange={(e) => setIdentifiersText(e.target.value)}
              disabled={Boolean(running) || savingWordlists}
              placeholder={"alice\nbob@example.com\ncharlie"}
              style={{
                fontFamily: "monospace",
                padding: "0.75rem 0.85rem",
                borderRadius: "6px",
                resize: "vertical",
              }}
            />
          </label>

          <label
            style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}
          >
            <span className="label">CANDIDATE PASSWORDS (ONE PER LINE)</span>
            <textarea
              rows={6}
              value={passwordsText}
              onChange={(e) => setPasswordsText(e.target.value)}
              disabled={Boolean(running) || savingWordlists}
              placeholder={"123456\nPassword123!\nSpring2026!"}
              style={{
                fontFamily: "monospace",
                padding: "0.75rem 0.85rem",
                borderRadius: "6px",
                resize: "vertical",
              }}
            />
          </label>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "0.75rem",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span className="muted small">
            Horizontal spray tests{" "}
            {draftIdentifiers.length * draftPasswords.length} max pair(s)
            (capped at {status?.maxAttemptsPerRun ?? 30} requests/run). Vertical
            targets <code>{draftIdentifiers[0] || "—"}</code>.
          </span>
          <div style={{ display: "flex", gap: "0.6rem" }}>
            <button
              type="button"
              className="refresh-button"
              onClick={handleResetWordlists}
              disabled={Boolean(running) || savingWordlists}
            >
              Reset Defaults
            </button>
            <button
              type="submit"
              className="run-button"
              style={{ width: "auto", marginTop: 0, padding: "0.5rem 1rem" }}
              disabled={Boolean(running) || savingWordlists}
            >
              {savingWordlists ? "Saving…" : "Save Wordlists to JSON"}
            </button>
          </div>
        </div>
      </form>

      <section
        className="panel"
        style={{
          padding: "1.25rem 1.5rem",
          marginBottom: "1rem",
          display: "flex",
          flexWrap: "wrap",
          gap: "1rem",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <label
          style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}
        >
          <span className="label">SIMULATED IP PROFILE (X-Demo-Client-IP)</span>
          <select
            value={ipProfile}
            onChange={(e) => setIpProfile(e.target.value)}
            disabled={Boolean(running)}
            style={{ padding: "0.55rem 0.75rem", borderRadius: "6px" }}
          >
            {(
              status?.ipProfiles ?? [
                { id: "single", label: "Single simulated source (192.0.2.10)" },
                {
                  id: "rotating",
                  label: "Rotating RFC 5737 pool (192.0.2.10–.18)",
                },
                { id: "trusted", label: "Trusted home IP (192.168.1.10)" },
              ]
            ).map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.label}
              </option>
            ))}
          </select>
        </label>
      </section>

      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="alert success" role="status">
          {notice}
        </div>
      )}

      <section className="section-heading">
        <div>
          <p className="eyebrow">ATTACK PATTERNS</p>
          <h2>Choose a pattern</h2>
        </div>
        <span className="bound-label">
          Max {status?.maxAttemptsPerRun ?? 30} requests per run
        </span>
      </section>

      <section className="scenario-grid">
        {Object.entries(scenarioDetails).map(([id, scenario], index) => (
          <article className="scenario-card panel" key={id}>
            <div className="card-topline">
              <span className="scenario-index">0{index + 1}</span>
              <span className="scenario-tag">{scenario.tag}</span>
            </div>
            <h3>{scenario.label}</h3>
            <p className="muted scenario-description">{scenario.detail}</p>
            <div className="scenario-warning">{scenario.warning}</div>
            <button
              className="run-button"
              disabled={Boolean(running) || !status?.ready}
              onClick={() => runScenario(id)}
            >
              {running === id ? (
                <>
                  <span className="spinner" /> Running…
                </>
              ) : (
                "Run pattern"
              )}
            </button>
          </article>
        ))}
      </section>

      <section className="section-heading results-heading">
        <div>
          <p className="eyebrow">OBSERVABILITY</p>
          <h2>Execution history</h2>
        </div>
        <button
          className="refresh-button"
          onClick={() => refresh(false)}
          disabled={Boolean(running)}
        >
          Refresh
        </button>
      </section>

      <section className="stats-grid">
        <div className="stat panel">
          <span className="label">SAVED RUNS</span>
          <strong>{results.length}</strong>
        </div>
        <div className="stat panel">
          <span className="label">TOTAL REQUESTS</span>
          <strong>{totalAttempts}</strong>
        </div>
      </section>

      <section className="history-list">
        {results.length === 0 ? (
          <div className="empty panel">
            <span className="empty-icon">⌁</span>
            <h3>No demonstrations yet</h3>
            <p className="muted">
              Save your wordlists and run Horizontal or Vertical to inspect
              target responses.
            </p>
          </div>
        ) : (
          results.map((result) => (
            <article className="history-card panel" key={result.id}>
              <div className="history-head">
                <div>
                  <h3>{result.scenarioName}</h3>
                  <span className="muted small">
                    {formatDate(result.finishedAt)} ·{" "}
                    {result.ipProfile ?? "Single simulated source"}
                  </span>
                  {result.summary && (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "0.4rem",
                        marginTop: "0.4rem",
                      }}
                    >
                      {result.summary.accepted > 0 && (
                        <span className="outcome good">
                          Accepted: {result.summary.accepted}
                        </span>
                      )}
                      {result.summary.mfa > 0 && (
                        <span className="outcome notice">
                          MFA Blocked: {result.summary.mfa}
                        </span>
                      )}
                      {result.summary.rateLimited > 0 && (
                        <span className="outcome blocked">
                          Rate Limited: {result.summary.rateLimited}
                        </span>
                      )}
                      {result.summary.locked > 0 && (
                        <span className="outcome blocked">
                          Account Locked: {result.summary.locked}
                        </span>
                      )}
                      {result.summary.rejected > 0 && (
                        <span className="outcome neutral">
                          Rejected: {result.summary.rejected}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <span className="count-pill">
                  {result.attemptCount} requests
                </span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Round / Attempt</th>
                      <th>Account (User / Email)</th>
                      <th>Simulated source</th>
                      <th>HTTP</th>
                      <th>Outcome &amp; Target Response</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.outcomes.map((outcome, index) => (
                      <tr key={`${result.id}-${index}`}>
                        <td>
                          <small>{outcome.phase ?? "Probe"}</small>
                        </td>
                        <td>{outcome.username}</td>
                        <td>
                          <code>{outcome.simulatedIp}</code>
                        </td>
                        <td>{outcome.httpStatus ?? "—"}</td>
                        <td>
                          <span
                            className={`outcome ${outcomeClass(outcome.outcome)}`}
                          >
                            {outcome.outcome}
                          </span>
                          {outcome.message && (
                            <small className="row-message">
                              {" "}
                              — {outcome.message}
                            </small>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))
        )}
      </section>

      <footer>
        <span>Designed for an isolated, locally owned demo application.</span>
        <span>Session tokens are never written to execution history.</span>
      </footer>
    </main>
  );
}
