-- phase: expand
-- requirements: WSP-011, WSP-012, WSP-015, WSP-016, WSP-004, ADR-0006
-- FOUNDER REVIEW REQUIRED: this file adds three SECURITY DEFINER functions (ADR-0006 amended 2026-12-10).
--   identity.accept_invite(token_hash, user_id): the only way a not-yet-member becomes a member. It finds the invite by token hash,
--     checks it is not expired, revoked or used, checks the invited email equals the signed-in user's email, inserts exactly one
--     member row into the invite's own organization, marks the invite used, and returns the outcome and that organization id.
--   identity.find_active_memberships(user_id, session_id): read-only, three columns (org id, role, bound flag), for one user only.
--     The token builder needs the user's organization before any organization is known.
--   identity.create_org_owner_member(user_id): called once, right after org.create inserts the organization in the same transaction.
--     It works only in the caller's own organization context (app.org_id), only while that organization has no member yet,
--     and copies the user's email and name from the auth table into the first owner member row (the team list needs them).
-- All three are owned by migrator, pin search_path, are revoked from PUBLIC and granted EXECUTE to app_user only.
-- They run as migrator, which is subject to RLS. Each gets a narrow policy TO migrator that opens only while the function has set
-- its own scope setting (app.definer_scope), which only the function header sets. app_user policies are unchanged.
-- Grants to migrator are the minimum these two functions read or write. Tables are not owned by app_user.

GRANT SELECT, UPDATE ON identity.invite TO migrator;
GRANT SELECT, INSERT ON identity.member TO migrator;
GRANT SELECT ON identity.session_org TO migrator;
GRANT SELECT ON identity.organization TO migrator;
GRANT SELECT (id, email, name) ON identity."user" TO migrator;

CREATE POLICY definer_invite_select ON identity.invite
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'accept_invite');

CREATE POLICY definer_invite_update ON identity.invite
  FOR UPDATE TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'accept_invite')
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'accept_invite');

CREATE POLICY definer_member_select ON identity.member
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') IN ('accept_invite', 'find_memberships'));

CREATE POLICY definer_member_insert ON identity.member
  FOR INSERT TO migrator
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'accept_invite');

CREATE POLICY definer_session_org_select ON identity.session_org
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') = 'find_memberships');

CREATE POLICY definer_organization_select ON identity.organization
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY definer_user_select ON identity."user"
  FOR SELECT TO migrator
  USING (nullif(current_setting('app.auth_layer', true), '') = 'on');

CREATE FUNCTION identity.accept_invite(p_token_hash text, p_user_id uuid)
RETURNS TABLE (result_outcome text, result_org_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'accept_invite'
SET app.auth_layer = 'on'
AS $$
DECLARE
  v_invite identity.invite%ROWTYPE;
  v_email text;
  v_name text;
BEGIN
  SELECT u.email, u.name INTO v_email, v_name FROM identity."user" u WHERE u.id = p_user_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid;
    RETURN;
  END IF;

  SELECT i.* INTO v_invite FROM identity.invite i WHERE i.token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND OR v_invite.accepted_at IS NOT NULL OR v_invite.revoked_at IS NOT NULL OR v_invite.expires_at <= now() THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid;
    RETURN;
  END IF;

  IF v_invite.email <> lower(v_email) THEN
    RETURN QUERY SELECT 'email_mismatch'::text, NULL::uuid;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM identity.member m WHERE m.org_id = v_invite.org_id AND m.user_id = p_user_id AND m.status = 'active') THEN
    RETURN QUERY SELECT 'already_member'::text, NULL::uuid;
    RETURN;
  END IF;

  INSERT INTO identity.member (org_id, user_id, email, display_name, role)
  VALUES (v_invite.org_id, p_user_id, lower(v_email), coalesce(nullif(btrim(v_name), ''), split_part(v_email, '@', 1)), v_invite.role);

  UPDATE identity.invite SET accepted_at = now(), accepted_by = p_user_id WHERE org_id = v_invite.org_id AND id = v_invite.id;

  RETURN QUERY SELECT 'accepted'::text, v_invite.org_id;
END;
$$;

CREATE FUNCTION identity.find_active_memberships(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (result_org_id uuid, result_role text, result_bound boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'find_memberships'
AS $$
  SELECT m.org_id,
         m.role,
         EXISTS (SELECT 1 FROM identity.session_org s WHERE s.org_id = m.org_id AND s.session_id = p_session_id AND s.user_id = p_user_id)
    FROM identity.member m
   WHERE m.user_id = p_user_id AND m.status = 'active'
   ORDER BY m.joined_at, m.org_id;
$$;

CREATE FUNCTION identity.create_org_owner_member(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.auth_layer = 'on'
AS $$
DECLARE
  v_org uuid := nullif(current_setting('app.org_id', true), '')::uuid;
  v_email text;
  v_name text;
  v_id uuid;
BEGIN
  IF v_org IS NULL OR NOT EXISTS (SELECT 1 FROM identity.organization o WHERE o.org_id = v_org) THEN
    RAISE EXCEPTION 'no organization in context' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM identity.member m WHERE m.org_id = v_org) THEN
    RAISE EXCEPTION 'organization already has members' USING ERRCODE = '42501';
  END IF;
  SELECT u.email, u.name INTO v_email, v_name FROM identity."user" u WHERE u.id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'unknown user' USING ERRCODE = '42501';
  END IF;
  INSERT INTO identity.member (org_id, user_id, email, display_name, role)
  VALUES (v_org, p_user_id, lower(v_email), coalesce(nullif(btrim(v_name), ''), split_part(v_email, '@', 1)), 'owner')
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

ALTER FUNCTION identity.accept_invite(text, uuid) OWNER TO migrator;
ALTER FUNCTION identity.find_active_memberships(uuid, uuid) OWNER TO migrator;
ALTER FUNCTION identity.create_org_owner_member(uuid) OWNER TO migrator;

REVOKE ALL ON FUNCTION identity.accept_invite(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION identity.find_active_memberships(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION identity.create_org_owner_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity.accept_invite(text, uuid) TO app_user;
GRANT EXECUTE ON FUNCTION identity.find_active_memberships(uuid, uuid) TO app_user;
GRANT EXECUTE ON FUNCTION identity.create_org_owner_member(uuid) TO app_user;
