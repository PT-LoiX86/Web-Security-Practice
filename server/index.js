import express from "express";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  MAX_ATTEMPTS_PER_RUN,
  MAX_IDENTIFIERS,
  MAX_PASSWORDS,
  REQUEST_TIMEOUT_MS,
  RUNNER_HOST,
  RUNNER_PORT,
  RUN_COOLDOWN_MS,
  TARGET_LOGIN_URL,
} from "./config.js";
import { IP_PROFILES, SCENARIOS, executeScenario } from "./scenarios.js";
import {
  appendResult,
  listResults,
  loadWordlists,
  resetWordlists,
  saveWordlists,
} from "./storage.js";

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(here, "../web/dist");
const allowedOrigins = new Set([
  "http://127.0.0.1:5174",
  "http://localhost:5174",
  "http://127.0.0.1:5000",
  "http://localhost:5000",
]);

let activeRun = false;
let lastRunAt = 0;

app.disable("x-powered-by");
app.use(express.json({ limit: "8kb", strict: true }));

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    return res
      .status(403)
      .json({ error: "This demo runner only accepts its local UI origin." });
  }
  if (
    ["POST", "PUT", "DELETE"].includes(req.method) &&
    (!origin || !allowedOrigins.has(origin))
  ) {
    return res.status(403).json({
      error: "A request from the local demonstration UI is required.",
    });
  }
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, OPTIONS",
    );
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

function classifyResponse(status, parsedBody) {
  const body = parsedBody && typeof parsedBody === "object" ? parsedBody : {};
  const message = typeof body.message === "string" ? body.message : "";
  const mfaRequired =
    body.mfaRequired === true ||
    body.requiresMfa === true ||
    body.challengeRequired === true ||
    body.mfaCooldown === true ||
    /verification code|unrecognized ip|otp/i.test(message);

  if (mfaRequired || status === 202) return "MFA challenge";
  if (status === 429) return "Rate limited";
  if (status === 423) return "Account locked";
  if (status >= 200 && status < 300) return "Authentication accepted";
  if (status === 401 || status === 403) return "Credentials rejected";
  return `HTTP ${status}`;
}

function buildOutcomeMessage(status, parsedBody) {
  const body = parsedBody && typeof parsedBody === "object" ? parsedBody : {};
  const baseMessage = typeof body.message === "string" ? body.message : "";
  if (
    (status === 202 || body.mfaRequired === true) &&
    typeof body.maskedEmail === "string"
  ) {
    return `${baseMessage} (OTP dispatched to ${body.maskedEmail})`.trim();
  }
  return baseMessage;
}

function summarizeOutcomes(outcomes) {
  return outcomes.reduce(
    (acc, item) => {
      if (item.outcome === "Authentication accepted") acc.accepted += 1;
      else if (item.outcome === "MFA challenge") acc.mfa += 1;
      else if (item.outcome === "Rate limited") acc.rateLimited += 1;
      else if (item.outcome === "Account locked") acc.locked += 1;
      else if (item.outcome === "Credentials rejected") acc.rejected += 1;
      return acc;
    },
    { accepted: 0, mfa: 0, rateLimited: 0, locked: 0, rejected: 0 },
  );
}

async function sendLoginAttempt(attempt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(TARGET_LOGIN_URL, {
      method: "POST",
      redirect: "error",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "X-Demo-Client-IP": attempt.simulatedIp,
      },
      body: JSON.stringify({
        username: attempt.username,
        password: attempt.password,
      }),
    });

    let parsedBody = null;
    try {
      parsedBody = await response.json();
    } catch {
      // Non-JSON response summarized by HTTP status
    }

    return {
      username: attempt.username,
      simulatedIp: attempt.simulatedIp,
      phase: attempt.phase || "Probe",
      httpStatus: response.status,
      outcome: classifyResponse(response.status, parsedBody),
      message: buildOutcomeMessage(response.status, parsedBody),
      at: new Date().toISOString(),
    };
  } catch (error) {
    const isTimeout = error.name === "AbortError";
    return {
      username: attempt.username,
      simulatedIp: attempt.simulatedIp,
      phase: attempt.phase || "Probe",
      httpStatus: null,
      outcome: isTimeout ? "Target request timed out" : "Target unavailable",
      message: isTimeout
        ? `No response within ${REQUEST_TIMEOUT_MS} ms.`
        : "Could not reach http://127.0.0.1:4000. Check that target-app is running.",
      at: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeout);
  }
}

