import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { pool } from "./index.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BCRYPT_ROUNDS = 10;

function makeAliasEmail(baseEmail, tag) {
  const [local, domain] = (baseEmail || "demo@gmail.com").split("@");
  return `${local}+${tag}@${domain}`;
}

const SEED_USERS = [
  {
    username: "alice",
    tag: "alice",
    password: "qwerty2026@", // Weak common password
    knownIps: ["192.168.1.10"],
    fullName: "Alice Nguyen",
    roleTitle: "Product Designer",
    bio: "Leads design systems and user research.",
  },
  {
    username: "bob",
    tag: "bob",
    password: "admin123@", // Weak common password
    knownIps: ["192.168.1.11"],
    fullName: "Bob Tran",
    roleTitle: "Backend Engineer",
    bio: "Maintains internal APIs and database pipelines.",
  },
  {
    username: "charlie",
    tag: "charlie",
    password: "password2026@", // Weak common password
    knownIps: ["192.168.1.12"],
    fullName: "Charlie Le",
    roleTitle: "QA Specialist",
    bio: "Focuses on automated regression and release testing.",
  },
  {
    username: "david",
    tag: "david",
    password: "xK9#mP2$vL8@qR5!wZ", // Strong password
    knownIps: ["192.168.1.13"],
    fullName: "David Pham",
    roleTitle: "Security Architect",
    bio: "Designs zero-trust authentication flows.",
  },
  {
    username: "eve",
    tag: "eve",
    password: "nT4&jB7*cH1^yF6%gM", // Strong password
    knownIps: ["192.168.1.14"],
    fullName: "Eve Vo",
    roleTitle: "DevOps Lead",
    bio: "Manages cloud clusters and CI/CD infrastructure.",
  },
];

async function seed() {
  const schemaSql = await fs.readFile(
    path.join(__dirname, "schema.sql"),
    "utf8",
  );
  await pool.query(schemaSql);

  const baseGmail = process.env.DEMO_BASE_GMAIL || "demo@gmail.com";

  for (const u of SEED_USERS) {
    const email = makeAliasEmail(baseGmail, u.tag);
    const passwordHash = await bcrypt.hash(u.password, BCRYPT_ROUNDS);

    const accRes = await pool.query(
      `INSERT INTO account (username, email, password_hash, known_ips)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [u.username, email, passwordHash, u.knownIps],
    );

    await pool.query(
      `INSERT INTO profile (account_id, full_name, role_title, bio)
       VALUES ($1, $2, $3, $4)`,
      [accRes.rows[0].id, u.fullName, u.roleTitle, u.bio],
    );
  }

  console.log(
    `[SEED] Reset schema and seeded ${SEED_USERS.length} accounts using base Gmail: ${baseGmail}`,
  );
  await pool.end();
}

seed().catch((err) => {
  console.error("[SEED] Failed:", err);
  process.exit(1);
});
