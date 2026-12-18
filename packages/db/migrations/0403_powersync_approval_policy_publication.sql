-- phase: expand
-- requirements: WSP-023, WSP-025, WSP-020, CMD-027, STD-DB-37, ADR-0004
-- FOUNDER REVIEW REQUIRED: security change to the sync surface (a new published table).
-- Publishes identity.approval_policy to the approval_policy_owner sync stream (WSP-S10 reads the policy versions from the device).
-- The table holds the policy switches and thresholds in paise, who saved a version and when; nothing secret, and it is append-only (0201).
-- The policy lets the replication role read every org; which org and role gets a row is decided only by the sync stream, from the signed JWT.
-- 0400 listed this table as not published on purpose; this migration changes that for the owner-only stream.

GRANT SELECT ON identity.approval_policy TO powersync_repl;

CREATE POLICY powersync_repl_read ON identity.approval_policy FOR SELECT TO powersync_repl USING (true);

ALTER PUBLICATION powersync ADD TABLE identity.approval_policy;
