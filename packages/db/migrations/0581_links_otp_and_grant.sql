-- phase: expand
-- requirements: LNK-017, LNK-018, LNK-019, LNK-020, LNK-021, LNK-037, STD-DB-02
-- The mutable half of the link OTP step-up (0540 left it to S2-T3). Neither table holds a code or a grant in the clear:
--   link_otp.code_hash is an HMAC-SHA256 of the 6-digit code under a key derived from LINK_SEAL_KEY (a bare SHA-256 of six digits is trivially reversed);
--   link_grant.grant_hash is the SHA-256 of a 256-bit random grant, which cannot be guessed from its hash.
-- contact_version_id is the verified contact version (customers.contact_version) the code or grant was issued to. A grant or code is honoured only while that
-- version is still the current verified one, so a changed verified email invalidates both on the next request (LNK-021) without a cross-module hook.
-- It is not a foreign key on purpose: the privacy procedure of CUR-034 may erase a contact version and must not be blocked by, or cascade into, link credentials.
-- app_user may UPDATE only the attempt counter and the used and invalidated times of a code, and the revoked time of a grant. Nothing is deleted here;
-- the retention job (LNK-053, LGL-021) adds its own narrow grant when it ships.

CREATE TABLE links.link_otp (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL,
  contact_version_id uuid NOT NULL,
  code_hash bytea NOT NULL CHECK (octet_length(code_hash) = 32),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  invalidated_at timestamptz,
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, link_id) REFERENCES links.secure_link (org_id, id),
  CHECK (expires_at > requested_at)
);

CREATE INDEX link_otp_link_idx ON links.link_otp (org_id, link_id, requested_at DESC);

ALTER TABLE links.link_otp ENABLE ROW LEVEL SECURITY;
ALTER TABLE links.link_otp FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON links.link_otp
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON links.link_otp TO app_user;
GRANT UPDATE (attempts, used_at, invalidated_at) ON links.link_otp TO app_user;

CREATE TABLE links.link_grant (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL,
  contact_version_id uuid NOT NULL,
  grant_hash bytea NOT NULL CHECK (octet_length(grant_hash) = 32),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, link_id) REFERENCES links.secure_link (org_id, id),
  UNIQUE (org_id, grant_hash),
  CHECK (expires_at > created_at)
);

CREATE INDEX link_grant_link_idx ON links.link_grant (org_id, link_id);

ALTER TABLE links.link_grant ENABLE ROW LEVEL SECURITY;
ALTER TABLE links.link_grant FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON links.link_grant
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON links.link_grant TO app_user;
GRANT UPDATE (revoked_at) ON links.link_grant TO app_user;
