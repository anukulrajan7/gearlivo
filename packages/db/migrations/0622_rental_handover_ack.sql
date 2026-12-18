-- phase: expand
-- requirements: GP-015, GP-016, GP-019, GP-043, GP-047, GP-OQ-07, STD-DB-20
-- One acknowledgement per rental line, insert-only (PRD section 5.1 #3, #7). UNIQUE (org_id, rental_line_id) is the structural guard of section 5.2 #2:
-- two devices acknowledging the same line cannot both insert, so a line never gets two custody movements. movement_id points at the one catalog.movement row written
-- in the same transaction (from the stock location to the recipient); that table stays insert-only too.
-- method signature = a person at a device (drawn image evidence or a typed name with the confirmation of GP-047); link_ack = a handover_ack link grant (GP-016).
-- terms_accepted is true on the first acknowledgement of a rental, which records acceptance of the pinned terms version (GP-OQ-07).

CREATE TABLE rental.handover_ack (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  action_id uuid NOT NULL,
  rental_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  movement_id uuid NOT NULL,
  method text NOT NULL CHECK (method IN ('signature', 'link_ack')),
  signer_name text NOT NULL CHECK (char_length(btrim(signer_name)) BETWEEN 1 AND 120),
  signature_evidence_id uuid,
  typed_confirmed boolean NOT NULL DEFAULT false,
  terms_version text NOT NULL CHECK (char_length(terms_version) BETWEEN 1 AND 64),
  terms_accepted boolean NOT NULL DEFAULT false,
  actor_type text NOT NULL CHECK (actor_type IN ('user', 'link')),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  client_created_at timestamptz,
  acknowledged_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, rental_line_id),
  UNIQUE (org_id, movement_id),
  UNIQUE (org_id, command_id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id),
  FOREIGN KEY (org_id, recipient_id) REFERENCES customers.recipient (org_id, id),
  FOREIGN KEY (org_id, movement_id) REFERENCES catalog.movement (org_id, id),
  FOREIGN KEY (org_id, signature_evidence_id) REFERENCES evidence.evidence_item (org_id, id),
  CHECK ((method = 'link_ack') = (actor_type = 'link')),
  CHECK (method = 'link_ack' OR signature_evidence_id IS NOT NULL OR typed_confirmed)
);

CREATE INDEX handover_ack_rental_idx ON rental.handover_ack (org_id, rental_id, seq);
CREATE INDEX handover_ack_action_idx ON rental.handover_ack (org_id, action_id);

ALTER TABLE rental.handover_ack ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.handover_ack FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.handover_ack
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.handover_ack TO app_user;
