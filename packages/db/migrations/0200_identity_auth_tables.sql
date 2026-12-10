-- phase: expand
-- requirements: WSP-001, WSP-004, WSP-028, WSP-029, CMD-028, CMD-056, ADR-0006, STD-DB-02
-- Better Auth 1.7.29 tables, snake_case columns mapped in apps/api/src/modules/identity/auth/create-auth.ts.
-- Closed list without org_id (STD-DB-02 Exception 2, registry packages/db/src/auth-tables.ts).
-- Only the auth layer reads or writes them: its pool sets app.auth_layer = 'on' at connection start.
-- Ids: generateId "uuid" makes Better Auth leave the id to the database, so each id has a gen_random_uuid() default.
-- A missing or other value denies every row. powersync_repl gets no grant: never synced.

CREATE TABLE identity."user" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  email_verified boolean NOT NULL DEFAULT false,
  image text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE identity.session (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES identity."user" (id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  platform text NOT NULL CHECK (platform IN ('web', 'mobile')),
  device_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX session_user_id_idx ON identity.session (user_id);
CREATE INDEX session_expires_at_idx ON identity.session (expires_at);

CREATE TABLE identity.account (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES identity."user" (id) ON DELETE CASCADE,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, account_id)
);

CREATE INDEX account_user_id_idx ON identity.account (user_id);

CREATE TABLE identity.verification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX verification_identifier_idx ON identity.verification (identifier);

CREATE TABLE identity.jwks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_key text NOT NULL,
  private_key text NOT NULL,
  alg text,
  crv text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);

ALTER TABLE identity."user" ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity."user" FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.session ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.session FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.account ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.account FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.verification ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.verification FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.jwks ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.jwks FORCE ROW LEVEL SECURITY;

CREATE POLICY auth_layer_only ON identity."user"
  FOR ALL TO app_user
  USING (nullif(current_setting('app.auth_layer', true), '') = 'on')
  WITH CHECK (nullif(current_setting('app.auth_layer', true), '') = 'on');

CREATE POLICY auth_layer_only ON identity.session
  FOR ALL TO app_user
  USING (nullif(current_setting('app.auth_layer', true), '') = 'on')
  WITH CHECK (nullif(current_setting('app.auth_layer', true), '') = 'on');

CREATE POLICY auth_layer_only ON identity.account
  FOR ALL TO app_user
  USING (nullif(current_setting('app.auth_layer', true), '') = 'on')
  WITH CHECK (nullif(current_setting('app.auth_layer', true), '') = 'on');

CREATE POLICY auth_layer_only ON identity.verification
  FOR ALL TO app_user
  USING (nullif(current_setting('app.auth_layer', true), '') = 'on')
  WITH CHECK (nullif(current_setting('app.auth_layer', true), '') = 'on');

CREATE POLICY auth_layer_only ON identity.jwks
  FOR ALL TO app_user
  USING (nullif(current_setting('app.auth_layer', true), '') = 'on')
  WITH CHECK (nullif(current_setting('app.auth_layer', true), '') = 'on');

GRANT SELECT, INSERT, UPDATE, DELETE ON
  identity."user", identity.session, identity.account, identity.verification, identity.jwks
  TO app_user;
