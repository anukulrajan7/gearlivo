import { column, Schema, Table } from '@powersync/common';
import { commandQueueTable } from '../core/probes.ts';

const text = column.text;
const int = column.integer;

// Table and column names follow packages/db/sync/sync-config.yaml. PowerSync adds the text `id` column itself.
const replica = {
  organization: new Table({ org_id: text, name: text, kind: text, lifecycle_state: text, currency: text, timezone: text }),
  member: new Table({
    org_id: text,
    user_id: text,
    email: text,
    display_name: text,
    preferred_locale: text,
    role: text,
    status: text,
    joined_at: text,
    removed_at: text,
  }),
  model: new Table({
    org_id: text,
    category: text,
    make: text,
    name: text,
    name_key: text,
    specs: text,
    extra_specs: text,
    required_accessories: text,
    archived_at: text,
    row_version: int,
    created_at: text,
    updated_at: text,
  }),
  asset_unit: new Table({
    org_id: text,
    model_id: text,
    business_id: text,
    public_code: text,
    serial: text,
    serial_key: text,
    asset_tag: text,
    asset_tag_key: text,
    state: text,
    state_before_lost: text,
    lost_note: text,
    retire_reason: text,
    condition_grade: text,
    grade_verified_at: text,
    grade_source: text,
    purchase_date: text,
    warranty_end: text,
    specs: text,
    extra_specs: text,
    row_version: int,
    created_at: text,
    updated_at: text,
  }, { indexes: { model: ['model_id'], business: ['business_id'], state: ['state'], code: ['public_code'], serial: ['serial_key'], tag: ['asset_tag_key'] } }),
  asset_event: new Table({
    org_id: text,
    seq: int,
    subject_type: text,
    subject_id: text,
    kind: text,
    actor_id: text,
    command_id: text,
    occurred_at: text,
    before: text,
    after: text,
  }, { indexes: { subject: ['subject_id', 'seq'] } }),
  movement: new Table({
    org_id: text,
    seq: int,
    asset_id: text,
    from_custody_type: text,
    from_custody_ref: text,
    to_custody_type: text,
    to_custody_ref: text,
    method: text,
    actor_id: text,
    command_id: text,
    occurred_at: text,
    client_created_at: text,
  }, { indexes: { asset: ['asset_id', 'seq'] } }),
  asset_financial: new Table({ org_id: text, asset_id: text, purchase_cost_paise: int, updated_at: text }),
  // T4b streams. Read the org from org_basics only (every role gets it); me.role is display-only, the server's can() decides.
  org_basics: new Table({ org_id: text, name: text, timezone: text, lifecycle_state: text }),
  me: new Table({ org_id: text, user_id: text, display_name: text, preferred_locale: text, role: text }),
  // Owner only. Expired-but-pending invites still sync: filter on expires_at for display and resend.
  invite: new Table({ org_id: text, email: text, role: text, invited_by: text, expires_at: text, resend_count: int, created_at: text }),
  // Owner only (WSP-S09, WSP-S10): working hours as JSON text, and every saved approval policy version with its points as JSON text.
  org_settings: new Table({ org_id: text, working_hours: text }),
  approval_policy: new Table({ org_id: text, version: int, points: text, created_by: text, created_at: text }),
};

// CMD-002: the only local write target. Local-only, so PowerSync never uploads it; our own uploader does. `id` holds command_id.
const commandQueue = new Table(
  {
    seq: int,
    command_id: text,
    org_id: text,
    actor_id: text,
    device_id: text,
    type: text,
    schema_version: int,
    payload: text,
    payload_hash: text,
    client_created_at: text,
    created_offset_ms: int,
    status: text,
    committed: int,
    result: text,
    problem: text,
    attempts: int,
  },
  { localOnly: true },
);

export const webSchema = new Schema({ ...replica, [commandQueueTable]: commandQueue });
