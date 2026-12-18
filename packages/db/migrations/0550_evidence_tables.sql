-- phase: expand
-- requirements: EVD-005, EVD-009, EVD-010, EVD-011, EVD-012, EVD-013, EVD-015, EVD-016, EVD-017, ADR-0009, STD-DB-20
-- Evidence metadata only. The file lives in object storage (ADR-0009) under org/<org_id>/evidence/<evidence_id>/; this table holds the key, the declared
-- size and SHA-256, the status and what the item is linked to. The key shape is a CHECK, so a row can never point into another organization's prefix (EVD-013).
-- Statuses are the server-side values of _vocabulary.md (captured is local to a device and never reaches the server). Photos only in v1 (EVD-003, EVD-005).
-- EVD-012: a stored record is immutable. A trigger rejects any change to a stored row except moving it to 'superseded' by the record that corrects it.
-- A correction is a new item whose supersedes_id points at the old one, with a reason. No DELETE grant. Before 'stored', the worker updates status,
-- sha256_computed and size_bytes_stored as the upload is checked (EVD-009, EVD-010, EVD-015); app_user may UPDATE only those columns.
-- Only status 'stored' counts towards a step's mandated evidence (EVD-016); the command layer reads it, nothing here counts.
-- The linked record is one of rental_id, rental_line_id or action_id (at least one). The pair of a rental line and its rental is checked by foreign key.

CREATE TABLE evidence.evidence_item (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('photo', 'video', 'document', 'signature')),
  step text NOT NULL CHECK (step IN ('dispatch', 'handover', 'return', 'inspection', 'repair', 'vendor_pickup', 'vendor_completion', 'issue_report', 'catalog')),
  status text NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'stored', 'integrity_failed', 'invalid_media', 'upload_expired', 'superseded')),
  checklist_item text,
  rental_id uuid,
  rental_line_id uuid,
  action_id uuid,
  asset_id uuid,
  storage_key text NOT NULL,
  content_type text NOT NULL CHECK (content_type <> ''),
  size_bytes_declared bigint NOT NULL CHECK (size_bytes_declared > 0),
  sha256_declared bytea NOT NULL CHECK (octet_length(sha256_declared) = 32),
  size_bytes_stored bigint CHECK (size_bytes_stored > 0),
  sha256_computed bytea CHECK (octet_length(sha256_computed) = 32),
  captured_at timestamptz NOT NULL,
  captured_by uuid NOT NULL,
  upload_expires_at timestamptz NOT NULL,
  supersedes_id uuid,
  supersede_reason text CHECK (supersede_reason <> ''),
  command_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, storage_key),
  UNIQUE (org_id, command_id),
  FOREIGN KEY (org_id, rental_id) REFERENCES rental.rental (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id),
  FOREIGN KEY (org_id, supersedes_id) REFERENCES evidence.evidence_item (org_id, id),
  CHECK (starts_with(storage_key, 'org/' || org_id::text || '/evidence/' || id::text || '/')),
  CHECK (rental_id IS NOT NULL OR rental_line_id IS NOT NULL OR action_id IS NOT NULL OR asset_id IS NOT NULL),
  CHECK ((supersedes_id IS NULL) = (supersede_reason IS NULL)),
  CHECK (status <> 'stored' OR (sha256_computed IS NOT NULL AND size_bytes_stored IS NOT NULL AND sha256_computed = sha256_declared))
);

CREATE INDEX evidence_item_action_idx ON evidence.evidence_item (org_id, action_id) WHERE action_id IS NOT NULL;
CREATE INDEX evidence_item_rental_idx ON evidence.evidence_item (org_id, rental_id) WHERE rental_id IS NOT NULL;
CREATE INDEX evidence_item_pending_idx ON evidence.evidence_item (upload_expires_at) WHERE status = 'uploading';

ALTER TABLE evidence.evidence_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence.evidence_item FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON evidence.evidence_item
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON evidence.evidence_item TO app_user;

GRANT UPDATE (status, size_bytes_stored, sha256_computed, updated_at) ON evidence.evidence_item TO app_user;

CREATE FUNCTION evidence.immutable_once_stored() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF OLD.status = 'stored' AND NOT (
       NEW.status = 'superseded'
       AND (NEW.org_id, NEW.id, NEW.kind, NEW.step, NEW.storage_key, NEW.sha256_declared, NEW.sha256_computed, NEW.size_bytes_stored, NEW.captured_by, NEW.command_id)
           IS NOT DISTINCT FROM (OLD.org_id, OLD.id, OLD.kind, OLD.step, OLD.storage_key, OLD.sha256_declared, OLD.sha256_computed, OLD.size_bytes_stored, OLD.captured_by, OLD.command_id)
     )
  THEN
    RAISE EXCEPTION 'a stored evidence record is immutable; correct it with a new record that supersedes it (EVD-012)' USING ERRCODE = '42501';
  END IF;
  IF OLD.status IN ('superseded', 'integrity_failed', 'invalid_media', 'upload_expired') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'evidence status % is final (EVD-010, EVD-011, EVD-012)', OLD.status USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER evidence_immutable_once_stored BEFORE UPDATE ON evidence.evidence_item
  FOR EACH ROW EXECUTE FUNCTION evidence.immutable_once_stored();
