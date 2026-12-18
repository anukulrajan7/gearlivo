-- phase: expand
-- requirements: GP-081, GP-024, RF-056, STD-DB-26
-- returned_on is the calendar date of the return time in the organization timezone (GP-081). The billing job reads it as the return date r of RBS-021.
-- It is set once, in the same transaction as the custody movement: a database trigger lets it go from empty to a date and refuses every later change,
-- so a wrong return is corrected by a new record, never by editing the date (GP-OQ-26). returned_at (the return instant) keeps the same once-only rule.
-- Only a returned line has one: a line that is not returned keeps both empty. Rows made before this migration have neither.

ALTER TABLE rental.rental_line
  ADD COLUMN returned_on date,
  ADD CONSTRAINT rental_line_returned_pair CHECK (returned_on IS NULL OR returned_at IS NOT NULL);

CREATE FUNCTION rental.rental_line_returned_guard() RETURNS trigger
  LANGUAGE plpgsql SET search_path = ''
  AS $$
BEGIN
  IF OLD.returned_on IS NOT NULL AND NEW.returned_on IS DISTINCT FROM OLD.returned_on THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: returned_on is set once and never changes (GP-081)' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.returned_at IS NOT NULL AND NEW.returned_at IS DISTINCT FROM OLD.returned_at THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: returned_at is set once and never changes (GP-081)' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER rental_line_returned_guard BEFORE UPDATE ON rental.rental_line
  FOR EACH ROW EXECUTE FUNCTION rental.rental_line_returned_guard();
