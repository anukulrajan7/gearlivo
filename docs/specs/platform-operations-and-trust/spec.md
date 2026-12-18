# Platform operations and trust — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-29
- **Amended (integration):** 2026-12-01, rate-limit rows RB-25 (per operator) and RB-26 (per support session) per ADR-0019 and STD-API-52/53, tested by OPT-034; OPS-OQ-07 cites ADR-0021; queue #87, #91, #105: owns BIZ-22 (COVERAGE §3); `platform_incident` and `platform_maintenance` are the only platform-status notice types, registered in notifications Appendix A.2, with ADM's v1.x console screen as a second entry point (OPS-027); bounce and complaint counters come from NTF-055 (OPS-037). Changed text is marked "(amended 2026-12-01, integration)". Status stays Draft.
- **PRD IDs owned:** `BIZ-22` (status page and maintenance notices), from [prd-addendum-proposal](../../strategy/prd-addendum-proposal.md), adopted 2026-10-30 (D-13, H-31) and assigned to this spec in [COVERAGE.md](../COVERAGE.md) §3 (amended 2026-12-01, integration). It also answers PRD §9.3 #8 (cost estimate), §9.4 "Service uptime" and "Data recovery".
- **PRD IDs contributed:** §9.2 operational readiness, §9.4 privacy/security (encrypt, least privilege), COM-04 (delivery failures visible), FND-06 (audit)
- **§5.2 scenarios tested:** none directly. OPT-008 and OPT-015 reuse #2 (duplicate offline handover) after a sync reset.
- **Research:** [`docs/research/platform-operations-and-trust.md`](../../research/platform-operations-and-trust.md), non-overlap verdict CLEAR
- **ADRs:** [0011 hosting and operations](../../architecture/adr/0011-hosting-and-operations.md) with Amendment 1 (H-27) · [0004 PowerSync](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0009 R2](../../architecture/adr/0009-object-storage-r2.md) · [0008 realtime and Valkey](../../architecture/adr/0008-realtime-and-valkey.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0002 PostgreSQL](../../architecture/adr/0002-database-postgresql-self-hosted.md). No new ADR; OPS-038 (a second OTP mail provider) needs an ADR-0010 amendment before it is built.
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [notifications](../notifications/spec.md), [secure-links](../secure-links/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [app-shell](../app-shell/spec.md), [mobile-release-and-versioning](../mobile-release-and-versioning/spec.md). Wave 7 specs being written alongside, referenced by name only: `privacy-terms-and-data-lifecycle`, `platform-admin-and-support`, `plans-and-subscription`, `marketing-site-and-free-tools`, `product-telemetry`.
- **Platforms:** Web admin (service-status link) · Mobile (service-status link) · Public site (security page) · Infrastructure (no screen)
- **Prefixes:** requirements `OPS-` · tests `OPT-` · screens `OPS-S` · open questions `OPS-OQ-` · copy namespace `ops.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; proposals are in [§5.z](#5z-cross-spec-asks). This spec is **outbound only**: incident notices are fixed, typed notices, and nothing here can receive a reply ([guardrails §2](../../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)).

Tags: **v1** = needed for the first sellable launch (G1 in [launch-scope](../../strategy/launch-scope.md)). **v1.x** = after launch, when the trigger in the row is met. Ops tests may be **verified by drill**: a scripted exercise whose evidence (a dated log entry, a timing, a command output) is named in the test.

## 1. Job to be done

A solo founder with a day job runs one Mumbai VPS (H-27) that holds every operator's rentals, custody history and money. He needs to answer five questions without guessing:

1. If the server dies tonight, can I get the data back, how much will I lose, and how long will it take? (Backups, restore, drills.)
2. When something breaks while I am at work, what pages me, and what can wait until evening? (Alerts, runbooks.)
3. When do I have to move to two servers? (The split trigger.)
4. What do I tell the operators, and where? (Status page, incident notices.)
5. How do I show a new customer, in plain words, that this is safe to trust? (Security page, rate limits, email, data location.)

"Done" means: a restore drill has passed before launch and every month after; four runbooks exist and were run once; alerts reach a phone; a status page and a security page are public; and every number on those pages comes from this spec and has a test.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Backups to R2, WAL, RPO/RTO, restore drills, single-tenant recovery, evidence-bucket protection | Account closure, export and deletion on cancel, retention schedule, breach-notice runbook → `privacy-terms-and-data-lifecycle` |
| Runbooks: restore, disk-full (slot lag), deploy rollback, secret rotation (plus the split runbook as v1.x) | Subscription plans, trial and read-only states → `plans-and-subscription` |
| Monitoring, alerts, severity routing, SLO, logging and error-report hygiene | A founder console, tenant lookup, consented support access, abuse suspension UI → `platform-admin-and-support` |
| The single-VPS split trigger from ADR-0011 Amendment 1 | Product funnel events → `product-telemetry` |
| Hosted status page, incident process, incident and maintenance notices to org owners (outbound only) | Landing page, pricing and free-tool UI → `marketing-site-and-free-tools` (this spec only sets their abuse limits) |
| Public security/trust page, `security.txt`, claim register | Pen-test execution and SSO (v1.x note only) |
| One rate-limit and abuse catalogue (signup, OTP, link pages, free tools, commands, uploads, notices) | Mobile store release, signing, crash reporting → [mobile-release-and-versioning](../mobile-release-and-versioning/spec.md) |
| Email deliverability for system notices: SPF, DKIM, DMARC on the product sending domain | Outreach sending domains and their warm-up → [outreach-playbook](../../strategy/outreach-playbook.md) |
| Data residency statement and register | SMS/WhatsApp (DLT) → `reminders-and-channels` |
| Requirement for `docs/architecture/COST-MODEL.md` (a planned file; **not created here**) | Ticket, inbox, chat or comment features. Never built |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes: an incident or maintenance notice is about the platform, not a rental. It is a fixed notice type addressed to an org's owners, the same shape as BIZ-23 lifecycle notices. It has no body field, no author text and no thread. Everything else here is infrastructure, not a product object. |
| Can people send free-form messages to each other here? | No. Notices have typed fields only (title from a fixed list, area, times, status link). The status page is read-only and hosted elsewhere. The security contact is a mailbox outside the product, not an in-product inbox. There is no inbound email path (NTF-021). |
| Would this look at home in a generic project or helpdesk tool? | A status page and an incident email are normal for any SaaS and carry no ticket, task or chat shape. The risk is "report a problem" and "incident thread" features, which are cut below. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| "Let owners reply to or comment on an incident" | No reply path. The notice links to the status page and to the support contact outside the product. |
| "A support/incident queue in the admin" | Not built. Alerts go to the founder's phone, not to a product screen. |
| "Report a vulnerability form in the app" | A `security.txt` contact and a mailbox only (OPS-030). |
| "Free-text maintenance message" | Typed reason list and times only (OPS-027). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| Platform operator (the founder; **not** an org role) | No `can()` keys. Acts through runbooks, CI and operator scripts (§5). Platform access to tenant data is defined in `platform-admin-and-support` | Read tenant business data without the owner's grant; edit append-only money or custody rows |
| Org member holding `org.settings.manage` (owner by default) | `org.settings.manage` decides who receives incident and maintenance notices (OPS-027). No new key | Reply to a notice; change notice wording |
| operations, warehouse, technician | None for this spec. They see the Service status link | Receive platform notices unless they hold `org.settings.manage` |
| Public visitor | Read the security page and the status page | Anything else |

Recipients are chosen by the permission key, never by role name. Server-side checks are in §4; a hidden link is not a permission check.

## 4. Requirements (EARS)

### 4.1 Backups and restore

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-001 | The system shall keep the pgBackRest repository in its own R2 bucket, with credentials different from the evidence bucket (ADR-0009), encrypted with a repository cipher. The cipher passphrase shall be held in two places outside the VPS and outside CI, and a restore shall be possible using only those off-server secrets. | ubiquitous | v1 | §9.4 |
| OPS-002 | The system shall archive WAL continuously with `archive_mode` on, PostgreSQL `archive_timeout` of at most 60 seconds, and asynchronous archive push, so that the newest committed change is in R2 within about 1 minute (RPO ≈ 1 min, ADR-0011). | ubiquitous | v1 | §9.4 |
| OPS-003 | The system shall take a full backup every night at a fixed low-traffic time (proposed 02:00 IST), keep automatic expiry on, and keep the retention set in OPS-OQ-01 (default 14 full backups with their WAL, which is the point-in-time window). | ubiquitous | v1 | §9.4 |
| OPS-004 | If a nightly backup fails, then the system shall raise a P2 alert. If two nightly runs fail or no backup has succeeded in 26 hours, or the newest archived WAL is older than 5 minutes, then it shall raise a P1 alert. A heartbeat shall be sent after each successful backup, and a missing heartbeat shall alert. `pgbackrest check` shall run after every configuration change, and `pgbackrest verify` weekly. | unwanted | v1 | §9.4 |
| OPS-005 | When the drill date arrives, the founder shall run the restore drill from the script: restore the latest backup, and also a point-in-time restore to a chosen timestamp, from R2 only, to a scratch host in India that is never the production host. The first drill shall pass **before launch**, and then monthly. The drill shall record the time from start to "API answers a smoke request" as the measured RTO, and the gap between the target timestamp and the last restored transaction as the measured RPO. | event | v1 | §9.4 |
| OPS-006 | The drill shall check: (a) row counts per tenant table against a snapshot taken at the target time, within the RPO window; (b) `scripts/check-rls-catalog.ts` passes (forced RLS and a policy on every tenant table, no `BYPASSRLS`); (c) no `INVALID` index; (d) the reservation exclusion constraint exists and rejects an overlapping insert; (e) each org's ledger total equals its balance projection; (f) the two-org tenancy test passes against the restored database; (g) the API starts against it and one sign-in and one command succeed. | ubiquitous | v1 | §5.1, §9.2 |
| OPS-007 | If a drill takes longer than 2 hours or fails any check, then the result shall count as failed: before launch it blocks gate G1, and after launch it is a P1 item. The fix shall be made and the drill re-run within 7 days. Every drill, passed or failed, shall be one append-only row in the drill log (`docs/ops/restore-drill-log.md`, a planned file) with date, backup set, target time, measured RTO and RPO, checks (a)–(g), problems found, and who ran it. | unwanted | v1 | §9.4 |
| OPS-008 | When a database is restored, the system shall treat PowerSync replication slots as lost (they are not part of a backup): drop old slots, start the PowerSync service so that it creates a new slot, and confirm that devices re-sync with their queued commands intact. The PowerSync bucket-storage database is rebuilt, not restored. This time shall be inside the measured RTO. | event | v1 | §9.4, ADR-0004 |
| OPS-009 | When a restore loses acknowledged writes (the target time is earlier than the incident), then the system shall send a `platform_incident` notice to affected orgs (OPS-027) that names the time window in which changes may be missing, and the operator shall record the window in the incident log. | event | v1 | §5.1 #3 |
| OPS-010 | When an owner asks in writing to recover data lost in their org only, the founder shall follow the single-tenant procedure: restore a **side copy** to the requested time (never in place); read that org's rows with a read-only role under that org's `app.org_id`; compare with production; and apply the difference only as **new corrective commands or reversal rows** through the normal pipeline. Rows of other orgs shall never be copied. Every step shall be written to the org's audit log. The side copy shall be destroyed within 24 hours. | event | v1 | §5.1 #3, #9, STD-DB-20, STD-DB-21 |
| OPS-011 | Where the single-tenant procedure has been needed more than once or an org has more than 1,000 rows to compare, the system shall provide a scripted, reviewed tenant-extract tool (`scripts/ops/tenant-extract`) that outputs one org's rows from a side copy, as a dry-run diff first. | optional | v1.x | §9.4 |
| OPS-012 | The system shall protect the evidence bucket with an R2 bucket-lock rule on the evidence prefix (proposed minimum age 30 days, OPS-OQ-05), so a delete or overwrite inside that age fails. The backup bucket shall not be locked (expiry must work) and shall use separate credentials. | ubiquitous | v1 | §9.4, ADR-0009 |

### 4.2 Runbooks

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-013 | The system shall have four runbooks in `docs/runbooks/` (planned files): `restore`, `disk-full-slot-lag`, `deploy-rollback`, `secret-rotation`. Each shall have these headings in order: Trigger · Impact · First 5 minutes · Steps · Verify · Roll back · Tell owners · Evidence. Each shall be run end to end once **before launch** (restore = the OPS-005 drill; slot lag = induced on staging; rollback = a bad image rolled back on staging; rotation = one real secret rotated) and again after the runbook changes. | ubiquitous | v1 | §9.4 |
| OPS-014 | While PowerSync is behind or its slot is inactive, the system shall bound the damage: `max_slot_wal_keep_size` shall be set to at most 25% of the Postgres data volume, Postgres data and WAL shall sit on their own volume (OPS-OQ-04), and a slot lag above 1 GB shall alert P2 and above 50% of the cap P1. The disk-full runbook shall follow the PowerSync steps: read lag from `pg_replication_slots`; restart PowerSync if it is only stopped; if `wal_status` is `lost`, raise the cap, drop that slot, restart PowerSync so it creates a new slot and re-replicates; drop inactive slots; never delete files from `pg_wal` by hand. | state | v1 | ADR-0004, ADR-0011 |
| OPS-015 | If the PowerSync slot is lost or the sync service is down, then the Postgres data and the API shall stay available, devices shall keep working on local data and queued commands (showing the stale label of CMD-035), and after recovery devices shall re-sync without losing or duplicating a queued command. | unwanted | v1 | §9.4, CMD-018 |
| OPS-016 | The system shall tag every deployed image with its commit SHA and keep the last 3 on the host. A rollback shall re-deploy a previous tag through the same pipeline and finish within 10 minutes of the decision. Databases are not rolled back (STD-DB-30); CI shall run the previous release's smoke tests against the schema left by the new release's migrations, and a `contract` migration shall not ship in the same release as the code change that stops using the old shape (STD-DB-33). | ubiquitous | v1 | STD-DB-30, STD-DB-33 |
| OPS-017 | The system shall keep a secrets inventory (`docs/runbooks/secrets-inventory.md`, a planned file; initial list in Appendix C) with name, where used, where stored, owner, rotation interval and blast radius, and never a value. Credentials shall be rotated every 90 days and at once on a suspected leak, a lost device or a person leaving. Signing keys with overlap (PowerSync JWT key id, the outbox encryption key id) shall rotate without downtime. The pgBackRest cipher passphrase cannot change in place, so rotation means a new repository and a full backup before the old one is retired. | ubiquitous | v1 | §9.4, STD-SEC-06 |

### 4.3 Monitoring, alerts and on-call

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-018 | The system shall raise the alerts in Appendix A. They include the six from ADR-0011 (5xx rate, p95 latency, disk, replication-slot lag above 1 GB, failed backup, dead-letter jobs) and these additions: WAL archive stall, backup heartbeat, external uptime, certificate expiry, Valkey down, PowerSync down, email backlog (NTF-018), OTP failure rate, mail complaint and bounce rates (OPS-037), and sustained CPU or RAM. | ubiquitous | v1 | §9.4 |
| OPS-019 | The system shall check from outside the VPS every 1–2 minutes: `GET /healthz` (process alive) and `GET /readyz` (database, Valkey and PowerSync reachable). `/readyz` shall return only a status, never version, host names or error text. | ubiquitous | v1 | §9.4 |
| OPS-020 | The system shall route alerts by severity. **P1** reaches the founder's phone by push or call (data at risk, site down, sign-in blocked). **P2** notifies and is answered the same day. **P3** goes to a weekly digest. Only P1 may interrupt work or sleep. A P1 test alert shall reach the phone within 2 minutes. The target is to acknowledge a P1 within 30 minutes while awake. The product shall not promise 24×7 cover. | ubiquitous | v1 | §9.4 |
| OPS-021 | The system shall write pino JSON logs with `request_id`, `org_id` and `command_id`, rotated and size-capped so logs cannot fill the disk (14 days on the host). Logs, traces and error reports shall never contain tokens, link URLs, one-time codes or passwords (NTF-020, STD-SEC-07). Sentry shall run with `sendDefaultPii` off in every SDK, and request bodies and command payloads shall be scrubbed. | ubiquitous | v1 | STD-SEC-07 |
| OPS-022 | The system shall measure availability from the external checks of OPS-019, excluding announced maintenance, against an internal objective of 99.5% per month (about 3 h 36 min of downtime) pending OPS-OQ-02. The public pages shall call it a target. The month's figure shall be one row in the ops log. | ubiquitous | v1 | §9.4 |

### 4.4 The split trigger

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-023 | The system shall record a weekly ops snapshot (paying orgs; hourly CPU and RAM; API p95; PowerSync lag maximum; database size; disk use; backup size; last drill RTO). An evaluator script shall test the four Amendment 1 conditions: about 30 paying orgs; CPU or RAM sustained above 70% (definition in OPS-OQ-10); API p95 above target for a week (OPS-OQ-09); a customer who needs a higher uptime objective (entered by hand). When any condition holds, a "split decision" shall be opened within 7 days. At 80% of a threshold (24 orgs, CPU or RAM 56%) the split runbook shall be prepared. | event | v1 | ADR-0011 Am. 1 |
| OPS-024 | The system shall provide a `split-to-two-hosts` runbook that builds the database host, restores from pgBackRest, streams WAL until cutover, moves PowerSync, switches the API connection, and keeps the old data untouched for 7 days for rollback. The planned downtime shall be at most 2 hours, announced at least 7 days ahead (OPS-028), and the steps shall be rehearsed on a restore drill. | optional | v1.x | ADR-0011 Am. 1 |

### 4.5 Status page and incident notices

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-025 | The system shall have a public status page on a hosted free tier, outside the VPS and on a different domain from the app. Its components shall be Web admin, Mobile sync, Link pages, Email notices and Sign-in. It shall show current state, incidents, maintenance and recent history. It shall hold no customer data, accept no comments and give subscribers no reply path. The web admin and mobile app shall link to it (OPS-S02). | ubiquitous | v1 | BIZ-22 |
| OPS-026 | When a user-visible problem lasts more than 15 minutes, or data is at risk, the founder shall declare an incident, post it on the status page within 30 minutes, update it at least every 60 minutes while open, and post a resolution. For a P1, a short summary (what happened, who was affected, what changed) shall be posted within 5 working days, with no customer data. Because the product cannot send email while the API is down, the status page is the primary channel. | event | v1 | §9.4 |
| OPS-027 | When an incident is declared, updated or resolved, or maintenance is scheduled, started or completed, the system shall send the fixed notice `platform_incident` or `platform_maintenance` through notifications to every active member who holds `org.settings.manage` and has a verified email, in each affected org. Fields are typed only: an area from a fixed list, a cause from a fixed list, start and end times, a status-page link. There is no free text and no reply path. A P1 and any maintenance shall be sent; a P2 shall be sent only when it lasts more than 60 minutes. These are platform notices (notifications Appendix A.2): from "Gearlivo", no opt-out, no quiet hours. They are queued by `scripts/ops/notice-broadcast` in v1 and also by ADM's console screen (ADM-043, v1.x); there is no other maintenance notice type (ADM's `maintenance_planned` is withdrawn) (amended 2026-12-01, integration). | event | v1 | COM-01, BIZ-22 |
| OPS-028 | Planned maintenance shall be announced at least 48 hours ahead (7 days for a host split), at a low-traffic time, with an expected end time. While the API answers `503 MAINTENANCE_MODE` with `Retry-After`, the mobile app shall keep accepting offline-capable commands into the queue and upload them afterwards, and online-only actions shall be disabled with a reason. | state | v1 | §9.4, CMD-018 |

### 4.6 Security and trust page

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-029 | The system shall publish a security page (OPS-S01) on the public site, static, English at v1, with these sections: where data lives (OPS-039); how tenants are separated; encryption in transit and at rest; backups with RPO and RTO stated as targets, and the date of the last drill; who can see your data (nobody at Gearlivo without the owner's grant); sub-processors with their location; incident process and status link; how to report a vulnerability. It shall state only facts in the **claim register** (`docs/trust/claims.md`, a planned file), where each claim names its requirement, test and evidence date. It shall not claim any certification, and shall carry a "last reviewed" date. A CI check shall fail when the page has a claim with no register row, or a register row older than 90 days. | ubiquitous | v1 | §9.4, BIZ-01 |
| OPS-030 | The system shall serve `/.well-known/security.txt` (RFC 9116) with at least one `Contact` and one `Expires` field, and renew it before it expires. The contact shall be a mailbox outside the product that the founder reads, and the report shall be acknowledged within 3 working days. There is no bug bounty at v1. | ubiquitous | v1 | §9.4 |
| OPS-031 | Where the product has about 30 paying orgs or a customer asks for evidence, the system shall have an independent penetration test or a documented assessment against the OWASP ASVS items cited in STD-SEC-14, and the page shall be updated only after it is done. SSO is a placeholder (WSP-OQ-01). | optional | v1.x | §9.4 |

### 4.7 Rate limits and abuse

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-032 | The system shall define every rate limit in one catalogue (Appendix B) held as constants in `packages/domain`. Other specs cite the row ID, not the number. Each row has a key, a limit, a window, the response, the behaviour when Valkey is down, and the owning spec. | ubiquitous | v1 | §9.4, STD-SEC-05 |
| OPS-033 | The system shall keep limit counters in Valkey so that all API instances share them (ADR-0008). Over a limit it shall answer `429 RATE_LIMITED` with `Retry-After` and the same body whether or not the target exists. Sign-in and link endpoints shall fail **closed** when Valkey is down. The authenticated command pipeline shall fail **open** to a per-instance limit so field work is not blocked (OPS-OQ-11). | unwanted | v1 | ADR-0008, CMD-025 |
| OPS-034 | The system shall enforce the signup, sign-in code, link-page, public report and free-tool rows of Appendix B (RB-01 … RB-16), including a hidden honeypot field on every public form and a cap on organization creation per user and per IP, and the operator and support-session rows RB-25 and RB-26 (amended 2026-12-01, integration). | ubiquitous | v1 | WSP-003, LNK-036, SVC-013 |
| OPS-035 | The system shall enforce per-org volume caps (commands, uploads, exports, invites, notices per day; rows RB-17 … RB-24). When an org reaches a cap, the owner shall see the reason. When an org's daily notices or commands exceed ten times its trailing 14-day median, a P2 abuse alert shall be raised. Suspending an org is done in `platform-admin-and-support`. | unwanted | v1 | §9.4 |

### 4.8 Email deliverability for system notices

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-036 | The system shall send system mail only from two subdomains of the product domain: one for sign-in codes and invites, one for tenant notices (placeholders `login-mail` and `notice-mail`; real names follow the domain check). Each shall have SPF listing only the mail provider, a 2048-bit DKIM key, a custom Return-Path subdomain, and a DMARC record at the product domain. DMARC shall start at `p=none` with an `rua` address someone reads, move to `quarantine` after 4 clean weeks, and to `reject` after 4 more weeks with aligned mail at 99% or more. The outreach sending domains in the outreach playbook shall never appear in these records or in a From address, and these subdomains shall never be used by the outreach tool. | ubiquitous | v1 | COM-04, NTF-016 |
| OPS-037 | The system shall watch sender health: Google Postmaster Tools on the product domain; bounce and complaint events (NTF-025, NTF-026) counted daily per org and per sending subdomain by notifications (NTF-055) (amended 2026-12-01, integration); a P2 alert when the complaint rate is above 0.1% or hard bounces are above 2% over 7 days (proposed), and a hard stop and review before the spam rate nears the 0.30% limit that Gmail publishes. A single org above the threshold shall have its notices held for review. | state | v1 | COM-04 |
| OPS-038 | Where an email outage or reputation block stops sign-in codes for more than 10 minutes, the system shall send codes through a second provider selected by configuration. This needs an ADR-0010 amendment first. Until then, existing sessions and offline field work continue (OPS-015) and the status page carries the notice. | optional | v1.x | WSP-001 |

### 4.9 Data residency

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-039 | The system shall keep the production database, the PowerSync storage and the API compute only on the Mumbai VPS, and shall restore drills and CI databases only in India or on synthetic data. A residency register (`docs/trust/data-locations.md`, a planned file) shall list every system that holds customer data with its location and what it holds: Postgres (Mumbai); R2 evidence and backups (location hint Asia-Pacific; hints are best effort, not an India guarantee); Resend (account data in the US; the send region is a routing choice); Sentry (US or EU, personal data off); the status provider (subscriber emails only). Public text shall say "primary database and application servers in Mumbai" and name the exceptions. A CI check shall fail any page that says all data stays in India. | ubiquitous | v1 | §9.2, §9.4 |

### 4.10 Cost model

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| OPS-040 | The product shall have `docs/architecture/COST-MODEL.md` (a planned file, listed in §8; **not created by this spec**) before prices are fixed. It shall give monthly cost at three usage levels (PRD §9.3 #8) with fixed lines (VPS, domains, Sentry, status page, Play fee) apart from per-tenant lines (R2 storage and backups, email, AI), and it shall be updated at each split evaluation (OPS-023) and when a spike reports a number. | ubiquitous | v1 | §9.3 #8 |

## 5. Commands

This spec adds **no** `can()`-guarded product command. Operator actions are runbooks, CI jobs and scripts run by the platform operator. Product behaviour it adds is a response code, two notice types and the rate-limit catalogue.

| Operator action | Where it runs | Effect | Requirements |
|---|---|---|---|
| `scripts/ops/restore-drill` | scratch host | Runs OPS-005/006, writes the drill-log row | OPS-005..008 |
| `scripts/ops/tenant-extract` (v1.x) | side copy | Read-only diff of one org | OPS-010, OPS-011 |
| `scripts/ops/split-trigger` | CI, weekly | Evaluates OPS-023 from the snapshot | OPS-023 |
| `scripts/ops/notice-broadcast` | operator laptop, signed in with the operator identity | Queues `platform_incident` / `platform_maintenance` through the outbox for chosen areas | OPS-027, OPS-028 |
| `scripts/ops/rate-limit-report` | CI | Fails if a catalogue row has no limiter | OPS-032 |

Health endpoints (not commands): `GET /healthz`, `GET /readyz` (OPS-019).

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.2 errors | `503 MAINTENANCE_MODE` (`ops.error.maintenance`): "Gearlivo is being updated. Changes you make are kept on this device and sent afterwards." SDK treats it as transient (CMD-018) and honours `Retry-After`. `429 RATE_LIMITED` and `426 UNSUPPORTED_VERSION` already exist and are reused. |
| CMD §5.1 | None. |
| Permission keys | None. Recipients use `org.settings.manage`. |
| Notice types (notifications Appendix A) | `platform_incident` and `platform_maintenance` (org-bound, recipient rule in OPS-027), with typed fields in §6.5. |
| Rate-limit catalogue | Appendix B is the registry. |

### 5.y Design-system requests

None. The public security page uses the marketing-site components. The two menu items use the existing menu and list-row primitives.

### 5.z Cross-spec asks

- **notifications:** (1) add the two notice types and their typed fields; (2) change NTF-016 from "one verified sending subdomain" to two (OPS-036), so sign-in mail has its own reputation; (3) note that platform notices need no quiet hours and go to holders of `org.settings.manage`; (4) take the bounce and complaint counters from OPS-037. Done: notifications NTF-051..056 and Appendix A.2 (amended 2026-12-01, integration).
- **_vocabulary.md:** add enums `platform_notice.area` (`web_admin`, `mobile_sync`, `link_pages`, `email_notices`, `sign_in`) and `platform_notice.cause` (`provider_outage`, `database_maintenance`, `software_update`, `capacity`, `security_fix`, `under_investigation`) and `platform_notice.impact` (`none_expected`, `delayed_sync`, `short_downtime`, `changes_may_be_missing`).
- **commands-and-sync:** point CMD-025 to Appendix B for numbers; register `503 MAINTENANCE_MODE`; decide OPS-OQ-08 (can a device resubmit commands lost by a restore).
- **app-shell:** add the "Service status" row to the Help menu (web) and More (mobile).
- **workspace-and-team:** sign-in and `org.create` limits come from Appendix B; recipients of platform notices are holders of `org.settings.manage`.
- **platform-admin-and-support:** owns the suspend-for-abuse action (OPS-035) and the console version of `notice-broadcast` (ADM-043, v1.x), which queues this spec's `platform_maintenance`. BIZ-22 stays here; ADM contributes (amended 2026-12-01, integration). Support access must not bypass OPS-010.
- **privacy-terms-and-data-lifecycle:** owns the breach-notice runbook and the retention schedule. OPS-010's 24-hour side-copy deletion and the 14-day log retention must match it.
- **marketing-site-and-free-tools:** host the security page and `security.txt`; the status page (OPS-025) must be reachable when the VPS is down; the site is on the VPS at launch, an accepted gap (OPS-OQ-07, ADR-0021); the free-tool limits are RB-13 … RB-15.
- **mobile-release-and-versioning:** `503 MAINTENANCE_MODE` handling in the update check (a 503 is never read as "unsupported version").
- **ADR-0010 amendment (later):** a second OTP provider (OPS-038).
- **COVERAGE.md / README.md / OPEN-QUESTIONS.md:** add this spec's row and the OPS-OQ entries.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and the [app-shell](../app-shell/spec.md) navigation. There are two small screens. The rest of this spec is infrastructure. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| OPS-S01 | Security and trust page | W (public site) | `/security`, also `/.well-known/security.txt` | public | Read; "Report a vulnerability" opens the mail contact | Site footer, pricing page, signup page, notices | OPS-029, OPS-030, OPS-039 |
| OPS-S02 | Service status link | W, M | Web: Help menu → "Service status". Mobile: More → "Service status" | every signed-in role | Open the status page in the browser | Menus; notice link | OPS-025 |

### 6.2 Per-screen spec

**OPS-S01 Security and trust page**
- **Purpose:** answer "what do we own / who can see it" for a buyer: is my data safe and where does it live.
- **Content priority:** 1 where data lives; 2 tenant separation; 3 backups and recovery targets with the last-drill date; 4 who can see your data; 5 sub-processors; 6 incident process and status link; 7 vulnerability contact; 8 last reviewed date.
- **Layout:** one column, 720px max, section headings, a sub-processor table. A "targets, not guarantees" note sits under the recovery figures.
- **Actions:** one primary (read); a secondary mail link. No form, no chat, no login.
- **Data:** static content built from the claim register (OPS-029). No SDK query.

**OPS-S02 Service status link**
- **Purpose:** "what changed" for the platform: is the problem on our side.
- **Content priority:** 1 the label; 2 the hint "Opens in your browser".
- **Layout:** one menu row.
- **Actions:** open `https://<status-domain>`. Works offline only as a link attempt; offline shows a toast "You are offline".
- **Data:** none.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Page sections, headings | marketing-site layout | n/a | — | Static; follows marketing-site tokens |
| Sub-processor table | `Table` (static) | n/a | — | Not `DataTable`; no sorting or paging |
| Menu row | `DropdownMenuItem` | list row in More | — | Existing primitives |
| Offline toast | `Toast` | RNR toast | — | DS Appendix D substitute if no toast exists |
| OPS-S01 / OPS-S02 coverage | Both screens appear in this table | | | |

### 6.4 States matrix

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| OPS-S01 | static page; none | n/a | n/a | the page | n/a (shows "last reviewed") | browser offline page | n/a | n/a | n/a | n/a | n/a | n/a (public) | n/a | static 404 page |
| OPS-S02 | n/a | n/a | n/a | row shown | n/a | `ops.status.offline` toast on tap | n/a | n/a | n/a | n/a | n/a | n/a (all roles) | n/a | n/a (the browser shows its own error) |

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `ops.trust.title` | Security and trust | S01 heading | 40 | — |
| `ops.trust.targetNote` | Recovery and uptime figures are targets, not guarantees. | Under the recovery section | 90 | — |
| `ops.trust.lastReviewed` | Last reviewed {date} | Footer of S01 | 40 | `date` |
| `ops.trust.residency` | Our primary database and application servers are in Mumbai. Some service providers listed below process limited data outside India. | S01 where-data-lives lead sentence | 200 | — |
| `ops.trust.report` | Report a vulnerability | Mail link | 40 | — |
| `ops.status.menu` | Service status | S02 label | 30 | — |
| `ops.status.menuHint` | Opens in your browser | S02 hint | 40 | — |
| `ops.status.offline` | You are offline. Try again when you are connected. | S02 offline toast | 80 | — |
| `ops.error.maintenance` | Gearlivo is being updated. Changes you make are kept on this device and sent afterwards. | 503 banner | 120 | — |
| `ops.notice.incident.subject` | Gearlivo service issue: {area, select, web_admin {web app} mobile_sync {mobile sync} link_pages {link pages} email_notices {email notices} sign_in {sign-in} other {service}} | Notice subject | 80 | `area` |
| `ops.notice.incident.body` | We are working on a problem affecting {area, select, web_admin {the web app} mobile_sync {mobile sync} link_pages {link pages} email_notices {email notices} sign_in {sign-in} other {the service}}. Started at {startedAt}. Handovers, returns and inspections made in the mobile app are saved on the phone and upload when service returns. Updates: {statusUrl} | Fixed fields only | 400 | `area`, `startedAt`, `statusUrl` |
| `ops.notice.incident.resolved` | The problem is fixed as of {resolvedAt}. {impact, select, none_expected {No action is needed.} delayed_sync {Some changes may take longer to appear.} short_downtime {The service was unavailable for a short time.} changes_may_be_missing {Changes made between {windowStart} and {windowEnd} may be missing. Please check your recent work.} other {}} | Resolved notice | 400 | `resolvedAt`, `impact`, `windowStart`, `windowEnd` |
| `ops.notice.maintenance.scheduled` | Planned maintenance on {startsAt}. Expected to end by {endsAt}. The mobile app keeps saving field work on the phone during this time. Details: {statusUrl} | Maintenance notice | 300 | `startsAt`, `endsAt`, `statusUrl` |

Rules: sentence case; state only verified facts; no string concatenation; plan for 40% text expansion (Hindi). The sentence about saved work is true only for offline-capable commands (ADR-0004); the notice never promises anything for online-only actions.

### 6.6 Accessibility checklist

For OPS-S01 and OPS-S02:
- [ ] Focus order is defined (skip link, headings in order, then the table).
- [ ] Every action is reachable by keyboard (web).
- [ ] Accessible names: the mail link says what it does ("Report a vulnerability by email").
- [ ] Status changes are announced in a polite live region (the offline toast).
- [ ] Touch targets ≥ 48dp (mobile menu row); ≥ 24px on web.
- [ ] Colours come from tokens only; contrast passes.
- [ ] State is never shown by colour alone.
- [ ] Reduced motion is respected.
- [ ] Text scales to 200% without clipping; the table scrolls horizontally rather than clipping.
- [ ] Errors are associated with their fields (n/a, no form).
- [ ] Scanning has a manual alternative (n/a).
- [ ] A signature has a typed-name alternative (n/a).

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| OPS-S01 | 720px column, table full width | same | same | full width, 16px padding, table scrolls | n/a | n/a | n/a |
| OPS-S02 | menu row | menu row | menu row | menu row | n/a | one full-width row | one full-width row |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| OPS-S01 | No (public web) | n/a | full | full | full | full |
| OPS-S02 | The row shows; opening it needs a connection | Open status page | full | full | full | full |

### 6.9 Instrumentation (optional)

No events. The status link must not send org data to the status provider. Page views of the security page are counted only by the anonymous site funnel in `product-telemetry`.

## 7. Acceptance tests

Types: `unit`, `integration`, `e2e-web`, `e2e-mobile`, `a11y`, `ci` (a pipeline check), `drill` (a scripted exercise; evidence named), `review` (checked against a named checklist).

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| OPT-001 | drill | **Given** the backup and evidence buckets **when** the backup credentials try to read an evidence key and the evidence credentials try to read the repository **then** both fail; **and when** the drill host has only the two off-server secrets **then** it restores. Evidence: command output pasted in the drill-log row. | OPS-001 |
| OPT-002 | drill | **Given** a quiet database with one committed marker row **when** 90 seconds pass and the host is destroyed **then** a PITR restore to the marker time contains the row. Evidence: measured RPO in the drill-log row (≤ 1 min plus upload time). | OPS-002 |
| OPT-003 | ci | **Given** the production config **when** the config check runs **then** `archive_mode`, `archive_timeout ≤ 60`, nightly full at the set time, expiry on and the OPS-OQ-01 retention are all present; **and** a repository older than the retention holds no expired set. | OPS-003 |
| OPT-004 | drill | **Given** staging **when** the R2 credentials are revoked, a backup is run, then restored, a WAL push is blocked 6 minutes, and the heartbeat is skipped **then** a P2 (one failed backup), then P1 (stall over 5 min, missing heartbeat) arrive; `check` and `verify` pass on a healthy repository. Evidence: alert timestamps. | OPS-004 |
| OPT-005 | drill | **Given** the drill script **when** it runs on a scratch host in India **then** it restores latest and a PITR target, and writes measured RTO and RPO; running it against the production host name aborts. Evidence: the first row of the log dated before launch. | OPS-005 |
| OPT-006 | drill | **Given** a restored database **when** checks (a)–(g) run **then** each passes; **and** a planted violation (a table without forced RLS, an `INVALID` index) makes the matching check fail. Evidence: the check output in the log row. | OPS-006 |
| OPT-007 | review | **Given** the drill log and the G1 checklist **when** reviewed **then** a passing drill under 2 h exists before go-live, a failed drill has a re-run within 7 days, and no row was edited (append-only in git history). Checklist: "Restore evidence" in launch-scope G1. | OPS-007 |
| OPT-008 | drill | **Given** a restored database **when** PowerSync is started **then** a new slot exists, the old slot is gone, a test phone with 2 queued handovers re-syncs, and the duplicate-handover scenario (PRD §5.2 #2) still yields one handover. Evidence: slot list before and after; the phone's outbox. | OPS-008 |
| OPT-009 | review | **Given** a tabletop incident "restore to 40 minutes before the failure" **when** the founder follows the runbook **then** a `platform_incident` notice with `changes_may_be_missing` and the exact window is queued for every affected org, and the window is in the incident log. Checklist: restore runbook "Tell owners". | OPS-009 |
| OPT-010 | drill | **Given** a test org A whose rows were deleted by mistake, and a test org B **when** the single-tenant procedure is followed from a side copy **then** A's data returns only as new corrective events, ledger totals and custody history are intact, B's rows are untouched, every step is in A's audit log, and the side copy is gone within 24 h. Evidence: audit log export and `diff` of B. | OPS-010 |
| OPT-011 | integration | **Given** a side copy with orgs A and B **when** `tenant-extract` runs for A **then** the dry-run diff lists only A's rows, refuses to run on a production connection, and writes nothing. | OPS-011 |
| OPT-012 | integration | **Given** the evidence bucket with the lock rule on a test bucket **when** a delete or overwrite of a locked key is attempted **then** it fails; **and** a delete of a backup-bucket object by the expire job succeeds. | OPS-012 |
| OPT-013 | review | **Given** `docs/runbooks/` **when** a linter checks each runbook **then** all eight headings exist in order, and the ops log has one dated "executed" entry per runbook before go-live. Checklist: runbook template. | OPS-013 |
| OPT-014 | drill | **Given** staging with the cap set **when** PowerSync is stopped and writes continue **then** the 1 GB P2 alert fires; at 50% of the cap the P1 fires; the runbook steps restore sync; with the slot made `lost` the runbook's drop-and-restart path ends with a fresh slot; the API and database stay up throughout and the data volume never passes 85%. Evidence: alert times and `pg_replication_slots` output. | OPS-014 |
| OPT-015 | e2e-mobile | **Given** a device with 2 queued handovers and the PowerSync slot dropped on staging **when** the device is online again **then** local data stays readable with the stale label, nothing is lost or duplicated after re-sync, and the API answered throughout. | OPS-015 |
| OPT-016 | drill | **Given** staging **when** a deliberately broken image is deployed and then rolled back by tag **then** the old build serves within 10 minutes; **and** the CI job "previous image against new schema" passes; **and** a PR that mixes a `contract` migration with the code removal fails CI. Evidence: deploy timestamps and CI run links. | OPS-016 |
| OPT-017 | drill | **Given** the inventory **when** one real secret (Resend key) and one overlapped key (PowerSync JWT key id) are rotated **then** no request fails during the overlap, the old key stops working after the window, and the inventory's "last rotated" date changes; **and** the file contains no value (secret scan passes). Evidence: error-rate graph and the scan. | OPS-017 |
| OPT-018 | drill | **Given** staging **when** each alert in Appendix A is provoked **then** it fires at its threshold with the right severity and links its runbook. Evidence: one screenshot or alert id per row. | OPS-018 |
| OPT-019 | integration | **Given** the deployed API **when** the external checker calls `/healthz` and `/readyz` with Postgres stopped **then** `/healthz` is 200, `/readyz` is 503 with an empty body, and no version or host name leaks. | OPS-019 |
| OPT-020 | drill | **Given** the alert routes **when** a P1, P2 and P3 test alert is sent **then** P1 reaches the phone within 2 minutes, P2 arrives silently, and P3 appears only in the weekly digest. Evidence: phone log. | OPS-020 |
| OPT-021 | integration | **Given** an API call that carries a one-time code, a link token and a password **when** logs and Sentry events are searched **then** none of those values appears; **and** `sendDefaultPii` is false in each SDK config; **and** log files rotate under the size cap in a 1 GB write test. | OPS-021 |
| OPT-022 | review | **Given** the ops log **when** a month closes **then** availability is computed from the external checks, excluding announced maintenance, and compared with 99.5%; the public pages say "target". Checklist: ops log month row. | OPS-022 |
| OPT-023 | unit | **Given** snapshots at 23, 24 and 30 paying orgs, CPU hourly averages above 70% for 4 hours on 3 of 7 days, and an API p95 above target for 7 days **when** the evaluator runs **then** it returns "prepare" at 24 or 56%, "split decision" at 30 or any other condition, and a manual uptime request opens one too. | OPS-023 |
| OPT-024 | drill | **Given** a restored copy as the new database host **when** the split runbook is rehearsed **then** WAL streams to cutover, PowerSync and the API switch, the old data is untouched, and the rehearsed downtime is at most 2 hours. Evidence: timings in the drill log. | OPS-024 |
| OPT-025 | review | **Given** the status page **when** reviewed **then** it is on a domain and infrastructure other than the VPS, has the five components, shows no customer data, has no comment form or reply address, and the app links to it. Checklist: status page setup list. | OPS-025 |
| OPT-026 | review | **Given** a tabletop outage of 20 minutes **when** the founder follows the process **then** the status post exists within 30 minutes, updates come hourly, the resolution is posted, and a P1 summary is posted within 5 working days; the process does not need the API to be up. Checklist: incident template. | OPS-026 |
| OPT-027 | integration | **Given** two orgs, one with a member holding `org.settings.manage` and verified email, one member without the key, and one whose email is unverified **when** a `platform_incident` is queued for both orgs **then** only the first member receives it; the notice has only typed fields and no reply-to; a P2 under 60 minutes is not sent. (amended 2026-12-01, integration) **Given** a P1 declared at 23:30 org time **then** it is sent at once (no quiet hours), From "Gearlivo"; **when** ADM's `admin.maintenance.announce` queues maintenance **then** the type is `platform_maintenance` with the same recipients. | OPS-027 |
| OPT-028 | e2e-mobile | **Given** the API answering `503 MAINTENANCE_MODE` with `Retry-After` **when** a user records a handover on the phone **then** it is queued, online-only actions show a disabled reason, the banner shows `ops.error.maintenance`, and when service returns the queued command uploads once. | OPS-028 |
| OPT-029 | ci | **Given** the security page source **when** the claim check runs **then** it fails for a claim with no register row, for a row older than 90 days, and for the words "certified", "SOC 2" or "ISO 27001"; **and** it passes for the current page. | OPS-029 |
| OPT-030 | integration | **Given** the deployed site **when** `/.well-known/security.txt` is fetched **then** it has at least one `Contact` and exactly one `Expires` in the future (more than 30 days away), and the contact mailbox accepts a test mail. | OPS-030 |
| OPT-031 | review | **Given** the 30-org mark or a customer request **when** reviewed **then** a test report or ASVS assessment exists, and the page changed only after it. Checklist: security page change log. | OPS-031 |
| OPT-032 | unit | **Given** Appendix B and the code constants **when** the rate-limit report runs **then** every row has a limiter binding, a key, a window and a Valkey-down mode, and no limit number appears in a spec without a row ID. | OPS-032 |
| OPT-033 | integration | **Given** two API instances and Valkey **when** a client exceeds a limit across both instances **then** `429 RATE_LIMITED` with `Retry-After` is returned with an identical body for an existing and a missing target; **and** with Valkey stopped, sign-in and link endpoints return 503-closed, and commands still pass under the per-instance limit. | OPS-033 |
| OPT-034 | integration | **Given** a table of requests for RB-01 … RB-16, RB-25 and RB-26 **when** each is sent one over its limit **then** each returns `429 RATE_LIMITED` (RB-25 and RB-26 are keyed by the operator id and the support session id, so one operator or session cannot starve the others) (amended 2026-12-01, integration); a filled honeypot returns the same generic success and creates nothing; a fourth `org.create` by one user in a day is refused. | OPS-034 |
| OPT-035 | integration | **Given** an org at each cap in RB-17 … RB-24 **when** it sends one more **then** the owner sees the reason copy; and an org sending ten times its 14-day median raises a P2 abuse alert. | OPS-035 |
| OPT-036 | ci | **Given** the DNS zone **when** the DNS check runs **then** each sending subdomain has SPF with only the provider, a 2048-bit DKIM key, the Return-Path CNAME and a DMARC record; no outreach domain appears in any record or From address; the DMARC policy matches the dated ramp. | OPS-036 |
| OPT-037 | integration | **Given** simulated daily counts for three orgs **when** one org has 0.3% complaints over 7 days **then** a P2 alert is raised, that org's notices are held for review (NTF-055, amended 2026-12-01, integration), and the other orgs keep sending; Postmaster Tools is connected (evidence: screenshot). | OPS-037 |
| OPT-038 | integration | **Given** a stubbed primary provider failing for 11 minutes **when** a sign-in code is requested **then** the code is sent through the second provider by configuration, and no code is sent twice. (Runs only after the ADR-0010 amendment.) | OPS-038 |
| OPT-039 | review | **Given** the residency register and the page text **when** reviewed **then** every system holding customer data is listed with its location, drill hosts are recorded as in India, and a lint rejects "all data stays in India". Checklist: register template. | OPS-039 |
| OPT-040 | review | **Given** the plans decision date **when** reviewed **then** `docs/architecture/COST-MODEL.md` exists with three usage levels and the fixed and per-tenant lines. Checklist: PRD §9.3 #8. | OPS-040 |
| OPT-041 | integration | **Given** orgs A and B on a side copy **when** the single-tenant procedure runs for A **then** no B row appears in any output, file or log. (Tenant isolation.) | OPS-010, OPS-011 |
| OPT-042 | integration | **Given** a member whose `org.settings.manage` was just revoked **when** a notice is queued **then** they receive nothing. (Revoked permission.) | OPS-027 |
| OPT-043 | a11y | **Given** OPS-S01 and the OPS-S02 menu **when** axe and a keyboard pass run **then** there are no violations; the table scrolls at 200% text size. | OPS-029 |
| OPT-044 | review | **Given** the status page settings **when** reviewed **then** no org name, user email (other than the subscriber's own), asset or rental data is stored or posted. Checklist: status page setup list. | OPS-025 |
| OPT-045 | e2e-web | **Given** the web admin Help menu **when** a signed-in user of each role opens "Service status" **then** the status page opens in a new tab with no org identifier in the URL; offline, the toast shows. | OPS-025 |

Tests cover: the happy path and failure paths (OPT-004, 007), offline behaviour (OPT-015, 028), a revoked permission (OPT-042), tenant isolation (OPT-010, 041), the §5.2 scenario #2 after a sync reset (OPT-008, 015) and the UI states of §6.4 (OPT-043, 045).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| OPS-OQ-01 | How many nightly full backups to keep, and so how far back can point-in-time recovery go? | 14 fulls with WAL (about 14 days). Cost is small: R2 is $0.015/GB-month. | |
| OPS-OQ-02 | Availability objective: adopt 99.5% a month (cto-review proposal)? | Yes, internal only for now, called a target in public. | |
| OPS-OQ-03 | Status page provider. Instatus Free (public page, up to 200 subscribers) or Better Stack Free (1 page, 10 monitors, labelled "personal projects")? The commercial-use terms are not read. | Instatus Free if its terms allow a commercial service; otherwise the cheapest paid tier. Read the terms first. | |
| OPS-OQ-04 | Put Postgres data and WAL on their own volume, apart from logs, images and PowerSync storage? | Yes, with LUKS (ARCHITECTURE §5.4). | |
| OPS-OQ-05 | Evidence bucket protection: a lock of 30 days only, or also a second copy in another bucket or provider? | Lock only; add a second copy at 30 paying orgs. | |
| OPS-OQ-06 | Which Postgres major version? Version 18 adds `idle_replication_slot_timeout`. | Follow ADR-0002 (newest major supported by PowerSync and pgBackRest). If 18 or later, set the idle timeout to 24 hours. | |
| OPS-OQ-07 | Where is the marketing site and security page hosted, so they stay up when the VPS is down? Decision record: [ADR-0021](../../architecture/adr/0021-marketing-site-hosting.md) (Proposed) (amended 2026-12-01, integration) | Same origin on the one VPS at launch, so the site and security page are **not** reachable when the VPS is down (accepted gap); the off-VPS status page (OPS-025) is the outage channel. Move to an edge host on the ADR-0021 triggers. Decision record: [ADR-0021](../../architecture/adr/0021-marketing-site-hosting.md) (Accepted, founder, 2026-12-01) | Decided (founder, 2026-12-01) |
| OPS-OQ-08 | After a restore, can a device resubmit commands the server lost? | No at v1. Accept the RPO and send the `changes_may_be_missing` notice (OPS-009). Revisit if a drill shows a larger window. | |
| OPS-OQ-09 | What is the API p95 latency target for the split trigger? PRD §9.4 gives screens p95 under about 2.5 s. | API p95 above 1.0 s for a week. | |
| OPS-OQ-10 | What does "sustained" CPU or RAM above 70% mean? | Hourly average above 70% for at least 4 hours on at least 3 of any 7 days. | |
| OPS-OQ-11 | When Valkey is down, should commands fail open to a per-instance limit (field work continues) or closed? | Open for authenticated commands; closed for sign-in and links (ADR-0008). | |
| OPS-OQ-12 | Add an invisible challenge to signup, or rely on limits and honeypots? | Limits and honeypots only. Add a challenge when more than 10 junk orgs a week appear. | |
| OPS-OQ-13 | Build the second OTP provider now (needs an ADR-0010 amendment)? | v1.x. v1 mitigation is long-lived sessions, offline field work and the status page. | |
| OPS-OQ-14 | Who receives incident notices: only holders of `org.settings.manage`, or also operations? | Only `org.settings.manage` holders. | |
| OPS-OQ-15 | Pen-test timing and budget. | At about 30 paying orgs, or earlier if a customer asks. | |
| OPS-OQ-16 | **Review question (founder):** point-in-time restore replaces the whole cluster. If one org's owner deleted data by mistake, why can't you simply restore their rows, and what is the safest path that keeps the append-only ledger honest? | Answer from OPS-010, in your own words. | |

## 9. Traceability

All 40 requirements (OPS-001…040) are proven by at least one test (OPT-001…045). Every test proves at least one requirement. Every screen (OPS-S01, OPS-S02) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8. Tests marked `drill` or `review` name their evidence or checklist. Tags: 36 requirements are v1 and 4 are v1.x (OPS-011, OPS-024, OPS-031, OPS-038).

## Appendix A: Alert catalogue

P1 reaches the phone; P2 is answered the same day; P3 is a weekly digest (OPS-020). Thresholds are proposals; the ADR-0011 six are marked.

| Alert | Source | P2 when | P1 when | Runbook |
|---|---|---|---|---|
| API 5xx rate (ADR-0011) | API metrics | above 2% for 5 min | above 10% for 5 min | deploy-rollback |
| API p95 latency (ADR-0011) | API metrics | above 1.0 s for 15 min | above 3 s for 10 min | deploy-rollback |
| Disk, data volume (ADR-0011) | host metrics | above 70% | above 85% | disk-full-slot-lag |
| Disk, root volume | host metrics | above 80% | above 90% | disk-full-slot-lag |
| Replication-slot lag (ADR-0011) | `pg_replication_slots` | above 1 GB | above 50% of `max_slot_wal_keep_size` | disk-full-slot-lag |
| Failed backup (ADR-0011) | pgBackRest log, heartbeat | one failed run | two failed runs, or none in 26 h | restore |
| WAL archive stall | newest archived WAL age (`pg_stat_archiver` **[unverified]**, not opened) | older than 2 min | older than 5 min | restore |
| Dead-letter jobs (ADR-0011) | pg-boss | any dead letter | any dead `otp` job, or 10 or more | (queue runbook, v1.x) |
| External uptime | outside checker | one failed check | 3 failed checks in a row | deploy-rollback |
| Certificate expiry | outside checker | under 14 days | under 3 days | (host runbook) |
| Valkey down | `/readyz` | n/a | down (sign-in fails closed) | (host runbook) |
| PowerSync down | `/readyz`, service health | down 5 min | down 30 min | disk-full-slot-lag |
| Email backlog | NTF-018 | oldest queued over 15 min | oldest over 60 min | (notifications) |
| OTP send failure rate | notifications | above 5% for 15 min | above 20% for 10 min | (notifications) |
| Complaint or bounce rate (OPS-037) | webhooks | complaints above 0.1% or hard bounces above 2% over 7 days | org held for review | (notifications) |
| CPU or RAM | host metrics | hourly average above 90% for 15 min | n/a (trend feeds OPS-023) | split-to-two-hosts |
| Org volume spike (OPS-035) | command and notice counters | 10 times the 14-day median | n/a | (platform-admin) |

## Appendix B: Rate-limit and abuse catalogue

One table for signup, sign-in codes, link pages, free tools, commands and uploads (OPS-032). **Existing** rows copy a number from the cited requirement. **Proposed** rows are new numbers, to be confirmed by OPS-OQ review. The response is always `429 RATE_LIMITED` with `Retry-After`, with the same body whether or not the target exists. "Closed" means the endpoint refuses when Valkey is down; "per-instance" means a local fallback limit.

| ID | Surface | Key | Limit and window | Valkey down | Source |
|---|---|---|---|---|---|
| RB-01 | Sign-in code request | email | 5 per hour | closed | **Existing** WSP-003 |
| RB-02 | Sign-in code request | IP | 20 per hour; 10 distinct emails per day | closed | Proposed |
| RB-03 | Sign-in code verify | code | 5 wrong tries, then the code is void | closed | **Existing** WSP-003 |
| RB-04 | Sign-in code verify | IP | 30 per hour | closed | Proposed |
| RB-05 | `org.create` | user | 3 per day | closed | Proposed |
| RB-06 | `org.create` and demo workspace | IP | 5 per day | closed | Proposed |
| RB-07 | Invites (`member.invite`) | org; target email | 20 per org per day; 3 per target email per day | per-instance | Proposed |
| RB-08 | Link requests | IP | 120 requests per minute; 20 failed token lookups per 10 minutes | closed | **Existing** LNK-036 |
| RB-09 | Link requests | token hash | 30 resolves per minute; 10 submits per minute | closed | **Existing** LNK-036 |
| RB-10 | Link OTP | link | 3 OTP requests per hour; 10 verify attempts per hour | closed | **Existing** LNK-036 |
| RB-11 | Public `issue.report` | public code; IP; email | 10 per code per hour; 5 per IP per hour; 3 per email per day; honeypot | closed | **Existing** SVC-013 |
| RB-12 | Notice opt-out page | IP | 10 per 10 minutes | closed | Proposed (NTF-S06 mentions a limit, no number) |
| RB-13 | Free tool: claimable label codes | IP; email | up to 500 codes per batch; 3 batches per IP per day; 5 per email per day | closed | Proposed (landing design Q2) |
| RB-14 | Free tool: contact capture | IP | 5 per hour; honeypot | closed | Proposed |
| RB-15 | Free tool: hand-off to signup | IP | 20 per hour | closed | Proposed |
| RB-16 | Any unauthenticated route | IP | 600 requests per minute | per-instance | Proposed |
| RB-17 | Commands (all) | actor | 120 per minute | per-instance | Proposed (CMD-025 has no number) |
| RB-18 | Commands (all) | org | 600 per minute | per-instance | Proposed |
| RB-19 | Online-only money and approval commands | actor | 30 per minute | per-instance | Proposed |
| RB-20 | Command batch upload | device | 20 batches per minute; 100 commands per batch | per-instance | Proposed |
| RB-21 | Upload presign | actor; org | 60 per minute; 2,000 per org per day | per-instance | Proposed |
| RB-22 | `import.upload` | user | 10 per hour | per-instance | **Existing** ONB-043 |
| RB-23 | Export | org | 10 per day | per-instance | Proposed |
| RB-24 | Notices | org | daily cap by plan (default 300 on Starter); manual `notice.retry` 3 per notice, 1 per minute | per-instance | Proposed; retry is **Existing** NTF-029 |
| RB-25 | Operator pipeline (`/v1/admin/*`, `admin.*` commands and reads) (amended 2026-12-01, integration) | operator id | 60 per minute; 10 per minute for writes | closed | Proposed ([ADR-0019](../../architecture/adr/0019-platform-operator-access.md), STD-API-52); one operator today, so the number guards a stolen session, not load |
| RB-26 | Support-session requests (staff pipeline with a grant) (amended 2026-12-01, integration) | support session id | 120 per minute; 20 per minute for writes | closed | Proposed ([ADR-0019](../../architecture/adr/0019-platform-operator-access.md), STD-API-53); the grant's organization keeps its own org and actor limits (RB-17, RB-18) as well |

AI quotas are set by plan in `plans-and-subscription` and are not repeated here.

## Appendix C: Secrets inventory (initial list; values are never written down)

| Secret | Used by | Stored | Rotation | Blast radius if leaked |
|---|---|---|---|---|
| Postgres `migrator` password | CI migrations | CI environment secret | 90 days | Schema changes |
| Postgres `app_user` password | api, worker | host env file | 90 days | Tenant data (RLS still applies) |
| Postgres `powersync_repl` password | PowerSync | host env file | 90 days | Read of replicated tables |
| Postgres `backup` password | pgBackRest | host env file | 90 days | Backup role only |
| PowerSync JWT signing key (key id, JWKS) | api, PowerSync | host env file | 12 months, with overlap | Forged sync tokens |
| Better Auth secret | api | host env file | 12 months | All sessions |
| Outbox encryption key (key id) | api, worker | host env file | 12 months, with re-encrypt job | Notice secrets in flight (NTF-020) |
| R2 token, evidence bucket | api | host env file | 90 days | Evidence objects |
| R2 token, backup bucket | pgBackRest | host env file | 90 days | Backups |
| pgBackRest cipher passphrase | pgBackRest | two off-server places | on leak only (new repo) | Reading backups |
| Resend API key and webhook secret | worker, api | host env file | 90 days | Sending as us; forged webhooks |
| Sentry auth token (source maps) | CI | CI environment secret | 90 days | Error data |
| Valkey password | api, worker | host env file | 90 days | Rate limits, sessions cache |
| VPS SSH keys; registrar, DNS and R2 account logins | founder | password manager with hardware 2FA | on change | Everything |
| GitHub deploy credentials | CI | CI environment secret | 90 days | Deploys |
| Play upload key and service account | CI | per [mobile-release-and-versioning](../mobile-release-and-versioning/spec.md) REL-011, REL-014 | per that spec | App releases |
| Status page admin login | founder | password manager | on change | Public incident posts |
