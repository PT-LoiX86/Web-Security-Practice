CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DROP TABLE IF EXISTS mfa_challenges CASCADE;
DROP TABLE IF EXISTS profile CASCADE;
DROP TABLE IF EXISTS account CASCADE;

CREATE TABLE account (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  known_ips TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID UNIQUE NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  full_name VARCHAR(100) NOT NULL,
  role_title VARCHAR(100) NOT NULL DEFAULT 'Member',
  bio TEXT NOT NULL DEFAULT ''
);

CREATE TABLE mfa_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  otp_hash VARCHAR(64) NOT NULL,
  pending_ip VARCHAR(45) NOT NULL,
  attempt_count INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_mfa_account_created ON mfa_challenges(account_id, created_at DESC);