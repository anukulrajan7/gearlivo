-- phase: expand
-- requirements: SA-015, SA-019, SA-004, ACT-01
-- Appendix D conflict groups as partial unique indexes: at most one open action per group and key (SA-019).
-- Asset-keyed groups (fix = REPAIR, check = INSPECT) index smart_action directly.
-- Line-keyed groups (outbound = DELIVER, inbound = COLLECT and RETURN, swap = REPLACE, term = EXTEND) cannot see the action state from the line table,
-- so each line carries its group and an open flag. The group is set from the parent action by a BEFORE INSERT trigger, so a caller cannot choose it.
-- The flag is cleared by a SECURITY DEFINER trigger when the action reaches completed or cancelled; app_user has no UPDATE grant on it.
-- The same trigger checks that a line belongs to the action's rental (SA-015).

ALTER TABLE actions.smart_action_line
  ADD COLUMN conflict_group text CHECK (conflict_group IN ('outbound', 'inbound', 'swap', 'term')),
  ADD COLUMN is_open boolean NOT NULL DEFAULT true;

CREATE FUNCTION actions.smart_action_line_guard() RETURNS trigger
  LANGUAGE plpgsql SET search_path = ''
  AS $$
DECLARE
  parent record;
BEGIN
  SELECT a.type, a.rental_id, a.state INTO parent FROM actions.smart_action a WHERE a.org_id = NEW.org_id AND a.id = NEW.action_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the action of a line must exist first' USING ERRCODE = '23503';
  END IF;
  IF parent.rental_id IS DISTINCT FROM NEW.rental_id THEN
    RAISE EXCEPTION 'a line must belong to the rental of its action (SA-015)' USING ERRCODE = '23514';
  END IF;
  NEW.conflict_group := CASE parent.type
    WHEN 'DELIVER' THEN 'outbound'
    WHEN 'COLLECT' THEN 'inbound'
    WHEN 'RETURN' THEN 'inbound'
    WHEN 'REPLACE' THEN 'swap'
    WHEN 'EXTEND' THEN 'term'
    ELSE NULL
  END;
  NEW.is_open := parent.state NOT IN ('completed', 'cancelled');
  RETURN NEW;
END
$$;

CREATE TRIGGER smart_action_line_guard BEFORE INSERT ON actions.smart_action_line
  FOR EACH ROW EXECUTE FUNCTION actions.smart_action_line_guard();

CREATE FUNCTION actions.close_action_lines() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
  AS $$
BEGIN
  UPDATE actions.smart_action_line SET is_open = false WHERE org_id = NEW.org_id AND action_id = NEW.id AND is_open;
  RETURN NULL;
END
$$;

REVOKE ALL ON FUNCTION actions.close_action_lines() FROM PUBLIC;

CREATE TRIGGER smart_action_close_lines AFTER UPDATE OF state ON actions.smart_action
  FOR EACH ROW WHEN (NEW.state IN ('completed', 'cancelled') AND OLD.state NOT IN ('completed', 'cancelled'))
  EXECUTE FUNCTION actions.close_action_lines();

CREATE UNIQUE INDEX smart_action_line_one_open_per_group ON actions.smart_action_line (org_id, rental_line_id, conflict_group)
  WHERE is_open AND removed_at IS NULL AND conflict_group IS NOT NULL;

CREATE UNIQUE INDEX smart_action_one_open_per_asset_type ON actions.smart_action (org_id, asset_id, type)
  WHERE type IN ('REPAIR', 'INSPECT') AND state NOT IN ('completed', 'cancelled');
