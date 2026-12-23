-- phase: expand
-- requirements: NTF-005, NTF-018, NTF-019, NTF-023, NTF-041, ADR-0010, ADR-0022
-- FOUNDER REVIEW REQUIRED (do not merge before ADR-0022 is Accepted): three SECURITY DEFINER functions that read across organizations.
--   comms.due_send_jobs(p_limit): the sender has to find due jobs of every organization before it knows any organization id. Returns (org_id, notice_id)
--   of unfinished jobs whose next_try_at has passed, priority lane first (NTF-019), then in creation order (NTF-018).
--   comms.orgs_with_lines_out(p_limit, p_after): the return-reminder scan (NTF-005). Returns the ids of organizations that have a line 'out', in id order;
--   pass the last id as p_after for the next page.
--   comms.attempt_by_provider_message(p_provider_message_id): a provider webhook names only the message id (NTF-023). Returns (org_id, attempt_id).
--   delivery_event_message_one_org (0700) means it can only be the right organization.
-- None returns an address, a field, a secret or a status. The caller then works under that organization (SET LOCAL app.org_id), so RLS applies.
-- Same pattern as 0103 and 0590: owned by migrator, search_path pinned, revoked from PUBLIC, EXECUTE to app_user only, and a narrow policy TO migrator
-- that opens only while the function has set its own scope setting (app.definer_scope). app_user policies are unchanged.

-- rental.rental_line is a live table: give up rather than queue rental queries behind this migration.
SET LOCAL lock_timeout = '5s';

GRANT SELECT ON comms.send_job, comms.delivery_event, rental.rental_line TO migrator;

CREATE POLICY definer_due_send_jobs ON comms.send_job
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'due_send_jobs');

CREATE POLICY definer_orgs_with_lines_out ON rental.rental_line
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'orgs_with_lines_out');

CREATE POLICY definer_attempt_by_provider_message ON comms.delivery_event
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'attempt_by_provider_message');

CREATE FUNCTION comms.due_send_jobs(p_limit integer)
RETURNS TABLE (ref_org_id uuid, ref_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'due_send_jobs'
AS $$
  SELECT j.org_id, j.notice_id
    FROM comms.send_job j
   WHERE j.done_at IS NULL
     AND j.next_try_at <= clock_timestamp()
   ORDER BY (j.lane = 'priority') DESC, j.created_at
   LIMIT least(greatest(p_limit, 1), 500)
$$;

CREATE FUNCTION comms.orgs_with_lines_out(p_limit integer, p_after uuid DEFAULT NULL)
RETURNS TABLE (ref_org_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'orgs_with_lines_out'
AS $$
  SELECT DISTINCT l.org_id
    FROM rental.rental_line l
   WHERE l.status = 'out'
     AND (p_after IS NULL OR l.org_id > p_after)
   ORDER BY l.org_id
   LIMIT least(greatest(p_limit, 1), 500)
$$;

CREATE FUNCTION comms.attempt_by_provider_message(p_provider_message_id text)
RETURNS TABLE (ref_org_id uuid, ref_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'attempt_by_provider_message'
AS $$
  SELECT e.org_id, e.attempt_id
    FROM comms.delivery_event e
   WHERE e.provider_message_id = p_provider_message_id
   ORDER BY e.created_at, e.id
   LIMIT 1
$$;

ALTER FUNCTION comms.due_send_jobs(integer) OWNER TO migrator;
ALTER FUNCTION comms.orgs_with_lines_out(integer, uuid) OWNER TO migrator;
ALTER FUNCTION comms.attempt_by_provider_message(text) OWNER TO migrator;
REVOKE ALL ON FUNCTION comms.due_send_jobs(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION comms.orgs_with_lines_out(integer, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION comms.attempt_by_provider_message(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION comms.due_send_jobs(integer) TO app_user;
GRANT EXECUTE ON FUNCTION comms.orgs_with_lines_out(integer, uuid) TO app_user;
GRANT EXECUTE ON FUNCTION comms.attempt_by_provider_message(text) TO app_user;
