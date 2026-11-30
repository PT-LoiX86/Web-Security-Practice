import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_WORDLISTS, MAX_IDENTIFIERS, MAX_PASSWORDS } from "./config.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, "../data");
const wordlistsFile = path.join(dataDir, "wordlists.json");
const resultsFile = path.join(dataDir, "results.json");

async function writeAtomicJson(filePath, payload) {
  await mkdir(dataDir, { recursive: true });
  const tempFile = `${filePath}.tmp`;
  await writeFile(tempFile, `${JSON.stringify(payload, null, 2)}\n`, {
    mode: 0o600,
  });
  await rename(tempFile, filePath);
}

async function readJsonFile(filePath, fallback) {
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

export function sanitizeList(rawInput, maxItems) {
  const items = Array.isArray(rawInput)
    ? rawInput
    : typeof rawInput === "string"
      ? rawInput.split(/\r?\n/)
      : [];

  const seen = new Set();
  const cleaned = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 128 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= maxItems) break;
  }
  return cleaned;
}

export async function loadWordlists() {
  const existing = await readJsonFile(wordlistsFile, null);
  if (!existing || typeof existing !== "object") {
    const initial = {
      identifiers: [...DEFAULT_WORDLISTS.identifiers],
      passwords: [...DEFAULT_WORDLISTS.passwords],
      updatedAt: new Date().toISOString(),
    };
    await writeAtomicJson(wordlistsFile, initial);
    return initial;
  }

  const identifiers = sanitizeList(existing.identifiers, MAX_IDENTIFIERS);
  const passwords = sanitizeList(existing.passwords, MAX_PASSWORDS);

  return {
    identifiers:
      identifiers.length > 0 ? identifiers : [...DEFAULT_WORDLISTS.identifiers],
    passwords:
      passwords.length > 0 ? passwords : [...DEFAULT_WORDLISTS.passwords],
    updatedAt: existing.updatedAt || new Date().toISOString(),
  };
}

export async function saveWordlists({ identifiers, passwords }) {
  const cleanIdentifiers = sanitizeList(identifiers, MAX_IDENTIFIERS);
  const cleanPasswords = sanitizeList(passwords, MAX_PASSWORDS);

  if (cleanIdentifiers.length === 0) {
    throw new Error("Provide at least one username or email address.");
  }
  if (cleanPasswords.length === 0) {
    throw new Error("Provide at least one candidate password.");
  }

  const payload = {
    identifiers: cleanIdentifiers,
    passwords: cleanPasswords,
    updatedAt: new Date().toISOString(),
  };
  await writeAtomicJson(wordlistsFile, payload);
  return payload;
}

export async function resetWordlists() {
  const payload = {
    identifiers: [...DEFAULT_WORDLISTS.identifiers],
    passwords: [...DEFAULT_WORDLISTS.passwords],
    updatedAt: new Date().toISOString(),
  };
  await writeAtomicJson(wordlistsFile, payload);
  return payload;
}

export async function listResults() {
  const parsed = await readJsonFile(resultsFile, []);
  return Array.isArray(parsed) ? parsed : [];
}

export async function appendResult(result) {
  const current = await listResults();
  current.unshift(result);
  const trimmed = current.slice(0, 100);
  await writeAtomicJson(resultsFile, trimmed);
  return result;
}
