-- phase: expand
-- requirements: ADR-0010, CMD-009, STD-API-31, STD-API-32
-- FOUNDER REVIEW REQUIRED: one SECURITY DEFINER function that reads across organizations (the first one on a business table).
--   platform.pending_outbox_refs(p_limit, p_max_attempts, p_topics): the outbox relay in apps/worker has to find unpublished rows of
--   every organization before it knows any organization id. The function returns two columns only (org_id, id) of rows that are not published,
--   have fewer than p_max_attempts attempts and a topic in p_topics (the topics the worker can deliver; others stay pending, CMD-009). It never
--   returns a payload, a topic or a key.
--   The worker then claims each row under that row's own organization (SET LOCAL app.org_id), so reading and publishing a payload stays under RLS.
-- Same pattern as 0202: owned by migrator, search_path pinned, revoked from PUBLIC, EXECUTE to app_user only, and a narrow policy TO migrator
-- that opens only while the function has set its own scope setting (app.definer_scope). app_user policies are unchanged.

GRANT SELECT ON platform.outbox TO migrator;

CREATE POLICY definer_outbox_refs ON platform.outbox
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'outbox_refs');

CREATE FUNCTION platform.pending_outbox_refs(p_limit integer, p_max_attempts integer, p_topics text[])
RETURNS TABLE (ref_org_id uuid, ref_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'outbox_refs'
AS $$
  SELECT o.org_id, o.id
    FROM platform.outbox o
   WHERE o.published_at IS NULL
     AND o.attempts < p_max_attempts
     AND o.topic = ANY(p_topics)
   ORDER BY o.created_at
   LIMIT least(greatest(p_limit, 1), 500)
$$;

ALTER FUNCTION platform.pending_outbox_refs(integer, integer, text[]) OWNER TO migrator;
REVOKE ALL ON FUNCTION platform.pending_outbox_refs(integer, integer, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.pending_outbox_refs(integer, integer, text[]) TO app_user;
