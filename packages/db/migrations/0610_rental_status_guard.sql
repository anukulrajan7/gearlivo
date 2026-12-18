-- phase: expand
-- requirements: GP-004, GP-007, GP-008, GP-042, ADR-0001, STD-DB-26
-- The rental status moves held in the database too, so a bypassed handler still cannot make an illegal move (STD-DB-26).
-- draft -> reserved (GP-042: only rental.reserve), reserved -> active (first dispatch), active -> partially_returned -> completed, and cancelled only
-- from draft or reserved (GP-007). completed and cancelled are terminal. A test compares this function with packages/domain transitionRental.
-- INSERT is not restricted: fixtures and imports may create a rental in any state; the guard watches moves, not birth.
-- Reservations are never deleted (no DELETE grant). Their status only moves forward: held -> active, released or ended; active -> ended. Only a held reservation can be released (an active one is on a unit that is out and ends at return).
-- An ended or released reservation accepts no change. Held and active ones may change their period (an extension moves end_on and ADR-0001 makes the constraint check it).

CREATE FUNCTION rental.is_valid_rental_transition(from_status text, to_status text) RETURNS boolean
  LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = ''
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM (VALUES
        ('draft', 'reserved'), ('draft', 'cancelled'),
        ('reserved', 'active'), ('reserved', 'cancelled'),
        ('active', 'partially_returned'), ('active', 'completed'),
        ('partially_returned', 'completed')
      ) AS t (f, t) WHERE t.f = from_status AND t.t = to_status
    )
  $$;

CREATE FUNCTION rental.rental_guard() RETURNS trigger
  LANGUAGE plpgsql SET search_path = ''
  AS $$
BEGIN
  IF NEW.org_id IS DISTINCT FROM OLD.org_id OR NEW.id IS DISTINCT FROM OLD.id OR NEW.customer_id IS DISTINCT FROM OLD.customer_id THEN
    RAISE EXCEPTION 'a rental keeps its organization, id and customer' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT rental.is_valid_rental_transition(OLD.status, NEW.status) THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: rental % to %', OLD.status, NEW.status USING ERRCODE = 'P0001';
    END IF;
  ELSIF OLD.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: a % rental accepts no change', OLD.status USING ERRCODE = 'P0001';
  END IF;
  NEW.row_version := OLD.row_version + 1;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END
$$;

CREATE TRIGGER rental_guard BEFORE UPDATE ON rental.rental
  FOR EACH ROW EXECUTE FUNCTION rental.rental_guard();

CREATE FUNCTION rental.reservation_guard() RETURNS trigger
  LANGUAGE plpgsql SET search_path = ''
  AS $$
BEGIN
  IF NEW.org_id IS DISTINCT FROM OLD.org_id OR NEW.id IS DISTINCT FROM OLD.id OR NEW.rental_id IS DISTINCT FROM OLD.rental_id
     OR NEW.rental_line_id IS DISTINCT FROM OLD.rental_line_id OR NEW.asset_id IS DISTINCT FROM OLD.asset_id THEN
    RAISE EXCEPTION 'a reservation keeps its rental, line and unit' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.status IN ('ended', 'released') THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: a % reservation accepts no change', OLD.status USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'held' AND NEW.status IN ('active', 'released', 'ended'))
    OR (OLD.status = 'active' AND NEW.status = 'ended')
  ) THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: reservation % to %', OLD.status, NEW.status USING ERRCODE = 'P0001';
  END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END
$$;

CREATE TRIGGER reservation_guard BEFORE UPDATE ON rental.reservation
  FOR EACH ROW EXECUTE FUNCTION rental.reservation_guard();
