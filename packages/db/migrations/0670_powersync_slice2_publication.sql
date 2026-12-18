-- phase: expand
-- requirements: CMD-027, STD-DB-37, ADR-0004, CUR-025, CUR-029, CUR-030, GP-051, SA-050, SA-051, EVD-012, LNK-022, RF-043
-- FOUNDER REVIEW REQUIRED: security change to the sync surface (14 newly published tables, 5 with an explicit column list).
-- Publishes the slice-2 tables the new sync streams read (customers, rentals, actions, evidence metadata, the link list).
-- PowerSync cannot replicate a view, so the column filtering the task called for lives in two places instead: the publication column lists below
-- (a column that is not listed is left out of every change record) and the select list of each stream.
-- Left out of the column lists on purpose: links.secure_link (secret columns, resource key, scope, contact owner, issuer, command id),
-- evidence.evidence_item (storage key, declared sizes, both media checksums, upload deadline, command id), rental.rental (the price check column),
-- customers.contact_version and contact_event (command id).
-- Not published, ever: finance.* (RF-043), links.link_otp, links.link_grant, links.link_audit, customers.verification_code, platform.command_log, platform.outbox.
-- Known limit, for the founder: PowerSync runs the first copy of a table as SELECT * (a column grant makes it fail with 42501, seen in the leak test run), so the
-- replication service can read links.secure_link.token_hash and evidence.evidence_item.storage_key during that first copy. The column lists keep them out of every
-- later change record, and the stream select lists keep them off every device (leak-tested). To keep them out of the service as well, a follow-up must move them
-- to a side table the way 0402 did for invites. This migration does not change those tables.
-- The policy lets the replication role read every org; which org, role and user gets a row is decided only by the sync streams, from the signed JWT.

GRANT SELECT ON
  customers.customer,
  customers.contact_version,
  customers.contact_event,
  rental.rental,
  evidence.evidence_item,
  links.secure_link,
  customers.customer_address,
  customers.recipient,
  rental.rental_line,
  rental.reservation,
  actions.smart_action,
  actions.smart_action_line,
  actions.action_event,
  actions.action_note
TO powersync_repl;

CREATE POLICY powersync_repl_read ON customers.customer FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON customers.customer_address FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON customers.recipient FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON customers.contact_version FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON customers.contact_event FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON rental.rental FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON rental.rental_line FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON rental.reservation FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON actions.smart_action FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON actions.smart_action_line FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON actions.action_event FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON actions.action_note FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON evidence.evidence_item FOR SELECT TO powersync_repl USING (true);
CREATE POLICY powersync_repl_read ON links.secure_link FOR SELECT TO powersync_repl USING (true);

ALTER PUBLICATION powersync ADD TABLE
  customers.customer,
  customers.customer_address,
  customers.recipient,
  rental.rental_line,
  rental.reservation,
  actions.smart_action,
  actions.smart_action_line,
  actions.action_event,
  actions.action_note;

ALTER PUBLICATION powersync ADD TABLE rental.rental (id, org_id, status, start_on, end_on, customer_id, rate_basis, row_version, created_by, created_at, updated_at);
ALTER PUBLICATION powersync ADD TABLE customers.contact_version (id, org_id, seq, owner_kind, owner_id, name, email, phone, verification_method, proposed_by, proposed_at);
ALTER PUBLICATION powersync ADD TABLE customers.contact_event (id, org_id, seq, contact_version_id, kind, actor_id, occurred_at);
ALTER PUBLICATION powersync ADD TABLE evidence.evidence_item (id, org_id, kind, step, status, checklist_item, rental_id, rental_line_id, action_id, asset_id, content_type, size_bytes_stored, captured_at, captured_by, supersedes_id, supersede_reason, created_at, updated_at);
ALTER PUBLICATION powersync ADD TABLE links.secure_link (id, org_id, purpose, expires_at, revoked_at, revoke_reason, use_count, max_uses, created_at);
