-- phase: expand
-- requirements: GP-078, SA-005
-- Adds the action_event kind scan_removed (_vocabulary section 5, owner rental-golden-path): the removal record of GP-078, shown as "Removed from this handover".
-- The 20 base kinds stay; only the CHECK is widened, so no row changes.

ALTER TABLE actions.action_event DROP CONSTRAINT action_event_kind_check;

ALTER TABLE actions.action_event ADD CONSTRAINT action_event_kind_check CHECK (kind IN (
  'requested', 'proposed', 'auto_approved', 'approved', 'rejected', 'assigned', 'reassigned', 'started', 'blocked', 'unblocked',
  'amended', 'amendment_approved', 'amendment_rejected', 'effect_recorded', 'evidence_attached', 'verified', 'verification_failed',
  'vendor_reported', 'completed', 'cancelled', 'scan_removed'
));
