-- phase: expand
-- requirements: STD-DB-01, STD-DB-10, ADR-0004, ADR-0010
-- One schema per module (STD-DB-01). Nothing here is published to PowerSync: sync streams come with S2-T12 (STD-DB-37).
-- powersync_repl gets USAGE only; it has no table grant until a stream needs one.
-- pgboss is the job-queue schema (ADR-0010). pg-boss installs and upgrades its own tables on worker start, so app_user owns this
-- one schema. It holds queue rows only (no tenant tables, nothing under RLS) and the tenant schemas above stay owned by migrator.

CREATE SCHEMA customers AUTHORIZATION migrator;
CREATE SCHEMA rental AUTHORIZATION migrator;
CREATE SCHEMA actions AUTHORIZATION migrator;
CREATE SCHEMA finance AUTHORIZATION migrator;
CREATE SCHEMA links AUTHORIZATION migrator;
CREATE SCHEMA evidence AUTHORIZATION migrator;
CREATE SCHEMA pgboss AUTHORIZATION app_user;

GRANT USAGE ON SCHEMA customers, rental, actions, finance, links, evidence TO app_user, powersync_repl;
