-- phase: expand
-- requirements: CMD-027, CAT-037, STD-DB-37, ADR-0004
-- Publishes exactly the tables the sync streams in packages/db/sync/sync-config.yaml read, and gives powersync_repl its own SELECT policy on each.
-- Under FORCE RLS the replication role copies zero rows without it (walking-skeleton RESULT problem 2). The role has no BYPASSRLS; PSYNC_S1145 is accepted (ADR-0004 amendment 2026-12-03).
-- The policy lets the replication role read every org: it is the service that fans rows out. Which role of which org may receive a row is decided only by the sync streams, from the signed JWT.
-- Not published on purpose: identity.invite, identity.session_org, identity.org_lifecycle_event, auth tables, platform.* and catalog.asset_counter.
-- identity.approval_policy was unpublished here and is published to owners only by 0403 (2026-12-18).

GRANT SELECT ON
  identity.organization,
  identity.member,
  catalog.model,
  catalog.asset_unit,
  catalog.asset_financial,
  catalog.asset_event,
  catalog.movement
TO powersync_repl;

CREATE POLICY powersync_repl_read ON identity.organization FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON identity.member FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON catalog.model FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON catalog.asset_unit FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON catalog.asset_financial FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON catalog.asset_event FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON catalog.movement FOR SELECT TO powersync_repl USING (true);

CREATE PUBLICATION powersync FOR TABLE
  identity.organization,
  identity.member,
  catalog.model,
  catalog.asset_unit,
  catalog.asset_financial,
  catalog.asset_event,
  catalog.movement;
