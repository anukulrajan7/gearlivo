-- phase: expand
-- requirements: CAT-018, CAT-020, CAT-025, CAT-010, CAT-008, CAT-011, STD-DB-26
-- The transition table of CAT-018 held in the database too, so a bypassed handler still cannot make an illegal move (STD-DB-26).
-- A test compares this list with packages/domain transitionAsset for all 36 pairs, so the two cannot drift.
-- repair -> repair is a custody-only hand-off and changes no state column, so it is not listed.
-- The same trigger keeps identity columns immutable and bumps row_version on every update (CAT-012).

CREATE FUNCTION catalog.is_valid_asset_transition(from_state text, to_state text) RETURNS boolean
  LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = ''
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM (VALUES
        ('available', 'out'), ('available', 'inspection'), ('available', 'repair'), ('available', 'retired'), ('available', 'lost'),
        ('out', 'inspection'), ('out', 'lost'),
        ('inspection', 'available'), ('inspection', 'repair'), ('inspection', 'retired'), ('inspection', 'lost'),
        ('repair', 'inspection'), ('repair', 'retired'), ('repair', 'lost'),
        ('lost', 'out'), ('lost', 'inspection'), ('lost', 'retired')
      ) AS t (f, t) WHERE t.f = from_state AND t.t = to_state
    )
  $$;

CREATE FUNCTION catalog.asset_unit_guard() RETURNS trigger
  LANGUAGE plpgsql SET search_path = ''
  AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.state IN ('out', 'lost', 'retired') THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: a unit cannot be created in state %', NEW.state USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.org_id IS DISTINCT FROM OLD.org_id OR NEW.id IS DISTINCT FROM OLD.id OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.public_code IS DISTINCT FROM OLD.public_code OR NEW.serial IS DISTINCT FROM OLD.serial
     OR NEW.serial_key IS DISTINCT FROM OLD.serial_key OR NEW.model_id IS DISTINCT FROM OLD.model_id THEN
    RAISE EXCEPTION 'asset identity columns are immutable (CAT-008, CAT-010, CAT-012)' USING ERRCODE = 'P0001';
  END IF;

  IF NEW.state IS DISTINCT FROM OLD.state THEN
    IF NOT catalog.is_valid_asset_transition(OLD.state, NEW.state) THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: % to %', OLD.state, NEW.state USING ERRCODE = 'P0001';
    END IF;
    IF OLD.state = 'lost' AND NEW.state = 'retired' AND NEW.retire_reason IS DISTINCT FROM 'written_off' THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: a lost unit retires only with reason written_off (CAT-020)' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  NEW.row_version := OLD.row_version + 1;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END
$$;

CREATE TRIGGER asset_unit_guard BEFORE INSERT OR UPDATE ON catalog.asset_unit
  FOR EACH ROW EXECUTE FUNCTION catalog.asset_unit_guard();
