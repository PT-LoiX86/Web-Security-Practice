import React, { useEffect, useState } from "react";
import { apiRequest } from "./api.js";

export default function App() {
  const [view, setView] = useState("login"); // 'login' | 'register' | 'mfa' | 'profile'
  const [token, setToken] = useState(
    () => localStorage.getItem("demo_jwt") || "",
  );
  const [simulatedIp, setSimulatedIp] = useState("192.168.1.10");

  // Auth forms
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [registerForm, setRegisterForm] = useState({
    username: "",
    email: "",
    password: "",
    fullName: "",
    roleTitle: "",
    bio: "",
  });

  // MFA challenge state
  const [mfaChallenge, setMfaChallenge] = useState(null);
  const [otpInput, setOtpInput] = useState("");

  // Profile state
  const [profileData, setProfileData] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (token) {
      loadProfile(token);
    }
  }, [token]);

  async function loadProfile(activeToken) {
    const res = await apiRequest("/profile/me", {
      token: activeToken,
      clientIp: simulatedIp,
    });
    if (res.ok) {
      setProfileData(res.data);
      setView("profile");
    } else {
      localStorage.removeItem("demo_jwt");
      setToken("");
      setView("login");
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setFeedback({ type: "", text: "" });
    setLoading(true);

    const res = await apiRequest("/auth/login", {
      method: "POST",
      body: loginForm,
      clientIp: simulatedIp,
    });

    setLoading(false);

    if (res.status === 202 && res.data.mfaRequired) {
      setMfaChallenge({
        challengeId: res.data.challengeId,
        maskedEmail: res.data.maskedEmail,
      });
      setOtpInput("");
      setFeedback({ type: "info", text: res.data.message });
      setView("mfa");
      return;
    }

    if (res.ok && res.data.token) {
      localStorage.setItem("demo_jwt", res.data.token);
      setToken(res.data.token);
      return;
    }

    setFeedback({
      type: "error",
      text: res.data.message || `Login failed (HTTP ${res.status})`,
    });
  }

  async function handleVerifyMfa(e) {
    e.preventDefault();
    setFeedback({ type: "", text: "" });
    setLoading(true);

    const res = await apiRequest("/auth/verify-mfa", {
      method: "POST",
      body: {
        challengeId: mfaChallenge.challengeId,
        otp: otpInput,
      },
      clientIp: simulatedIp,
    });

    setLoading(false);

    if (res.ok && res.data.token) {
      localStorage.setItem("demo_jwt", res.data.token);
      setToken(res.data.token);
      setMfaChallenge(null);
      return;
    }

    setFeedback({
      type: "error",
      text: res.data.message || "Verification failed",
    });
  }

  async function handleRegister(e) {
    e.preventDefault();
    setFeedback({ type: "", text: "" });
    setLoading(true);

    const res = await apiRequest("/auth/register", {
      method: "POST",
      body: registerForm,
      clientIp: simulatedIp,
    });

    setLoading(false);

    if (res.ok && res.data.token) {
      localStorage.setItem("demo_jwt", res.data.token);
      setToken(res.data.token);
      return;
    }

    setFeedback({
      type: "error",
      text: res.data.message || "Registration failed",
    });
  }

  function handleLogout() {
    localStorage.removeItem("demo_jwt");
    setToken("");
    setProfileData(null);
    setFeedback({ type: "", text: "" });
    setView("login");
  }

  return (
    <div className="app-shell">
      <div className="ip-banner">
        <span>Simulated Browser IP:</span>
        <input
          type="text"
          value={simulatedIp}
          onChange={(e) => setSimulatedIp(e.target.value)}
          aria-label="Simulated Client IP"
        />
        <button type="button" onClick={() => setSimulatedIp("192.168.1.10")}>
          Alice Home IP (192.168.1.10)
        </button>
        <button type="button" onClick={() => setSimulatedIp("203.0.113.99")}>
          Strange IP (203.0.113.99)
        </button>
      </div>

      <main className="card">
        {feedback.text && (
          <div className={`alert ${feedback.type}`}>{feedback.text}</div>
        )}

        {view === "login" && (
          <form onSubmit={handleLogin} className="form">
            <h2>Sign In</h2>
            <label>
              Username or Email
              <input
                type="text"
                required
                value={loginForm.username}
                onChange={(e) =>
                  setLoginForm({ ...loginForm, username: e.target.value })
                }
                placeholder="e.g. alice"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                required
                value={loginForm.password}
                onChange={(e) =>
                  setLoginForm({ ...loginForm, password: e.target.value })
                }
                placeholder="Enter password"
              />
            </label>
            <button type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Login"}
            </button>
            <p className="switch-link">
              No account?{" "}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setFeedback({ type: "", text: "" });
                  setView("register");
                }}
              >
                Register
              </button>
            </p>
          </form>
        )}

        {view === "mfa" && mfaChallenge && (
          <form onSubmit={handleVerifyMfa} className="form">
            <h2>Two-Step Verification</h2>
            <p className="muted">
              Sent a 6-digit code to <strong>{mfaChallenge.maskedEmail}</strong>{" "}
              for IP <code>{simulatedIp}</code>.
            </p>
            <label>
              6-Digit OTP Code
              <input
                type="text"
                maxLength={6}
                required
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder="123456"
              />
            </label>
            <button type="submit" disabled={loading}>
              {loading ? "Verifying..." : "Verify Code"}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setFeedback({ type: "", text: "" });
                setView("login");
              }}
            >
              Back to Login
            </button>
          </form>
        )}

        {view === "register" && (
          <form onSubmit={handleRegister} className="form">
            <h2>Create Account</h2>
            <label>
              Username
              <input
                type="text"
                required
                value={registerForm.username}
                onChange={(e) =>
                  setRegisterForm({ ...registerForm, username: e.target.value })
                }
              />
            </label>
            <label>
              Email
              <input
                type="email"
                required
                value={registerForm.email}
                onChange={(e) =>
                  setRegisterForm({ ...registerForm, email: e.target.value })
                }
              />
            </label>
            <label>
              Password
              <input
                type="password"
                required
                value={registerForm.password}
                onChange={(e) =>
                  setRegisterForm({ ...registerForm, password: e.target.value })
                }
              />
            </label>
            <label>
              Full Name
              <input
                type="text"
                required
                value={registerForm.fullName}
                onChange={(e) =>
                  setRegisterForm({ ...registerForm, fullName: e.target.value })
                }
              />
            </label>
            <label>
              Role Title
              <input
                type="text"
                value={registerForm.roleTitle}
                onChange={(e) =>
                  setRegisterForm({
                    ...registerForm,
                    roleTitle: e.target.value,
                  })
                }
                placeholder="Software Engineer"
              />
            </label>
            <label>
              Bio
              <textarea
                rows={2}
                value={registerForm.bio}
                onChange={(e) =>
                  setRegisterForm({ ...registerForm, bio: e.target.value })
                }
              />
            </label>
            <button type="submit" disabled={loading}>
              {loading ? "Creating..." : "Register"}
            </button>
            <p className="switch-link">
              Already registered?{" "}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setFeedback({ type: "", text: "" });
                  setView("login");
                }}
              >
                Login
              </button>
            </p>
          </form>
        )}

        {view === "profile" && profileData && (
          <div className="profile-box">
            <h2>User Profile</h2>
            <div className="profile-row">
              <strong>Name:</strong> {profileData.profile.full_name}
            </div>
            <div className="profile-row">
              <strong>Username:</strong> {profileData.profile.username}
            </div>
            <div className="profile-row">
              <strong>Email:</strong> {profileData.profile.email}
            </div>
            <div className="profile-row">
              <strong>Role:</strong> {profileData.profile.role_title}
            </div>
            <div className="profile-row">
              <strong>Bio:</strong> {profileData.profile.bio || "—"}
            </div>
            <div className="profile-row">
              <strong>Active Effective IP:</strong>{" "}
              <code>{profileData.currentIp}</code> (Real:{" "}
              <code>{profileData.realIp}</code>)
            </div>
            <div className="profile-row">
              <strong>Trusted Known IPs:</strong>{" "}
              <code>
                {(profileData.profile.known_ips || []).join(", ") || "None"}
              </code>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="secondary-btn"
            >
              Logout
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
