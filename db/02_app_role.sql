-- The website signs in to Postgres as this role, never as the owner.
-- 1. Replace the password below with a long random one of your own (32+ characters).
-- 2. Run this in the Neon SQL Editor, after 01_schema.sql.
-- 3. DATABASE_URL = your pooled Neon connection string with the user and password swapped
--    for sleet_app and this password. Never save the real password in this file or in git.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sleet_app') THEN
    CREATE ROLE sleet_app LOGIN PASSWORD 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';
  END IF;
END $$;

GRANT USAGE ON SCHEMA sleet TO sleet_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  sleet.nonces, sleet.sessions, sleet.rate_hits TO sleet_app;
GRANT SELECT, INSERT, UPDATE ON
  sleet.cursors, sleet.vaults, sleet.agents, sleet.scores, sleet.paper_agents, sleet.flake_marks TO sleet_app;
-- append only: the app can add records here and can never edit or delete one
GRANT SELECT, INSERT ON
  sleet.vault_events, sleet.agent_versions, sleet.flakes, sleet.paper_calls, sleet.assist_log TO sleet_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA sleet TO sleet_app;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'sleet' LOOP
    EXECUTE format('DROP POLICY IF EXISTS app_only ON sleet.%I', t.tablename);
    EXECUTE format('CREATE POLICY app_only ON sleet.%I TO sleet_app USING (true) WITH CHECK (true)', t.tablename);
  END LOOP;
END $$;
