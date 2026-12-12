-- phase: expand
-- requirements: CMD-027, CMD-028, WSP-013, WSP-014, STD-DB-37, ADR-0004
-- Publishes identity.invite to the invites_owner sync stream. The publication has a column list, so token_hash and accepted_by are never streamed from the WAL.
-- powersync_repl needs table-wide SELECT: its initial snapshot runs SELECT * (a column-level grant fails with "permission denied", seen in the leak stack).
-- So token_hash can be read by the replication service, but invites_owner never selects it, and the leak tests prove it never reaches device bytes.
-- The hash is a SHA-256 of 32 random bytes (STD-DB-04 exception in 0201). The policy lets the replication role read every org; which org and role gets a row is decided only by the sync stream, from the signed JWT.

GRANT SELECT ON identity.invite TO powersync_repl;

CREATE POLICY powersync_repl_read ON identity.invite FOR SELECT TO powersync_repl USING (true);

ALTER PUBLICATION powersync ADD TABLE identity.invite (id, org_id, email, role, invited_by, expires_at, resend_count, revoked_at, accepted_at, created_at);
