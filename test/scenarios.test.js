import test from "node:test";
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_SIMULATED_IPS,
  MAX_ATTEMPTS_PER_RUN,
} from "../server/config.js";
import { SCENARIOS, executeScenario } from "../server/scenarios.js";
import {
  loadWordlists,
  resetWordlists,
  saveWordlists,
} from "../server/storage.js";

const wordlistsPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/wordlists.json",
);

test.before(async () => {
  await rm(wordlistsPath, { force: true });
});

test.after(async () => {
  await resetWordlists();
});

test("wordlists persist custom usernames/emails and passwords to JSON storage", async () => {
  const saved = await saveWordlists({
    identifiers: ["alice", "bob@example.com", "unknown.user"],
    passwords: ["wrong1", "Spring2026!"],
  });

  assert.deepEqual(saved.identifiers, [
    "alice",
    "bob@example.com",
    "unknown.user",
  ]);
  assert.deepEqual(saved.passwords, ["wrong1", "Spring2026!"]);

  const reloaded = await loadWordlists();
  assert.deepEqual(reloaded.identifiers, [
    "alice",
    "bob@example.com",
    "unknown.user",
  ]);
  assert.deepEqual(reloaded.passwords, ["wrong1", "Spring2026!"]);
});

test("multi-round horizontal spray prunes missing accounts on Round 1 and displays full passwords without Filter +", async () => {
  await saveWordlists({
    identifiers: ["alice", "bob@example.com", "missing.user"],
    passwords: ["wrong1", "Spring2026!"],
  });

  const seen = [];
  const mockSend = async (attempt) => {
    seen.push(attempt);
    if (attempt.username === "missing.user") {
      return {
        ...attempt,
        httpStatus: 401,
        outcome: "Credentials rejected",
        message: "Username not exist",
        at: new Date().toISOString(),
      };
    }
    if (attempt.password === "Spring2026!") {
      return {
        ...attempt,
        httpStatus: 200,
        outcome: "Authentication accepted",
        message: "",
        at: new Date().toISOString(),
      };
    }
    return {
      ...attempt,
      httpStatus: 401,
      outcome: "Credentials rejected",
      message: "Incorrect password",
      at: new Date().toISOString(),
    };
  };

  const outcomes = await executeScenario(SCENARIOS.horizontal, mockSend, {
    ipProfile: "single",
  });

  assert.equal(seen.length, 5);
  assert.ok(seen.length <= MAX_ATTEMPTS_PER_RUN);
  assert.equal(outcomes[0].phase, "Round 1 (wrong1)");
  assert.equal(outcomes[3].phase, "Round 2 (Spring2026!)");
  assert.equal(
    outcomes.filter((o) => o.outcome === "Authentication accepted").length,
    2,
  );
});

test("horizontal spray handles secured branch MFA (202) and single-IP rate limit (429) by default", async () => {
  await resetWordlists();
  let callCount = 0;

  const mockSend = async (attempt) => {
    callCount += 1;
    if (callCount === 9) {
      return {
        ...attempt,
        httpStatus: 429,
        outcome: "Rate limited",
        message: "Too many login requests",
        at: new Date().toISOString(),
      };
    }
    if (
      attempt.password === "Spring2026!" &&
      ["alice", "bob"].includes(attempt.username)
    ) {
      return {
        ...attempt,
        httpStatus: 202,
        outcome: "MFA challenge",
        message: "Unrecognized IP",
        at: new Date().toISOString(),
      };
    }
    return {
      ...attempt,
      httpStatus: 401,
      outcome: "Credentials rejected",
      message: "Incorrect login credentials",
      at: new Date().toISOString(),
    };
  };

  const outcomes = await executeScenario(SCENARIOS.horizontal, mockSend, {
    ipProfile: "single",
  });

  assert.equal(callCount, 9);
  assert.equal(outcomes.filter((o) => o.outcome === "Rate limited").length, 1);
  assert.ok(
    outcomes.some((o) => o.outcome === "Skipped (source rate-limited)"),
  );
});

test("rotating IP profile cycles RFC 5737 addresses without halting on single-IP rate limit", async () => {
  await saveWordlists({
    identifiers: ["alice", "bob", "charlie", "david", "eve"],
    passwords: ["wrong1", "Spring2026!"],
  });

  const seen = [];
  const mockSend = async (attempt) => {
    seen.push(attempt);
    if (attempt.password === "Spring2026!") {
      return {
        ...attempt,
        httpStatus: 202,
        outcome: "MFA challenge",
        message: "Unrecognized IP",
        at: new Date().toISOString(),
      };
    }
    return {
      ...attempt,
      httpStatus: 401,
      outcome: "Credentials rejected",
      message: "Incorrect login credentials",
      at: new Date().toISOString(),
    };
  };

  const outcomes = await executeScenario(SCENARIOS.horizontal, mockSend, {
    ipProfile: "rotating",
  });

  assert.equal(seen.length, 10);
  for (const attempt of seen) {
    assert.ok(ALLOWED_SIMULATED_IPS.has(attempt.simulatedIp));
  }
  assert.equal(outcomes.filter((o) => o.outcome === "MFA challenge").length, 5);
});

test("vertical scenario targets the first saved identifier and displays full passwords", async () => {
  await saveWordlists({
    identifiers: ["alice@example.com", "bob@example.com"],
    passwords: ["bad1", "bad2"],
  });

  const seen = [];
  const mockSend = async (attempt) => {
    seen.push(attempt);
    return {
      ...attempt,
      httpStatus: 401,
      outcome: "Credentials rejected",
      message: "Incorrect password",
      at: new Date().toISOString(),
    };
  };

  const outcomes = await executeScenario(SCENARIOS.vertical, mockSend, {
    ipProfile: "single",
  });
  assert.equal(outcomes.length, 6);
  assert.equal(outcomes[0].phase, "Attempt #1 (bad1)");
  assert.equal(outcomes[1].phase, "Attempt #2 (bad2)");
  assert.deepEqual(
    new Set(seen.map((a) => a.username)),
    new Set(["alice@example.com"]),
  );
});
