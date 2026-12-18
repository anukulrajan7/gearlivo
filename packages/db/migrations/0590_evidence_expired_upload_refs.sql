-- phase: expand
-- requirements: EVD-011, ADR-0009, ADR-0010
-- FOUNDER REVIEW REQUIRED: a second SECURITY DEFINER function that reads across organizations (the first is platform.pending_outbox_refs, 0103).
--   evidence.expired_upload_refs(p_limit): the worker's expiry sweep has to find uploads of every organization that were never completed
--   before it knows any organization id. It returns two columns only (org_id, id) of rows still 'uploading' whose upload_expires_at has passed.
--   It never returns a key, a hash or any other column. The worker then locks each row under that row's own organization (SET LOCAL app.org_id),
--   so the status change and the object delete stay under RLS.
-- Same pattern as 0103: owned by migrator, search_path pinned, revoked from PUBLIC, EXECUTE to app_user only, and a narrow policy TO migrator
-- that opens only while the function has set its own scope setting (app.definer_scope). app_user policies are unchanged.

GRANT SELECT ON evidence.evidence_item TO migrator;

CREATE POLICY definer_expired_upload_refs ON evidence.evidence_item
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'expired_upload_refs');

CREATE FUNCTION evidence.expired_upload_refs(p_limit integer)
RETURNS TABLE (ref_org_id uuid, ref_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'expired_upload_refs'
AS $$
  SELECT e.org_id, e.id
    FROM evidence.evidence_item e
   WHERE e.status = 'uploading'
     AND e.upload_expires_at < clock_timestamp()
   ORDER BY e.upload_expires_at
   LIMIT least(greatest(p_limit, 1), 500)
$$;

ALTER FUNCTION evidence.expired_upload_refs(integer) OWNER TO migrator;
REVOKE ALL ON FUNCTION evidence.expired_upload_refs(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION evidence.expired_upload_refs(integer) TO app_user;
