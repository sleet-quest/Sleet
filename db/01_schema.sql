-- Sleet database. Run once in the Neon SQL Editor as the project owner.
-- Safe to run again: it only creates what is missing and re-applies the locks.
--
-- Everything private lives in the "sleet" schema. The Neon Data API must stay set to
-- expose "public" only. By default Neon lets every signed-in Neon Auth user read and write
-- all tables in "public", so section 3 takes that away.

BEGIN;

-- 1. Tables ----------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS sleet;
REVOKE ALL ON SCHEMA sleet FROM PUBLIC;

CREATE TABLE IF NOT EXISTS sleet.nonces (
  nonce      text PRIMARY KEY CHECK (length(nonce) BETWEEN 16 AND 64),
  expires_at timestamptz NOT NULL
);

-- token_hash is sha256 of the cookie, so a leaked table cannot be used to sign in
CREATE TABLE IF NOT EXISTS sleet.sessions (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  address    text NOT NULL CHECK (address ~ '^0x[0-9a-f]{40}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_address ON sleet.sessions (address);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sleet.sessions (expires_at);

CREATE TABLE IF NOT EXISTS sleet.rate_hits (
  bucket    text NOT NULL,
  window_at timestamptz NOT NULL,
  hits      integer NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket, window_at)
);

CREATE TABLE IF NOT EXISTS sleet.cursors (
  name       text PRIMARY KEY,
  block      bigint NOT NULL CHECK (block >= 0),
  locked_til timestamptz NOT NULL DEFAULT 'epoch',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sleet.vaults (
  address    text PRIMARY KEY CHECK (address ~ '^0x[0-9a-f]{40}$'),
  owner      text NOT NULL CHECK (owner ~ '^0x[0-9a-f]{40}$'),
  number     bigint NOT NULL,
  block      bigint NOT NULL,
  tx_hash    text NOT NULL CHECK (tx_hash ~ '^0x[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS vaults_owner ON sleet.vaults (owner);

-- every vault event as it came off the chain
CREATE TABLE IF NOT EXISTS sleet.vault_events (
  tx_hash   text NOT NULL CHECK (tx_hash ~ '^0x[0-9a-f]{64}$'),
  log_index integer NOT NULL,
  vault     text NOT NULL REFERENCES sleet.vaults (address),
  kind      text NOT NULL,
  agent     text,
  data      jsonb NOT NULL,
  block     bigint NOT NULL,
  at        timestamptz NOT NULL,
  PRIMARY KEY (tx_hash, log_index)
);
CREATE INDEX IF NOT EXISTS vault_events_feed ON sleet.vault_events (vault, block DESC, log_index DESC);

CREATE TABLE IF NOT EXISTS sleet.agents (
  id            bigint PRIMARY KEY,
  builder       text NOT NULL,
  operator      text NOT NULL,
  name          text NOT NULL,
  version       integer NOT NULL,
  retired       boolean NOT NULL DEFAULT false,
  registered_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS agents_builder ON sleet.agents (builder);

CREATE TABLE IF NOT EXISTS sleet.agent_versions (
  agent_id           bigint NOT NULL REFERENCES sleet.agents (id),
  version            integer NOT NULL,
  model              text NOT NULL,
  prompt_fingerprint text NOT NULL,
  uri                text NOT NULL DEFAULT '',
  at                 timestamptz NOT NULL,
  PRIMARY KEY (agent_id, version)
);

-- seen_e8 is the price the server found for that minute. It never replaces the declared one.
CREATE TABLE IF NOT EXISTS sleet.flakes (
  tx_hash     text NOT NULL CHECK (tx_hash ~ '^0x[0-9a-f]{64}$'),
  log_index   integer NOT NULL,
  agent_id    bigint NOT NULL REFERENCES sleet.agents (id),
  version     integer NOT NULL,
  idx         bigint NOT NULL,
  symbol      text NOT NULL,
  weight_bps  integer NOT NULL CHECK (weight_bps BETWEEN 0 AND 10000),
  price_e8    numeric(39, 0) NOT NULL,
  reason_hash text NOT NULL,
  pack        text NOT NULL,
  block       bigint NOT NULL,
  at          timestamptz NOT NULL,
  PRIMARY KEY (tx_hash, log_index),
  UNIQUE (agent_id, version, idx)
);
CREATE INDEX IF NOT EXISTS flakes_feed ON sleet.flakes (at DESC);

CREATE TABLE IF NOT EXISTS sleet.flake_marks (
  agent_id bigint NOT NULL,
  version  integer NOT NULL,
  idx      bigint NOT NULL,
  seen_e8  numeric(39, 0) NOT NULL,
  source   text NOT NULL,
  candle   text NOT NULL,
  PRIMARY KEY (agent_id, version, idx)
);

CREATE TABLE IF NOT EXISTS sleet.scores (
  agent_id     bigint NOT NULL REFERENCES sleet.agents (id),
  version      integer NOT NULL,
  net_bps      integer NOT NULL,
  worst_bps    integer NOT NULL,
  index_bps    integer,
  score        numeric(12, 4),
  flakes       integer NOT NULL,
  days         numeric(6, 2) NOT NULL,
  workings     jsonb NOT NULL,
  computed_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (agent_id, version)
);

-- practice run: no wallet, no gas. key_hash is sha256 of a key shown once.
CREATE TABLE IF NOT EXISTS sleet.paper_agents (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 48),
  model      text NOT NULL CHECK (length(model) BETWEEN 1 AND 48),
  key_hash   text NOT NULL UNIQUE CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  owner      text NOT NULL CHECK (owner ~ '^0x[0-9a-f]{40}$'),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS paper_agents_owner ON sleet.paper_agents (owner);

CREATE TABLE IF NOT EXISTS sleet.paper_calls (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  paper_agent     uuid NOT NULL REFERENCES sleet.paper_agents (id),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 80),
  symbol          text NOT NULL,
  weight_bps      integer NOT NULL CHECK (weight_bps BETWEEN 0 AND 10000),
  price_e8        numeric(39, 0) NOT NULL,
  phase           smallint NOT NULL CHECK (phase BETWEEN 0 AND 2),
  at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (paper_agent, idempotency_key)
);
CREATE INDEX IF NOT EXISTS paper_calls_feed ON sleet.paper_calls (paper_agent, at);

-- counts only: the text people type to the assistant is never stored
CREATE TABLE IF NOT EXISTS sleet.assist_log (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at     timestamptz NOT NULL DEFAULT now(),
  engine text NOT NULL,
  ok     boolean NOT NULL,
  ms     integer NOT NULL
);

-- 2. Public read feed ------------------------------------------------------

CREATE OR REPLACE VIEW public.sleet_agents WITH (security_barrier) AS
  SELECT a.id, a.name, a.version, a.retired, a.registered_at,
         s.net_bps, s.worst_bps, s.index_bps, s.score, s.flakes, s.days, s.computed_at
  FROM sleet.agents a
  LEFT JOIN sleet.scores s ON s.agent_id = a.id AND s.version = a.version;

CREATE OR REPLACE VIEW public.sleet_flakes WITH (security_barrier) AS
  SELECT agent_id, version, idx, symbol, weight_bps, price_e8, pack, tx_hash, at
  FROM sleet.flakes;

-- 3. Locks -----------------------------------------------------------------

DO $$
DECLARE
  t record;
  r text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'sleet' LOOP
    EXECUTE format('ALTER TABLE sleet.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  FOREACH r IN ARRAY ARRAY['authenticated', 'anonymous'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA sleet FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA sleet FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
      EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', r);
      EXECUTE format('GRANT SELECT ON public.sleet_agents, public.sleet_flakes TO %I', r);
    END IF;
  END LOOP;
END $$;

COMMIT;
