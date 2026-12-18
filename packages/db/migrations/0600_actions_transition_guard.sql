-- phase: expand
-- requirements: SA-001, SA-002, SA-004, SA-008, SA-015, SA-016, SA-033, ACT-02, STD-DB-26
-- Appendix B of the smart-actions spec held in the database too, so a bypassed handler still cannot make an illegal move (STD-DB-26).
-- A test compares this function with packages/domain transitionAction for every type and every from/to pair, so the two cannot drift.
-- Only a change of the state column is listed. A reassign (B11) and a narrowing amend (B17) keep the state and need no row here.
-- approved -> completed exists for EXTEND only (B23: auto-approved, effect committed with creation). verified -> cancelled does not exist:
-- a verified action already holds a committed effect (SA-010).
-- Also here: the typed outcome of a completed action (Appendix C), a typed reason code (no free text, SA-016), an assignee rule
-- (assigned, executing and verified always hold an assignee and a due time), and the deferred "lines" rule of SA-015.

ALTER TABLE actions.smart_action
  ADD COLUMN outcome_code text CHECK (outcome_code IN (
    'delivered_acknowledged', 'returned', 'inspection_passed', 'inspection_failed', 'repaired', 'not_repairable', 'replacement_delivered', 'dates_extended'
  )),
  ADD COLUMN reason_code text CHECK (reason_code IN ('post_return', 'post_repair', 'fault_check', 'periodic')),
  ADD CONSTRAINT smart_action_outcome_set_when_completed CHECK ((state = 'completed') = (outcome_code IS NOT NULL)),
  ADD CONSTRAINT smart_action_outcome_matches_type CHECK (
    outcome_code IS NULL
    OR (type = 'DELIVER' AND outcome_code = 'delivered_acknowledged')
    OR (type IN ('COLLECT', 'RETURN') AND outcome_code = 'returned')
    OR (type = 'INSPECT' AND outcome_code IN ('inspection_passed', 'inspection_failed'))
    OR (type = 'REPAIR' AND outcome_code IN ('repaired', 'not_repairable'))
    OR (type = 'REPLACE' AND outcome_code = 'replacement_delivered')
    OR (type = 'EXTEND' AND outcome_code = 'dates_extended')
  ),
  ADD CONSTRAINT smart_action_assigned_has_assignee CHECK (state NOT IN ('assigned', 'executing', 'verified') OR (assignee_id IS NOT NULL AND due_at IS NOT NULL));

CREATE FUNCTION actions.is_valid_action_transition(action_type text, from_state text, to_state text) RETURNS boolean
  LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = ''
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM (VALUES
        ('requested', 'proposed'), ('requested', 'approved'), ('requested', 'cancelled'),
        ('proposed', 'approved'), ('proposed', 'cancelled'),
        ('approved', 'assigned'), ('approved', 'blocked'), ('approved', 'cancelled'),
        ('assigned', 'executing'), ('assigned', 'blocked'), ('assigned', 'cancelled'),
        ('executing', 'verified'), ('executing', 'completed'), ('executing', 'blocked'), ('executing', 'cancelled'),
        ('verified', 'completed'),
        ('blocked', 'approved'), ('blocked', 'assigned'), ('blocked', 'executing'), ('blocked', 'cancelled')
      ) AS t (f, t) WHERE t.f = from_state AND t.t = to_state
    ) OR (action_type = 'EXTEND' AND from_state = 'approved' AND to_state = 'completed')
  $$;

CREATE FUNCTION actions.smart_action_guard() RETURNS trigger
  LANGUAGE plpgsql SET search_path = ''
  AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.state NOT IN ('requested', 'proposed', 'approved') THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: an action cannot be created in state %', NEW.state USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.org_id IS DISTINCT FROM OLD.org_id OR NEW.id IS DISTINCT FROM OLD.id OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.rental_id IS DISTINCT FROM OLD.rental_id OR NEW.asset_id IS DISTINCT FROM OLD.asset_id
     OR NEW.origin IS DISTINCT FROM OLD.origin OR NEW.proposed_by IS DISTINCT FROM OLD.proposed_by OR NEW.reason_code IS DISTINCT FROM OLD.reason_code THEN
    RAISE EXCEPTION 'action type, target, origin and proposer are immutable (SA-003)' USING ERRCODE = 'P0001';
  END IF;

  IF OLD.state IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: a % action accepts no change (SA-004)', OLD.state USING ERRCODE = 'P0001';
  END IF;

  IF NEW.state IS DISTINCT FROM OLD.state THEN
    IF NOT actions.is_valid_action_transition(OLD.type, OLD.state, NEW.state) THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: % to %', OLD.state, NEW.state USING ERRCODE = 'P0001';
    END IF;
    IF OLD.state = 'blocked' AND NEW.state <> 'cancelled' AND NEW.state IS DISTINCT FROM OLD.resume_state THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: a blocked action returns to its resume state % (SA-008)', OLD.resume_state USING ERRCODE = 'P0001';
    END IF;
  END IF;

  NEW.row_version := OLD.row_version + 1;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END
$$;

CREATE TRIGGER smart_action_guard BEFORE INSERT OR UPDATE ON actions.smart_action
  FOR EACH ROW EXECUTE FUNCTION actions.smart_action_guard();

CREATE FUNCTION actions.require_action_lines() RETURNS trigger
  LANGUAGE plpgsql SET search_path = ''
  AS $$
BEGIN
  IF NEW.type IN ('DELIVER', 'COLLECT', 'RETURN', 'REPLACE', 'EXTEND')
     AND NOT EXISTS (SELECT 1 FROM actions.smart_action_line l WHERE l.org_id = NEW.org_id AND l.action_id = NEW.id) THEN
    RAISE EXCEPTION 'a % action needs a rental and at least one line (SA-015)', NEW.type USING ERRCODE = '23514';
  END IF;
  IF NEW.type IN ('DELIVER', 'COLLECT', 'RETURN', 'REPLACE', 'EXTEND') AND NEW.rental_id IS NULL THEN
    RAISE EXCEPTION 'a % action needs a rental (SA-015)', NEW.type USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER smart_action_requires_lines AFTER INSERT ON actions.smart_action
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION actions.require_action_lines();
