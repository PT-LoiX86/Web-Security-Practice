export const RUNNER_HOST = "127.0.0.1";
export const RUNNER_PORT = 5000;
export const TARGET_LOGIN_URL = "http://127.0.0.1:4000/api/auth/login";

// RFC 5737 TEST-NET addresses + Alice's seeded trusted IP from target-app/server/db/seed.js
export const SIMULATED_SOURCE_IP = "192.0.2.10";
export const TRUSTED_HOME_IP = "192.168.1.10";

export const SIMULATED_ROTATING_POOL = Object.freeze([
  "192.0.2.10",
  "192.0.2.11",
  "192.0.2.12",
  "192.0.2.13",
  "192.0.2.14",
  "192.0.2.15",
  "192.0.2.16",
  "192.0.2.17",
  "192.0.2.18",
]);

export const ALLOWED_SIMULATED_IPS = new Set([
  ...SIMULATED_ROTATING_POOL,
  TRUSTED_HOME_IP,
]);

// Local demonstration safety bounds
export const MAX_IDENTIFIERS = 15;
export const MAX_PASSWORDS = 10;
export const MAX_ATTEMPTS_PER_RUN = 30;
export const REQUEST_TIMEOUT_MS = 10000;
export const BETWEEN_REQUESTS_MS = 250;
export const RUN_COOLDOWN_MS = 2000;

/**
 * Default synthetic wordlists aligned with target-app/server/db/seed.js.
 * Persisted to data/wordlists.json and editable from the local dashboard.
 */
export const DEFAULT_WORDLISTS = Object.freeze({
  identifiers: Object.freeze([
    "alice",
    "bob",
    "charlie",
    "david",
    "eve",
    "unknown1",
  ]),
  passwords: Object.freeze(["admin123@", "password123@", "qwerty2026@"]),
});
