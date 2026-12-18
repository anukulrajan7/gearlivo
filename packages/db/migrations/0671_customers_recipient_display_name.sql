-- phase: expand
-- requirements: CUR-029, CUR-013, STD-DB-37
-- The warehouse stream must show a recipient's name without reading customers.contact_version: PowerSync cannot filter that table to the current row,
-- so a warehouse device would also receive every superseded name. The name now lives on the recipient row (already published whole, no column list change).
-- display_name mirrors the name of the recipient's current verified contact version. recipient.create, recipient.update and contact.verify keep it in
-- step inside the same transaction; a pending (unverified) change never touches it. Until the first code is verified it holds the proposed name.
-- app_user already has UPDATE on customers.recipient and powersync_repl already has SELECT, so no grant changes.

ALTER TABLE customers.recipient ADD COLUMN display_name text CHECK (display_name IS NULL OR char_length(display_name) BETWEEN 1 AND 200);

COMMENT ON COLUMN customers.recipient.display_name IS 'Name of the current verified contact version (the proposed name until the first verification). Maintained by recipient.create, recipient.update and contact.verify in the same transaction (CUR-029).';

UPDATE customers.recipient r
   SET display_name = coalesce(
     (SELECT cv.name FROM customers.contact_version cv
       WHERE cv.org_id = r.org_id AND cv.owner_kind = 'recipient' AND cv.owner_id = r.id
         AND EXISTS (SELECT 1 FROM customers.contact_event e WHERE e.org_id = cv.org_id AND e.contact_version_id = cv.id AND e.kind = 'verified')
         AND NOT EXISTS (SELECT 1 FROM customers.contact_event e WHERE e.org_id = cv.org_id AND e.contact_version_id = cv.id AND e.kind IN ('superseded', 'erased'))
       ORDER BY cv.seq DESC LIMIT 1),
     (SELECT cv.name FROM customers.contact_version cv
       WHERE cv.org_id = r.org_id AND cv.owner_kind = 'recipient' AND cv.owner_id = r.id
       ORDER BY cv.seq DESC LIMIT 1));
