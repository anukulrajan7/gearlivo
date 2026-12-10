-- phase: expand
-- requirements: STD-DB-01, STD-DB-10, CMD-010
-- Roles are created NOLOGIN here. Passwords and LOGIN are set outside migrations (STD-DB-10).
-- Must run as a role that can CREATE ROLE (CI bootstrap), not as app_user.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'migrator') THEN
    CREATE ROLE migrator NOLOGIN NOSUPERUSER NOBYPASSRLS NOREPLICATION;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN NOSUPERUSER NOBYPASSRLS NOREPLICATION;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'powersync_repl') THEN
    CREATE ROLE powersync_repl NOLOGIN NOSUPERUSER NOBYPASSRLS REPLICATION;
  END IF;
END
$$;

CREATE SCHEMA identity AUTHORIZATION migrator;
CREATE SCHEMA catalog AUTHORIZATION migrator;
CREATE SCHEMA platform AUTHORIZATION migrator;

GRANT USAGE ON SCHEMA identity, catalog, platform TO app_user, powersync_repl;
