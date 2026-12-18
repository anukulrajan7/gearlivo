-- phase: expand
-- requirements: LNK-012, LNK-013, LNK-037, ADR-0006, STD-DB-02
-- FOUNDER REVIEW REQUIRED: one SECURITY DEFINER function that reads links.secure_link across organizations (the link path, 0540 deferred it to S2-T3).
--   links.resolve_link(p_token_hash, p_now): a link is opened with its token alone, so the API has no organization yet (LNK-037) and cannot set
--   app.org_id. The function finds the one row with that token hash and returns four columns: its organization id, its link id, its purpose and
--   its derived state at p_now. It never returns the hash, the scope, the contact, the resource key or any count, so the only thing a caller learns
--   about a token is what it needs to open the organization transaction. The API then reloads the full row under that organization's RLS.
--   The state is derived with the same precedence as LNK-013 (revoked, used, expired, active); the API re-derives it from the full row.
-- Same pattern as 0103 and 0202: owned by migrator, search_path pinned to pg_catalog, revoked from PUBLIC, EXECUTE to app_user only, and a narrow
-- SELECT policy TO migrator that opens only while the function has set its own scope setting (app.definer_scope). app_user policies are unchanged.

GRANT SELECT ON links.secure_link TO migrator;

CREATE POLICY definer_link_resolve ON links.secure_link
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'resolve_link');

CREATE FUNCTION links.resolve_link(p_token_hash bytea, p_now timestamptz)
RETURNS TABLE (link_org_id uuid, link_id uuid, link_purpose text, link_state text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'resolve_link'
AS $$
  SELECT l.org_id,
         l.id,
         l.purpose,
         CASE
           WHEN l.revoked_at IS NOT NULL THEN 'revoked'
           WHEN l.max_uses IS NOT NULL AND l.use_count >= l.max_uses THEN 'used'
           WHEN p_now >= l.expires_at THEN 'expired'
           ELSE 'active'
         END
    FROM links.secure_link l
   WHERE l.token_hash = p_token_hash
$$;

ALTER FUNCTION links.resolve_link(bytea, timestamptz) OWNER TO migrator;
REVOKE ALL ON FUNCTION links.resolve_link(bytea, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION links.resolve_link(bytea, timestamptz) TO app_user;