app.get("/api/status", async (_req, res, next) => {
  try {
    const wordlists = await loadWordlists();
    res.json({
      ready: true,
      runner: `http://${RUNNER_HOST}:${RUNNER_PORT}`,
      target: TARGET_LOGIN_URL,
      maxAttemptsPerRun: MAX_ATTEMPTS_PER_RUN,
      maxIdentifiers: MAX_IDENTIFIERS,
      maxPasswords: MAX_PASSWORDS,
      activeRun,
      wordlists,
      ipProfiles: Object.values(IP_PROFILES),
      scenarios: Object.values(SCENARIOS).map(({ id, name, description }) => ({
        id,
        name,
        description,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/wordlists", async (_req, res, next) => {
  try {
    res.json({ wordlists: await loadWordlists() });
  } catch (error) {
    next(error);
  }
});

app.put("/api/wordlists", async (req, res, next) => {
  try {
    const saved = await saveWordlists({
      identifiers: req.body?.identifiers,
      passwords: req.body?.passwords,
    });
    res.json({ wordlists: saved });
  } catch (error) {
    if (error.message.includes("Provide at least one")) {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  }
});

app.post("/api/wordlists/reset", async (_req, res, next) => {
  try {
    const wordlists = await resetWordlists();
    res.json({ wordlists });
  } catch (error) {
    next(error);
  }
});

app.get("/api/results", async (_req, res, next) => {
  try {
    const results = await listResults();
    res.json({ results });
  } catch (error) {
    next(error);
  }
});

app.post("/api/run/:scenarioId", async (req, res, next) => {
  const scenarioId = req.params.scenarioId;
  const scenario = Object.hasOwn(SCENARIOS, scenarioId)
    ? SCENARIOS[scenarioId]
    : null;
  if (!scenario)
    return res.status(404).json({ error: "Unknown demonstration scenario." });
  if (activeRun)
    return res
      .status(409)
      .json({ error: "Another demonstration is already running." });

  const now = Date.now();
  if (now - lastRunAt < RUN_COOLDOWN_MS) {
    return res.status(429).json({
      error:
        "Please wait a couple of seconds before starting another demonstration.",
    });
  }

  const rawProfile = req.body?.ipProfile;
  const ipProfile = Object.hasOwn(IP_PROFILES, rawProfile)
    ? rawProfile
    : "single";

  activeRun = true;
  lastRunAt = now;
  try {
    const outcomes = await executeScenario(scenario, sendLoginAttempt, {
      ipProfile,
    });
    const sentCount = outcomes.filter((o) => o.httpStatus !== null).length;
    const result = {
      id: randomUUID(),
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      ipProfile: IP_PROFILES[ipProfile].label,
      startedAt: outcomes[0]?.at ?? new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      attemptCount: sentCount,
      summary: summarizeOutcomes(outcomes),
      outcomes,
    };
    await appendResult(result);
    res.json({ result });
  } catch (error) {
    next(error);
  } finally {
    activeRun = false;
  }
});

app.use(express.static(webDist));
app.get("/{*splat}", (_req, res, next) => {
  res.sendFile(path.join(webDist, "index.html"), (error) => {
    if (error) next();
  });
});

app.use((error, _req, res, _next) => {
  console.error("[RUNNER-ERROR]", error.message);
  res.status(500).json({ error: "The runner encountered an internal error." });
});

const parsedTarget = new URL(TARGET_LOGIN_URL);
if (
  parsedTarget.protocol !== "http:" ||
  parsedTarget.hostname !== "127.0.0.1" ||
  parsedTarget.port !== "4000" ||
  parsedTarget.username ||
  parsedTarget.password
) {
  throw new Error(
    "Safety check failed: TARGET_LOGIN_URL must remain on http://127.0.0.1:4000.",
  );
}

app.listen(RUNNER_PORT, RUNNER_HOST, () => {
  console.log(
    `[RUNNER] Listening only on http://${RUNNER_HOST}:${RUNNER_PORT}`,
  );
  console.log(`[RUNNER] Fixed target: ${TARGET_LOGIN_URL}`);
  console.log(
    "[RUNNER] Wordlist persistence enabled (data/wordlists.json); 429 & 202 handlers active.",
  );
});
