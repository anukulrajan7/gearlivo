# Product telemetry — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-29
- **Amended (integration):** 2026-12-01, the metric status is a `StateBadge` (`metricStatus`), not a "status chip" (DS-083, DS-016), and ADR-0019 is cited by number; queue #84, #88, #91, #110: fleet-size and start-choice values follow workspace-and-team (WSP-057, WSP-058; `tool_data` dropped, the `tool` property covers it); `src` uses MKT's one source list (MKT-050) with `unknown` for unregistered values (TEL-019); `read_only` replaced by `custody_safe` (M03, M06; D-3); PRD IDs adopted. Changed text is marked "(amended 2026-12-01, integration)". Status stays Draft.
- **PRD IDs owned:** `BIZ-17` (privacy-safe product telemetry), `BIZ-18` (metrics on a founder-only dashboard) ([prd-addendum-proposal §1.3](../../strategy/prd-addendum-proposal.md#13-telemetry-founder-admin-and-support)), adopted 2026-10-30 (D-13, H-31) and listed in [COVERAGE.md](../COVERAGE.md) §3 (amended 2026-12-01, integration).
- **PRD IDs contributed:** PRD §7.2 (measurement without calls), PRD §8.1 (north star and supporting measures), `BIZ-02`…`BIZ-05` (free-tool events), `BIZ-09` (signup source), `BIZ-14` (cancellation reason), `BIZ-16`/`R12` (consent and notice versions), `FND-03` (activation event, ONB-004), §9.2 tenant isolation
- **§5.2 scenarios tested:** none directly. TLT-005 and TLT-006 are the tenant-isolation tests for events.
- **Research:** [`docs/research/product-telemetry.md`](../../research/product-telemetry.md), non-overlap verdict **CLEAR**
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) (no role gets `BYPASSRLS`) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0011 hosting and operations](../../architecture/adr/0011-hosting-and-operations.md) (+ Amendment 1: one VPS) · the **new platform-access ADR** sketched in [platform-admin-and-support §8.1](../platform-admin-and-support/spec.md#81-adr-0019-filed) ([ADR-0019](../../architecture/adr/0019-platform-operator-access.md), Accepted, founder, 2026-12-01), which must also name the `analytics` tables and the `platform_ops` role. A hosted analytics tool would need its own ADR; this spec uses none.
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [onboarding-and-import](../onboarding-and-import/spec.md), [platform-admin-and-support](../platform-admin-and-support/spec.md) (ADM, hosts the console), [plans-and-subscription](../plans-and-subscription/spec.md) (SUB, plan events and money), [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) (LGL, retention and notices), [marketing-site-and-free-tools](../marketing-site-and-free-tools/spec.md) (MKT, site and tools), [insights-and-analytics](../insights-and-analytics/spec.md) (kept separate), [design-system](../design-system/spec.md)
- **Platforms:** Web (operator dashboard, founder only) · Public site (the usage-data page and the event sender) · server (collection) · mobile (event sender only)
- **Prefixes:** requirements `TEL-` · tests `TLT-` · screens `TEL-S` · open questions `TEL-OQ-` · copy namespace `tel.`
- **Design system version:** design-system Draft 2026-10-27
- **Tags:** every requirement is `v1` (needed for the 8-week cut) or `v1.x`. The "Tag" column is an addition to the template ([WAVE-7-DECISIONS §3 item 9](../../strategy/WAVE-7-DECISIONS.md)).

Vocabulary: [_vocabulary.md](../_vocabulary.md). New values are proposed in [§5.z](#5z-cross-spec-asks).

## 1. Job to be done

**The founder** sells without calls (PRD §7.2) and has a day job. Once a month, and on demand, he must see: how many people reached the site and the free tools, how many started a trial, how many set up and did a first verified handover, how many paid and how many left, and whether the work operators do in Gearlivo is done right. He needs each number with its denominator so he can tell a real signal from a handful of orgs. He must be able to do this **without collecting anything personal**.

**Operators and their customers** should never notice telemetry. No names, emails, serials or file contents ever leave the product in an event, and an operator's data is never shown to the founder through it.

"Done": the G1 and G2 gates in [launch-scope §5](../../strategy/launch-scope.md) (activation, trial to paid, verified handover rate, month-2 retention, MRR) can be read from one dashboard, the definitions are written down once, and a privacy review finds no personal data in the event store.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| **A first-party event catalogue** (51 events) with names, properties and exactly when each fires (BIZ-17) | Operator-facing reports, utilization, receivables, vendor scorecards → [insights-and-analytics](../insights-and-analytics/spec.md). Different audience, different data, different store (TEL-036) |
| **Anonymous site events** (visit, tool use, handoff, signup steps) and the rules for consent (BIZ-17) | The site, tools, copy and layout → [marketing-site-and-free-tools](../marketing-site-and-free-tools/spec.md) |
| **In-product org-scoped events** from committed domain facts (outbox) and a few client events | The domain facts themselves (handover, return, import) → their owner specs. This spec says what they send, not how they work |
| **Metric definitions** for activation, weekly active orgs, verified handover rate, trial to paid, churn, MRR and the north star, with numerator, denominator, window and exclusions (BIZ-18) | Prices, plans, invoices, the subscription records that MRR reads → [plans-and-subscription](../plans-and-subscription/spec.md) |
| **The v1 pipeline:** an `analytics.event` table in Postgres plus monthly SQL ([cto-review §7 #10](../../strategy/cto-review.md)) | A hosted analytics tool, a warehouse, a stream. Not before volume needs it, and then via an ADR |
| **Founder-only dashboard** (metrics, funnel, org-month view, event health) in the operator console | The console shell, operator sign-in, org lookup → [platform-admin-and-support](../platform-admin-and-support/spec.md) |
| **Retention** defaults for events, and a purge hook for org deletion | The retention schedule, deletion flow, privacy notice, DPDP mapping → [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md). This spec proposes numbers; LGL owns them |
| A generated "usage data we collect" page | Terms and privacy notice text → LGL |
| Session replay, heatmaps, ad pixels, A/B testing, user-level tracking, cross-site identifiers, email campaigns | **Never built.** Not needed to answer the questions above |
| Operator-facing "benchmark" reports from aggregated data (BIZ-37) | insights-and-analytics, P2, opt-in only |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes: events, snapshots and a dashboard. They are **Gearlivo's measurement of itself**, not work items. Nothing here can be assigned, discussed, tracked as a to-do or shown to an operator. |
| Can people send free-form messages to each other here? | No. Events have no free-text type (TEL-003). There are no comments, annotations or shared notes on metrics. |
| Would this look at home in a generic project or helpdesk tool? | Product analytics is common in every SaaS and carries no ticket, task or chat shape. The risk is "a dashboard for operators that tracks staff activity". It is ruled out: events carry no user id (TEL-005), and operators never see telemetry (TEL-036). |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Per-user tracking and staff productivity scoring | No user identifier in any event (TEL-005). Only org-level counts and an optional coarse role. |
| A dashboard shown to operators ("how your team compares") | None. Operator-facing metrics live in insights-and-analytics and read the operator's own records (TEL-036). |
| Free-text feedback or "tell us why" boxes inside events | Cancellation reasons are a fixed list owned by SUB (BIZ-14). Events carry the code only. |
| A third-party analytics tool added for convenience | Banned by TEL-001 and SHL-037. Adding one needs an ADR and an opt-in banner (TEL-018). |
| Using telemetry to let the founder read customer data | The event store holds counts and enums only (TEL-003, TEL-004). Looking at a tenant's records needs the owner's grant ([ADM-015](../platform-admin-and-support/spec.md#45-consented-audited-support-access)). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| Any signed-in org member (all four roles) | Their client sends events through `telemetry.track` (no permission key; the session is enough) | Read any event, snapshot or metric, including their own org's |
| Anonymous site visitor | Their browser sends site events to the public route (TEL-015) | Anything else |
| Platform operator (`platform_owner`) | `platform.metrics.read` (dashboard, org-month view, event health, aggregates CSV) | Read tenant business data; read row-level events outside the dashboard views; edit a definition from the UI (definitions change in code, TEL-021) |
| System (worker) | Write events from the outbox, run the monthly snapshot, purge an org's events | — |

`platform.metrics.read` is an operator-only key kept in the platform table with the other `platform.*` keys ([ADM-001](../platform-admin-and-support/spec.md#41-operator-identity-and-console)). **No org role has any read access to telemetry.** Server-side checks are listed in §4. A hidden button is not a permission check.

## 4. Requirements (EARS)

### 4.1 Privacy and the event contract

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| TEL-001 | The system shall collect telemetry first-party only. No third-party analytics script, SDK, pixel, font, session replay or tag manager shall load on the public site, the link pages, the web admin or the mobile app. A CI check shall fail the build on a new analytics dependency, and the Content-Security-Policy `connect-src` shall list only Gearlivo origins for events. | ubiquitous | v1 | BIZ-17, SHL-037 |
| TEL-002 | The system shall define every event in a typed registry in `packages/contracts` (name, class, property schema, when it fires, source, owner spec, purpose, schema version, tag). If a producer sends an event name that is not in the registry, then the system shall store nothing and count a rejection `unknown_event`. | unwanted | v1 | BIZ-17 |
| TEL-003 | The system shall allow event properties of only these types: `enum` (from a listed set), `bool`, `count` (integer with a stated maximum), `bucket` (a named bucket set), `seconds_bucket` and `ref` (a UUID of the org's own record, allowed only on the events marked in the catalogue). There shall be no free-text type. An event shall carry at most 10 properties and at most 1 KB. If a property is unknown, out of range or of the wrong type, then the system shall reject the whole event with `bad_property`. | unwanted | v1 | BIZ-17 |
| TEL-004 | The system shall never put in an event: a name, email address, phone number, postal address, GSTIN, serial number, asset tag, label code, file name or content, free text, search query, money amount, IP address, user-agent string, precise location or device identifier. The registry shall carry a "PII review" field per event, signed by the person who adds it. | ubiquitous | v1 | BIZ-17, §9.2 |
| TEL-005 | The system shall not put a user id, session id, device id or any other person-level identifier in an event. Product events may carry the org id and, optionally, the actor's role (`owner`, `operations`, `warehouse`, `technician`). | ubiquitous | v1 | BIZ-17 |
| TEL-006 | The system shall take the org of a product event from the authenticated session on the server, never from the payload. Product events shall live in a table with `org_id`, `ENABLE` and `FORCE ROW LEVEL SECURITY`, where the app role may insert only rows for its own org and may not select, update or delete any row. No tenant role shall read the table, including for its own org. | ubiquitous | v1 | BIZ-17, §9.2, ADR-0006 |
| TEL-007 | If an event comes from an org of kind `demo` (ONB-012) or an org marked `exclude_from_metrics`, then the system shall store nothing and count a rejection (`demo_org` or `excluded_org`), except the events `demo_created` and `demo_removed`. | unwanted | v1 | BIZ-17, ONB-012 |

### 4.2 Pipeline

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| TEL-008 | The system shall store events in the `analytics` schema of the same Postgres, in one table `analytics.event` partitioned by month on `occurred_at`, and in `analytics.site_event` for anonymous events. These tables shall be separate from `platform.audit_log`, `command_log` and every domain table. A business transaction shall not wait for, or fail because of, an analytics write. | ubiquitous | v1 | BIZ-17, ADR-0011 |
| TEL-009 | When a domain fact that the catalogue lists as a `server` event is committed, the system shall insert an outbox row in the same transaction (ADR-0010). The worker shall relay it to `analytics.event` with `event_id` derived from the outbox id, so a retry is a no-op (unique `event_id`) and delivery is at least once. | event | v1 | BIZ-17 |
| TEL-010 | When the web or mobile client has a `client` event, it shall queue it in memory (web) or in a device-only table that is never synced (mobile), keep at most 200 events for at most 24 hours, and send batches of at most 50 through `telemetry.track` when online. Telemetry shall never block the UI, never show an error and never delay a command. Lost client events are acceptable. | event | v1 | BIZ-17 |
| TEL-011 | The system shall limit each org to 600 accepted events per minute and each batch to 50 events and 32 KB, and shall limit the public site route per source address using memory only (no address is stored). If a limit is hit, then the system shall drop the excess and count a rejection `rate_limited`. | unwanted | v1 | BIZ-17, CMD-025 |
| TEL-012 | The system shall keep daily counts of accepted and rejected events per event name and rejection reason (`unknown_event`, `bad_property`, `demo_org`, `excluded_org`, `rate_limited`, `opted_out`, `bot`). The rejected payload itself shall not be stored. | ubiquitous | v1 | BIZ-17 |
| TEL-013 | The system shall give every registry entry a stated purpose (a metric or a funnel step it feeds), an owner spec, a schema version and a tag. When a property is added, removed or retyped, the system shall create a new schema version, keep the old one readable, and make the monthly queries accept both. An event with no purpose shall fail review. | ubiquitous | v1 | BIZ-17 |
| TEL-014 | The build shall fail if code emits an event name that is not in the registry, or if the registry and the catalogue in this spec (Appendix A) differ. | ubiquitous | v1 | BIZ-17 |

### 4.3 Anonymous site visitors

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| TEL-015 | The public site shall send events to a public route that sets no cookie, reads no cookie, stores no visitor identifier, and stores no IP address or user-agent string. It shall count a visit by sending a boolean `first_in_tab`, kept in session storage (cleared when the tab closes). The route shall always answer `204` and shall not reveal why an event was rejected. | ubiquitous | v1 | BIZ-17, landing §4 |
| TEL-016 | If a request carries `Sec-GPC: 1` or `DNT: 1`, then the public route shall store no event and count a rejection `opted_out`. | unwanted | v1 | BIZ-17 |
| TEL-017 | While the site uses no persistent identifier, no third-party service and no join across visits (consent mode `none_needed`), the site shall show no consent banner. It shall show a footer link "How we count visits" to the usage-data page, and the privacy notice shall describe the events (owned by LGL). | state | v1 | BIZ-17, R12 |
| TEL-018 | Where a persistent identifier, a third-party script or a join across visits is ever proposed, the site shall show a consent banner first with equal "Accept" and "Reject" buttons, fire nothing before the choice, and record the notice version and time (R12). No v1 feature uses this path; the requirement is a gate on any change. | optional | v1 | BIZ-17, R12 |
| TEL-019 | When a visitor arrives with a `src` value, the system shall accept it only if it is in the registered source list (`signup.src`, owned by MKT, MKT-050; the same list SUB stores as `signup_source`) and otherwise record `unknown` (amended 2026-12-01, integration). When the visitor signs up, the source and free-tool name shall move into the account as signup data (BIZ-09, event `workspace_created`). No identifier shall follow a person from page to page. | event | v1 | BIZ-17, BIZ-09 |
| TEL-020 | The system shall fire free-tool events as follows. `tool_started` once per tab per tool, on the first valid input. `tool_result_downloaded` only after the file has been produced. `tool_handoff_clicked` on "Continue in Gearlivo". The events carry the tool id and a size bucket, never the entered data, and a failure to send shall never block the download. Tools shall run in the browser; nothing reaches the server except these events, unless the user continues or submits the optional form. | event | v1 | BIZ-02…05, landing §3 |

### 4.4 Metrics

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| TEL-021 | The system shall compute each metric exactly as defined in [§4.9](#49-metric-definitions) and show for each value the numerator, the denominator, the window, the exclusions and the definition version. A change to a definition shall be a code change that raises the version and recomputes history; it shall not be possible from the dashboard. | ubiquitous | v1 | BIZ-18 |
| TEL-022 | The system shall measure months as calendar months in `Asia/Kolkata`. A metric whose window is not yet complete (for example activation within 14 days, trial to paid within 30 days, the 30-day look-back of the north star) shall carry status `maturing` or `provisional` and be labelled so; it shall not be shown as a final number. | ubiquitous | v1 | BIZ-18 |
| TEL-023 | The system shall compute metrics with versioned SQL files in the repository, run by a monthly job and on demand, and write results to `analytics.metric_snapshot` with `definition_version` and `computed_at`. A re-run for the same period and version shall replace nothing and add nothing (idempotent). | ubiquitous | v1 | BIZ-18, cto-review §7 |
| TEL-024 | The system shall compute the **north star** as defined in M01: verified lifecycle events per active org per month, excluding events corrected within 30 days. | ubiquitous | v1 | BIZ-18, §8.1 |
| TEL-025 | The system shall compute **activation** as defined in M02, reported with the ONB-004 "setup complete" rate beside it. | ubiquitous | v1 | BIZ-18, ONB-004 |
| TEL-026 | The system shall compute **weekly active orgs** as defined in M03, as a count and a rate. | ubiquitous | v1 | BIZ-18 |
| TEL-027 | The system shall compute the **verified handover rate** as defined in M04, using the `eligible` and `verified` flags set by the owning specs. | ubiquitous | v1 | BIZ-18 |
| TEL-028 | The system shall compute **trial to paid** (M05), **churn** (M06) and **MRR** (M07) from the subscription and plan records owned by plans-and-subscription, not from event arithmetic. Complimentary plans, one-off purchases, GST and gateway fees shall be excluded from MRR. | ubiquitous | v1 | BIZ-18 |
| TEL-029 | If a ratio's denominator is below 10 orgs, then the dashboard shall still show the numerator and denominator and label it "Too few orgs to read as a rate". It shall not hide the value. | unwanted | v1 | BIZ-18 |
| TEL-030 | The system shall compute the north star, activation status, weekly activity, verified handover rate and last real activity **per org per month**, store them in `analytics.metric_snapshot` with the org id, and show them on the org-month view. | ubiquitous | v1 | BIZ-18 |

### 4.5 Dashboard, export and separation

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| TEL-031 | The system shall show the metrics, funnel, org-month view and event health only to a platform operator with `platform.metrics.read`, in the operator console. Any other caller shall get `FORBIDDEN` and an audit entry. | ubiquitous | v1 | BIZ-18 |
| TEL-032 | The system shall show a funnel of nine stages ([§4.10](#410-funnel-stages)) by month and by source, with the assumed rates from market-and-gtm §5.8 beside the measured ones. Stages before signup shall be labelled "events" and not "visitors". | ubiquitous | v1 | BIZ-18, GTM §5.8 |
| TEL-033 | The system shall let the operator download aggregates (metric rows and funnel rows) as CSV. There shall be no export of row-level events, and no API that returns them. | ubiquitous | v1 | BIZ-18 |
| TEL-034 | The system shall keep telemetry apart from operator-facing insights: no tenant role shall read `analytics` tables or snapshots, `insights-and-analytics` shall not read the `analytics` schema, and no telemetry value shall appear in any operator-visible screen, export or notice. | ubiquitous | v1 | BIZ-17, INS |

### 4.6 Retention, deletion and transparency

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| TEL-035 | The system shall keep raw `analytics.event` and `analytics.site_event` rows for 13 months by dropping whole monthly partitions, keep platform-level snapshots indefinitely, and keep per-org snapshots only while the org exists plus the deletion window set by LGL. These numbers are defaults; the retention schedule of privacy-terms-and-data-lifecycle prevails. | ubiquitous | v1 | BIZ-17 |
| TEL-036 | When an org is closed and its deletion date arrives (LGL schedule), the system shall run `analytics.purgeOrg`, which deletes that org's rows in `analytics.event` and per-org snapshots, and shall record the purge in the platform audit log with counts only. The org's contribution to platform-level snapshots stays, as it holds no org id. | event | v1 | BIZ-17, LGL |
| TEL-037 | The system shall generate a public "usage data we collect" page from the registry, listing each event name, when it fires and its properties, with the note that no names, contact details, serials or amounts are collected. The privacy notice (LGL) shall link to it. | ubiquitous | v1 | BIZ-17 |
| TEL-038 | Before the first public site event or the first paying org, the founder shall have a written legal review of: the no-banner stance (TEL-017), the privacy notice wording, the org-level collection under the DPA, and the Google Play Data safety answers (REL). This is verified by review. | ubiquitous | v1 | BIZ-17, R12 |

### 4.7 Obligations on other specs

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| TEL-039 | When a feature spec wants a new event, it shall add it to the catalogue through a change to this spec's Appendix A and the registry, naming the metric or funnel step it feeds. The event lists in other specs' §6.9 shall not be collected until adopted this way ([Appendix C](#appendix-c-existing-69-lists)). | event | v1 | BIZ-17 |
| TEL-040 | The system shall emit the catalogue's server events with the flags the metric definitions need (`eligible`, `verified`, `method`, `ref`). The owning specs (rental-golden-path, evidence-video-ai, onboarding-and-import, plans-and-subscription) define the rule behind each flag; this spec shall not redefine them. | ubiquitous | v1 | BIZ-18 |

### 4.8 The pipeline in one picture

```
 browser (site)                 web / mobile app                  server domain commands
      │ site_*, tool_*               │ client events                   │ committed fact
      ▼                              ▼                                 ▼
 POST /v1/site-events         POST telemetry.track               outbox row (same tx)
 (no cookie, no id)           (session → org_id)                        │ worker relay
      │                              │                                 │
      ▼                              ▼                                 ▼
 analytics.site_event         analytics.event  ◄────────── unique event_id, partition by month
                                     │
                monthly SQL (platform_ops, read-only on events)  +  SUB subscription records
                                     ▼
                       analytics.metric_snapshot  ──►  console dashboard (TEL-S01…S04)
```

Sizing assumption (to be checked after the first month): about 100 orgs × 200 events a day ≈ 0.6 million rows a month, about 4 GB for 13 months with indexes. This fits the one-VPS plan (ADR-0011 Amendment 1). A new service is not needed until it does not.

### 4.9 Metric definitions

Every metric excludes demo orgs (ONB-012) and orgs marked `exclude_from_metrics`. "Org" means a real organization. Statuses: `final`, `maturing` (window not finished), `provisional` (look-back not finished). Targets are from [launch-scope G2](../../strategy/launch-scope.md) and are shown beside values as configuration, not as part of the definition.

| ID | Metric | Numerator | Denominator | Window | Exclusions and notes | Source | Tag |
|---|---|---|---|---|---|---|---|
| M01 | **North star:** verified lifecycle events per active org | Count of `custody_event_recorded` with `eligible` and `verified` true, plus `inspection_recorded`, plus `action_completed` with `verified` true, plus `swap_closed` (v1.x), that happened in the month and have **no** `custody_event_corrected` with the same `ref` within 30 days | Orgs with at least one `real_activity` event in the month (M03 set) | Calendar month; final 30 days after month end, `provisional` before | Opening handovers (`method` `opening_balance`) are not eligible. Money reversals are reported on the diagnostic line, not subtracted (TEL-OQ-04) | Events | v1 |
| M02 | **Activation** | Orgs that, within 14 days of `workspace_created`, have at least one `import_committed` or `assets_added` **and** a `custody_event_recorded` with `direction` `dispatch` and `method` not `opening_balance` | New real orgs with `workspace_created` in the cohort month | 14 days from creation; `maturing` until every org in the cohort is 14 days old | Reported with "setup complete" (`workspace_activated`, ONB-004) and the median time to first handover. The two definitions differ (TEL-OQ-03) | Events | v1 |
| M03 | **Weekly active orgs** | Orgs with at least one `real_activity` event in the 7 days ending on the week's last day. `real_activity` = `rental_reserved`, `custody_event_recorded` (not `opening_balance`), `inspection_recorded`, `action_completed`, `extension_applied`, `payment_recorded`, `swap_closed` | Orgs in plan state `trial`, `active` or `past_due` on that day | Rolling 7 days; monthly view shows the last week and the average of the weeks | Shown as a count and a rate. Suspended and `custody_safe` orgs are out of the denominator (amended 2026-12-01, integration: was `read_only`, D-3) | Events + SUB state | v1 |
| M04 | **Verified handover rate** | `custody_event_recorded` with `eligible` and `verified` true | `custody_event_recorded` with `eligible` true | Calendar month | `verified` and `eligible` are set by rental-golden-path and evidence-video-ai; this spec does not redefine them. Per org and platform | Events | v1 |
| M05 | **Trial to paid** | Orgs from the cohort whose first `plan_changed` to a paid plan (not complimentary) is within the trial length plus any extension days after `trial_started` | Real orgs with `trial_started` in the cohort month | Trial length + extension; `maturing` until the longest window is over | Complimentary plans do not count as paid. With the 30-day trial of D-2 this is "within 30 days" (vision §8.3) | Events + SUB records | v1 |
| M06 | **Churn (logo)** | Paying orgs at the start of the month that are not paying at the end (cancelled, or lapsed to `custody_safe` or `closed`; amended 2026-12-01, integration: was `read_only`, D-3) | Paying orgs at the start of the month | Calendar month | Complimentary and demo orgs are excluded. Month-2 logo retention = 1 − churn over the first two months of a cohort | SUB records | v1 |
| M07 | **MRR** | Sum of monthly-equivalent recurring plan fees of paying orgs at month end, ex-GST (annual ÷ 12) | none (a sum) | Month end | Excludes one-offs (Setup Pack, kits), usage packs billed once, complimentary plans, GST and gateway fees (vision §8.1) | SUB records | v1 |
| M08 | Net MRR retention | MRR at end from orgs that were paying at the start | MRR at the start | Calendar month | Needs two months of data | SUB records | v1.x |
| M09 | Action completion rate | `action_completed` with `verified` true for approved actions | `action_approved` | Calendar month | Excludes cancelled actions (vision §8.3 #4) | Events | v1.x |
| M10 | Support contact rate (diagnostic) | Orgs with a `support_contact_used` in the month | Real orgs active in the month | Calendar month | Signals support load against the G2 limit of 5 founder hours a week | Events | v1 |

### 4.10 Funnel stages

Stages 1 to 5 are **event counts**, not people, because nothing identifies a visitor (TEL-015). Stage 6 onward is counted per org.

| Stage | Name | Counts | Assumed rate (GTM §5.8, base) |
|---|---|---|---|
| F1 | Visits | `site_page_viewed` with `first_in_tab` true, on landing, pricing, feature, tool and help pages | — |
| F2 | Tool use | `tool_started` | — |
| F3 | Intent | `site_cta_clicked` with `cta` `start_trial` or `continue_in_gearlivo`, plus `tool_handoff_clicked` | visitor → signup 3% (F1 → F4) |
| F4 | Signup started | `signup_started` | |
| F5 | Verified | `signup_verified` | |
| F6 | Workspace | `workspace_created` | |
| F7 | Assets in | orgs with `import_committed` or `assets_added` | |
| F8 | Activated | orgs counted in M02 | signup → activated 35% |
| F9 | Paid | orgs with the first paid `plan_changed` | activated → paid 30% |

## 5. Commands

All follow the [Commands & sync spec](../commands-and-sync/spec.md) (`CMD-`); this section cites the pipeline and does not restate it.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `telemetry.track` | online-only (telemetry exception: authenticate → org check → validate; no `command_log` row; idempotent on `event_id`) | any signed-in member | Stores accepted events; returns counts accepted and rejected | `VALIDATION_FAILED` (malformed batch), `RATE_LIMITED` | TEL-002…TEL-007, TEL-010, TEL-011 |
| `telemetry.site` | public route (outside the command pipeline, like sign-in routes) | none | Stores accepted site events; always `204` | none returned | TEL-015…TEL-020 |
| `metrics.get` | read | `platform.metrics.read` | Snapshot rows for a month and metric set, with status and definition version | `FORBIDDEN`, `NOT_FOUND` | TEL-021…TEL-032 |
| `metrics.orgMonth.get` | read | `platform.metrics.read` | Per-org rows for one month | `FORBIDDEN` | TEL-030 |
| `metrics.funnel.get` | read | `platform.metrics.read` | Funnel rows by month and source | `FORBIDDEN` | TEL-032 |
| `metrics.eventHealth.get` | read | `platform.metrics.read` | Accepted and rejected counts per event and reason | `FORBIDDEN` | TEL-012 |
| `metrics.exportAggregates` | read | `platform.metrics.read` | CSV of metric and funnel rows | `FORBIDDEN` | TEL-033 |
| `metrics.snapshot.run` | system job | none (worker) | Writes snapshots for one period and definition version | none | TEL-023 |
| `analytics.purgeOrg` | system job | none (worker, called by LGL deletion) | Deletes an org's events and per-org snapshots; audit with counts | none | TEL-036 |

### 5.x Registry additions (for the integrator)

**Command types:** the 9 rows above. `telemetry.track` is registered with the note "telemetry exception" (no `command_log` row, no `command_id`; idempotent on `event_id`, rejections counted, never an error toast). `telemetry.site` is registered like `inbound-webhook` as "public route outside the command pipeline". The four `metrics.*` reads use the operator pipeline of ADM-003. `metrics.snapshot.run` and `analytics.purgeOrg` are system jobs, not user commands.

**Error codes:** none new. `VALIDATION_FAILED`, `RATE_LIMITED`, `FORBIDDEN` and `NOT_FOUND` are reused.

**Permission keys:** `platform.metrics.read` (operator-only table, with the other `platform.*` keys; not in the role matrix).

### 5.y Design-system requests

Existing composites used first: `DataTable`, `CountTile`, `StatusChip`, `StateBadge`, `RecordHeader` + `DetailLayout`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `StaleLabel`, `OrgDate`.

New:
- **`MetricTile`**: a `CountTile` variant showing value, numerator over denominator, a `StateBadge` of group `metricStatus` (`final`, `maturing`, `provisional`; design-system DS-083), the definition version and an optional target. Needed because a bare number is not allowed (TEL-021, TEL-029).
- **`FunnelBar`**: horizontal stages with count, conversion to the next stage and the assumed rate; accessible as a table.
- `StateBadge` mapping for `metric.status`: the group `metricStatus` (design-system DS-083, Appendix B). `StatusChip` is for command status only (DS-016). (amended 2026-12-01, integration)

### 5.z Cross-spec asks

- **platform-admin-and-support / the platform-access ADR:** name `analytics.event`, `analytics.site_event`, `analytics.metric_snapshot` as platform tables; give `platform_ops` read on events and read-write on snapshots; give `app_user` insert-only on events (own org) and on site events; record the exception that `analytics.site_event` has no `org_id` (AGENTS migration rule) and why.
- **plans-and-subscription:** emit `trial_started`, `plan_viewed`, `upgrade_clicked`, `plan_changed` (with `complimentary` flag and `via`), `trial_extended`, `trial_ended`, `limit_warning_shown`, `limit_blocked`, `subscription_cancelled` (fixed reason code, BIZ-14) as in Appendix A; expose the subscription and plan-state history that M05, M06 and M07 read (a stable view with plan, billing period, ex-GST monthly amount, start, end, complimentary flag).
- **privacy-terms-and-data-lifecycle:** own retention and deletion for `analytics.*` (defaults in TEL-035), call `analytics.purgeOrg` on deletion, describe telemetry in the privacy notice and DPA, link the generated usage-data page, answer the consent-mode question (TEL-OQ-03) and the org opt-out question (TEL-OQ-02).
- **marketing-site-and-free-tools:** send the site events in Appendix A with the registered `src` list, honour TEL-015/016/017, render the "How we count visits" link, add `ConsentNotice` only if TEL-018 is triggered.
- **onboarding-and-import:** rename the §6.9 funnel events to the catalogue names (Appendix C) and add `via`, `format` and `rows_bucket` properties. ONB-004 activation and the vision definition differ (TEL-OQ-03).
- **rental-golden-path / evidence-video-ai:** emit `custody_event_recorded` with `direction`, `method`, `scan_ok`, `evidence_ok`, `ack_ok`, `eligible`, `verified` and a `ref`; emit `custody_event_corrected` when a manual custody correction or import revert voids it.
- **smart-actions / extensions / rental-finance:** emit `action_completed`, `extension_applied`, `payment_recorded` as in Appendix A.
- **workspace-and-team:** emit `workspace_created` with the signup source, fleet-size band, current tool and locale (from the signup flow); `member_invited`, `member_joined`.
- **commands-and-sync:** register the two path notes above and list the telemetry limits (TEL-011) in the rate-limit catalogue.
- **app-shell:** the generated usage-data page link in Settings → Privacy (v1.x), and the `telemetry.track` batching hook in the SDK (`packages/sdk`), so UI code never calls `fetch` itself.
- **mobile-release-and-versioning (REL):** the Play Data safety form must reflect TEL-004/TEL-038.
- **_vocabulary.md:** add the values below.

| Entity | Values |
|---|---|
| `event.class` | `site` · `product` |
| `event.source` | `server` · `client` · `site` |
| `event.prop_type` | `enum` · `bool` · `count` · `bucket` · `seconds_bucket` · `ref` |
| `analytics.reject_reason` | `unknown_event` · `bad_property` · `demo_org` · `excluded_org` · `rate_limited` · `opted_out` · `bot` |
| `metric.id` | `M01` … `M10` (Section 4.9) |
| `metric.status` | `final` · `maturing` · `provisional` |
| `metric.period_kind` | `month` · `week` |
| `tel.consent_mode` | `none_needed` · `opt_in` |
| `tool.id` | `t1_labels` · `t2_roi` · `t3_quote` · `t4_sheet` · `t5_checklist` |
| `signup.current_tool` | `excel` · `paper` · `tally` · `other_software` · `nothing` |
| `fleet_size_band` | WSP-057's `org.fleet_size_band`: `up_to_50` · `51_150` · `151_250` · `251_500` · `over_500` (amended 2026-12-01, integration) |
| `signup.start_choice` | WSP-058's values: `my_file` · `sample_data` · `one_laptop` (amended 2026-12-01, integration; `tool_data` dropped, the `tool` property says which tool's data was staged) |
| `signup.src` | MKT-050's list: `direct` · `search` · `community` · `outreach` · `referral` · `partner` · `tool:<tool.id>` · `campaign:<slug>` · `unknown` (amended 2026-12-01, integration) |
| Buckets | Defined in [Appendix B](#appendix-b-bucket-and-enum-definitions) |

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites and the operator console shell of [platform-admin-and-support](../platform-admin-and-support/spec.md). **No unmapped custom UI.** Platform codes: **W** web, **P** public site. S01 to S04 are founder-only pages under Console → Metrics. They have no mobile version.

### 6.1 Screen inventory

| Screen ID | Name | Platform | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| TEL-S01 | Metrics | W | Console → Metrics | operator | Open a metric's org view | Console home | TEL-021…TEL-029 |
| TEL-S02 | Funnel | W | Console → Metrics → Funnel | operator | Change month or source | S01 | TEL-032, TEL-019 |
| TEL-S03 | Orgs by month | W | Console → Metrics → Orgs | operator | Open org detail (ADM-S03) | S01 | TEL-030 |
| TEL-S04 | Event health | W | Console → Metrics → Event health | operator | Open an event's definition | S01 | TEL-012, TEL-013 |
| TEL-S05 | What usage data we collect | P | `<domain>/privacy/usage-data`, footer "How we count visits" | anyone | Read | Site footer; privacy notice; Settings → Privacy (v1.x) | TEL-017, TEL-037 |

### 6.2 Per-screen spec

#### TEL-S01 Metrics
- **Purpose:** is the product working, and is the business growing. (Platform equivalent of "what changed".)
- **Content priority:** 1 north star `MetricTile` with status; 2 the five supporting tiles (activation, weekly active orgs, verified handover rate, trial to paid, churn) and MRR; 3 gate strip: G2 thresholds with met or not yet; 4 month picker and "definition version" line; 5 diagnostics (support contact rate, setup complete).
- **Layout:** web: a grid of tiles, 3 across on xl.
- **Actions:** primary: "Orgs for this month" (S03). Secondary: "Download aggregates (CSV)". No edit.
- **Data:** `metrics.get`, `metrics.exportAggregates`.

```
Web TEL-S01
┌ Console / Metrics ───────────────────  Month [ Dec 2026 v ]  v3 ┐
│ North star: verified events per active org                      │
│  41   (1,230 / 30 orgs)   ● Provisional until 30 Jan            │
│ ┌ Activation ───┐ ┌ Weekly active orgs ┐ ┌ Verified handovers ┐│
│ │ 38%  (8 / 21) │ │ 14 of 27 (52%)     │ │ 91% (410 / 450)    ││
│ │ ● Maturing    │ │ ● Final            │ │ ● Final            ││
│ └───────────────┘ └────────────────────┘ └────────────────────┘│
│ ┌ Trial to paid ┐ ┌ Churn (logo) ──────┐ ┌ MRR (ex-GST) ──────┐│
│ │ 3 of 9        │ │ 0 of 4 paying      │ │ ₹ 9,596            ││
│ │ Too few orgs  │ │ Too few orgs       │ │ 6 paying orgs      ││
│ └───────────────┘ └────────────────────┘ └────────────────────┘│
│ G2 gate: activation ≥ 40% ✗ · verified ≥ 90% ✔ · trial→paid …  │
│ [ Orgs for this month ]          [ Download aggregates (CSV) ]  │
└─────────────────────────────────────────────────────────────────┘
```

#### TEL-S02 Funnel
- **Purpose:** where do people drop out, by source.
- **Content priority:** 1 `FunnelBar` F1 to F9 with counts and conversion, 2 assumed rate beside measured, 3 filters (month, source, tool), 4 the note "Stages before signup count events, not people".
- **Actions:** primary: change filters. Secondary: CSV.
- **Data:** `metrics.funnel.get`.

```
Web TEL-S02
┌ Funnel · Dec 2026 · All sources ──────────────────────────────┐
│ F1 Visits (events)        2,410                               │
│ F2 Tool use                 310    13% of F1                  │
│ F3 Intent                    96                               │
│ F4 Signup started            71    2.9% of F1  (assumed 3%)   │
│ F5 Verified                  58                               │
│ F6 Workspace                 52                               │
│ F7 Assets in                 31                               │
│ F8 Activated                 18    35% of F6   (assumed 35%)  │
│ F9 Paid                       5    28% of F8   (assumed 30%)  │
│ Stages before signup count events, not people.                │
└───────────────────────────────────────────────────────────────┘
```

#### TEL-S03 Orgs by month
- **Purpose:** which orgs are doing well or going quiet. (Counts only, no business data.)
- **Content priority:** 1 table; columns: org ref, plan state, north-star events, verified rate, activated (Y/N/maturing), last real activity, support contacts; 2 sort by last real activity oldest first; 3 filter by plan state.
- **Actions:** primary: open org (ADM-S03).
- **Data:** `metrics.orgMonth.get`.

```
Web TEL-S03
┌ Orgs · Dec 2026 ───────────────────────────────────────────────┐
│ Org ref   State   Events  Verified  Activated  Last active  Help│
│ ORG-4PX1  ● Trial     0     —       No         12 Dec        1  │
│ ORG-7K3Q  ● Trial    64    94%      Yes        Today         0  │
│ ORG-2M9B  ● Active  212    91%      Yes        Today         0  │
└────────────────────────────────────────────────────────────────┘
```

#### TEL-S04 Event health
- **Purpose:** is the collection itself trustworthy.
- **Content priority:** 1 accepted and rejected per day by reason (table, last 14 days), 2 catalogue table (name, class, source, owner spec, version, tag, last seen), 3 events never seen in 30 days.
- **Actions:** primary: none; reading. Secondary: open the definition in Appendix A (link).
- **Data:** `metrics.eventHealth.get`.

```
Web TEL-S04
┌ Event health · last 14 days ───────────────────────────────────┐
│ Reason            Today   7-day   14-day                       │
│ unknown_event        0       2        2                        │
│ bad_property         1       9       15                        │
│ demo_org            48     310      620                        │
│ rate_limited         0       0        0                        │
│ Event                 Class    Source  Ver  Last seen          │
│ custody_event_recorded product server  2    Today              │
│ tool_started          site     site    1    Today              │
└────────────────────────────────────────────────────────────────┘
```

#### TEL-S05 What usage data we collect (public)
- **Purpose:** tell anyone, in plain words, what is counted and what is not.
- **Content priority:** 1 one-paragraph summary ("We count what happens, not who did it."), 2 what we never collect (list), 3 how a visit is counted (no cookie; a flag in your tab), 4 the event table generated from the registry, 5 how to opt out (send `Sec-GPC` or `DNT`), 6 contact.
- **Layout:** public-site shell, single column.

```
Public TEL-S05
┌ What usage data we collect ─────────────────────────────────┐
│ We count what happens in Gearlivo, not who did it.          │
│ We never collect: names, emails, phone numbers, serials,    │
│ file contents, amounts, your IP address.                    │
│ On this site: no cookies. A flag in your tab marks the      │
│ first page of a visit and goes when you close the tab.      │
│ Turn on Global Privacy Control and we count nothing.        │
│ Event            When it happens          What it carries   │
│ tool_started   first valid input in a tool   tool name only │
└─────────────────────────────────────────────────────────────┘
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Metric tiles (S01) | Card | n/a | `MetricTile` (new) | Value, num/den, status, version |
| Funnel (S02) | Card list + table | n/a | `FunnelBar` (new) | Has a table alternative |
| Org table (S03), health tables (S04) | Table via TanStack Table (manual) | n/a | `DataTable` | Server paging |
| Month and source pickers | Select | n/a | none | |
| Status of a metric | Badge | n/a | `StateBadge` (`metric.status`) | Icon + text |
| Page header | Card header | n/a | `RecordHeader` | |
| Empty / error / loading / stale | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `StaleLabel` | n/a | as listed | |
| Usage-data page (S05) | Static page | n/a | MKT `MarketingShell` | Generated from registry |

Coverage: TEL-S01…S05 are all mapped above.

### 6.4 States matrix

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TEL-S01 | `LoadingSkeleton` tiles | `tel.s01.empty` | n/a | tiles | `StaleLabel` "computed at" | n/a (web, needs connection) | n/a | n/a | n/a | `FORBIDDEN` → `cmd.error.forbidden` | n/a | whole Metrics area hidden from non-operators | CSV disabled while a month has no rows: `tel.s01.noRows` | `ErrorState` + retry |
| TEL-S02 | skeleton | `tel.s02.empty` | `tel.s02.noMatch` | bars | "computed at" | n/a | n/a | n/a | n/a | `FORBIDDEN` | n/a | hidden | n/a | `ErrorState` |
| TEL-S03 | skeleton | `tel.s03.empty` | `tel.s03.noMatch` | table | "computed at" | n/a | n/a | n/a | n/a | `FORBIDDEN` | n/a | hidden | n/a | `ErrorState` |
| TEL-S04 | skeleton | `tel.s04.empty` | n/a | tables | "as of" | n/a | n/a | n/a | n/a | `FORBIDDEN` | n/a | hidden | n/a | `ErrorState` |
| TEL-S05 | static | n/a | n/a | page | n/a | browser behaviour | n/a | n/a | n/a | n/a | n/a | n/a | n/a | static 404 / 500 |

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `tel.s01.empty` | No metrics yet. They appear after the first month closes. | S01 first run | 70 | none |
| `tel.s01.noRows` | Nothing to download for this month. | S01 | 50 | none |
| `tel.s01.ratio` | {num} of {den} | Tile detail | 30 | `num`, `den` |
| `tel.s01.tooFew` | Too few orgs to read as a rate | Denominator under 10 (TEL-029) | 50 | none |
| `tel.s01.provisional` | Provisional until {date} | `StateBadge` `metricStatus` | 40 | `date` |
| `tel.s01.maturing` | Maturing: not every org has finished its window | Status chip | 60 | none |
| `tel.s01.version` | Definition v{version} | Header | 30 | `version` |
| `tel.s02.empty` | No funnel data for this month. | S02 | 40 | none |
| `tel.s02.noMatch` | No data for this source. | S02 | 40 | none |
| `tel.s02.eventsNote` | Stages before signup count events, not people. | S02 | 60 | none |
| `tel.s02.assumed` | Assumed {pct}% | Beside measured rate | 30 | `pct` |
| `tel.s03.empty` | No orgs in this month. | S03 | 40 | none |
| `tel.s03.noMatch` | No org matches this filter. | S03 | 40 | none |
| `tel.s04.empty` | No events received yet. | S04 | 40 | none |
| `tel.s05.title` | What usage data we collect | S05 | 40 | none |
| `tel.s05.summary` | We count what happens in Gearlivo, not who did it. | S05 | 70 | none |
| `tel.s05.never` | We never collect names, emails, phone numbers, serial numbers, file contents, amounts or your IP address. | S05 | 120 | none |
| `tel.s05.visit` | On this site we use no cookies. A flag in your browser tab marks the first page of a visit and disappears when you close the tab. | S05 | 150 | none |
| `tel.s05.optOut` | If your browser sends Global Privacy Control, we count nothing from your visit. | S05 | 100 | none |
| `tel.footer.link` | How we count visits | Site footer | 25 | none |

Rules: sentence case; state only verified facts; no string concatenation; plan for 40% text expansion (Hindi). Public-page copy is human-reviewed per locale before it is published in that locale.

### 6.6 Accessibility checklist

For each screen TEL-S01…S05:
- [ ] Focus order is defined (filters, then tiles or tables, then actions).
- [ ] Every action is reachable by keyboard (web).
- [ ] Accessible names: `aria-*` on tiles ("North star: 41, provisional until 30 January") and on `FunnelBar` (a table alternative is announced).
- [ ] Status changes (month changed, data refreshed) are announced in a polite live region.
- [ ] Touch targets: not applicable (no mobile); ≥ 24px on web, 44px for primary actions.
- [ ] Colours come from tokens only; contrast passes.
- [ ] State is never shown by colour alone (`StateBadge` `metricStatus` has icon + text; target met or not shown as "met" / "not yet" words).
- [ ] Reduced motion is respected.
- [ ] Text scales to 200% without clipping.
- [ ] Errors are associated with their fields.
- [ ] Scanning has a manual alternative: not applicable.
- [ ] A signature has a typed-name alternative: not applicable.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| TEL-S01 | 3 tiles across | 2 across | 2 across | 1 across | n/a | n/a | n/a |
| TEL-S02 | bars with rates | same | rates below bars | stacked table | n/a | n/a | n/a |
| TEL-S03 | full table | full table | hide Help column | stacked rows | n/a | n/a | n/a |
| TEL-S04 | two tables side by side | stacked | stacked | stacked | n/a | n/a | n/a |
| TEL-S05 | 720px column | same | same | full width | n/a | n/a | n/a |

### 6.8 Offline and permission variants

S01 to S04 are operator pages. Tenant roles never see them: `hidden`.

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| TEL-S01 | no | all | hidden | hidden | hidden | hidden |
| TEL-S02 | no | all | hidden | hidden | hidden | hidden |
| TEL-S03 | no | all | hidden | hidden | hidden | hidden |
| TEL-S04 | no | all | hidden | hidden | hidden | hidden |
| TEL-S05 | no (public) | n/a | full | full | full | full |

### 6.9 Instrumentation

This spec defines the instrumentation of the whole product (Appendix A). Its own dashboard is not instrumented: operator console views are not product telemetry and write to the platform audit log (ADM-005).

## 7. Acceptance tests

Tools: Vitest, Testcontainers (Postgres with roles `app_user`, `platform_ops`, `migrator`), Playwright (web), Maestro (mobile), axe (a11y).

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| TLT-001 | unit | **Given** the lockfiles, the web and mobile bundles, the CSP and the link-page headers **when** the checker runs **then** no analytics dependency or third-party analytics origin exists and `connect-src` lists only Gearlivo origins. **Given** a PR adding `@analytics/*` **then** CI fails. | TEL-001 |
| TLT-002 | unit | **Given** the registry **when** a producer sends `foo_bar` **then** nothing is stored and `unknown_event` is counted. **Given** the registry **then** every entry has name, class, schema, when, source, owner, purpose, version and tag. | TEL-002, TEL-013 |
| TLT-003 | unit | **Given** event schemas **when** an event has an 11th property, a 2 KB body, a free string, an out-of-range count or an unknown bucket **then** the event is rejected whole as `bad_property`. **Then** the type system has no free-text type. | TEL-003 |
| TLT-004 | e2e-web | **Given** canary values (name `ZZ Canary`, email `zz@canary.test`, phone, serial `SN-ZZ-0001`, asset tag, file name, search query, address, amount `987654`) entered in every form, import, search and rental flow in web and mobile **when** the flows finish **then** a search over every column of `analytics.*` finds none of them, and no IP or user-agent string is in `analytics.site_event`. | TEL-004, TEL-015 |
| TLT-005 | integration | **Given** org A's session **when** it sends an event whose payload names org B, or a batch with `org_id` set **then** the stored row has org A and the extra field is a `bad_property` rejection. **Given** a direct insert as `app_user` with `org_id` of B **then** the row-level policy blocks it. | TEL-006 |
| TLT-006 | integration | **Given** rows for orgs A and B **when** `app_user` for A runs `SELECT`, `UPDATE`, `DELETE` on `analytics.event` and `analytics.metric_snapshot` **then** each fails with permission denied; `INSERT` for A succeeds. **When** `platform_ops` reads **then** it sees all rows but cannot `UPDATE` or `DELETE` events. **Then** neither role has `BYPASSRLS`. | TEL-006 |
| TLT-007 | unit | **Given** the event shapes **when** each is checked **then** none has a user id, session id or device id property; `actor_role` is the only person-related property and only takes the four role values. | TEL-005 |
| TLT-008 | integration | **Given** a demo org **when** it imports, hands over and reserves **then** no event is stored, rejections `demo_org` are counted, and `demo_created` and `demo_removed` are stored. **Given** an org marked `exclude_from_metrics` **then** the same, with `excluded_org`. | TEL-007 |
| TLT-009 | integration | **Given** the migration **when** the tables are listed **then** `analytics.event` is partitioned by month, `analytics.site_event` exists, neither is `platform.audit_log` or `command_log`. **Given** the analytics insert is forced to fail **when** a handover is committed **then** the handover commits. | TEL-008 |
| TLT-010 | integration | **Given** `custody_event_recorded` **when** the handover transaction commits **then** one outbox row exists in the same transaction; **when** the transaction rolls back **then** none. **Given** the relay runs twice for one outbox row **then** one event row exists. | TEL-009 |
| TLT-011 | e2e-mobile | **Given** a device offline for 3 hours **when** the user works **then** at most 200 client events are buffered, nothing syncs through PowerSync, no screen shows an error, and on reconnect batches of at most 50 are sent. **Given** events older than 24 hours **then** they are dropped. | TEL-010 |
| TLT-012 | integration | **Given** an org **when** 700 events are sent in a minute **then** 600 are stored and 100 counted `rate_limited`. **Given** a batch of 51 events or 40 KB **then** it is rejected `VALIDATION_FAILED`. **Given** the site route flooded from one source **then** excess is dropped and no address is written to disk or database. | TEL-011 |
| TLT-013 | integration | **Given** a mix of accepted and rejected events **when** the health read runs **then** daily counts per event name and reason are correct and no rejected payload is stored anywhere. | TEL-012 |
| TLT-014 | unit | **Given** a schema version 2 of `import_committed` **when** the monthly queries run on rows of versions 1 and 2 **then** both count. **Given** an event with no purpose **when** the registry is validated **then** it fails. | TEL-013 |
| TLT-015 | unit | **Given** the source tree and Appendix A **when** the checker runs **then** every emitted event name is in the registry, and the registry equals the catalogue in this spec (51 events). A mismatch fails the build. | TEL-014 |
| TLT-016 | e2e-web | **Given** the public site **when** pages load and tools run **then** no cookie is set or read, no local-storage key is written, one session-storage flag exists, and the request to the event route has no identifier header. The route answers `204` for valid, invalid and rate-limited bodies alike. | TEL-015 |
| TLT-017 | integration | **Given** a request with `Sec-GPC: 1`, and another with `DNT: 1`, **when** the site route receives events **then** nothing is stored and `opted_out` is counted. | TEL-016 |
| TLT-018 | e2e-web | **Given** consent mode `none_needed` **when** the site loads **then** no banner shows and the footer shows "How we count visits" linking to S05. **Given** the usage-data page **then** it lists the site events from the registry. | TEL-017, TEL-037 |
| TLT-019 | review | **Given** any change that adds a persistent identifier, a third-party script or a cross-visit join **when** it is proposed **then** the PR must include the opt-in banner with equal Accept and Reject, a test that nothing fires before the choice, and a recorded notice version. Verified by the PR checklist. (No v1 feature triggers it.) | TEL-018 |
| TLT-020 | integration | **Given** `?src=newsletter-x` (not registered) **when** the page loads **then** the event has `src` `unknown` (amended 2026-12-01, integration). **Given** `src=community` and tool `t4_sheet` through signup **then** `workspace_created` carries both, its `src` equals the org's stored `signup_source`, its `fleet_size` and `start_choice` are WSP-057 and WSP-058 values, and no site event shares an identifier with it. | TEL-019 |
| TLT-021 | e2e-web | **Given** tool T1 **when** the user enters 240 units, downloads the PDF, and clicks Continue **then** exactly one `tool_started`, one `tool_result_downloaded` (size bucket `100_299`, format `pdf`) and one `tool_handoff_clicked` are sent; none contains a unit, tag or serial. **Given** the event route is down **then** the download still works. | TEL-020 |
| TLT-022 | unit | **Given** the metric definitions in §4.9 **when** the dashboard model is built **then** each value has numerator, denominator, window, exclusions and definition version. **Given** a code change to a definition without a version bump **then** the check fails. | TEL-021 |
| TLT-023 | unit | **Given** an event at 23:50 IST on 31 Oct (18:20 UTC) **when** monthly buckets are computed **then** it falls in October. **Given** an activation cohort with an org 5 days old **then** the metric is `maturing`. **Given** a north-star month 10 days after its end **then** it is `provisional`. | TEL-022 |
| TLT-024 | integration | **Given** a fixed fixture of events **when** the monthly job runs twice for the same period and version **then** one snapshot set exists with the same values. **Given** a new version **then** a new set exists and the old set is kept. | TEL-023 |
| TLT-025 | integration | **Given** fixtures: 1,000 verified custody events, 20 corrected within 30 days by `ref`, 30 `opening_balance` handovers, 50 inspections, 100 verified actions, 10 active orgs **when** M01 runs **then** value = (1,000 − 20 + 50 + 100) ÷ 10 = 113, opening handovers are excluded, a correction on day 31 is not subtracted, and demo orgs are absent. | TEL-024 |
| TLT-026 | integration | **Given** 5 new orgs: A (assets and a scan handover on day 3), B (assets, only `opening_balance`), C (assets, no handover), D (handover on day 15), E (demo) **when** M02 runs **then** activation is 1 of 4 (A only), E is excluded, and "setup complete" is reported separately. | TEL-025 |
| TLT-027 | integration | **Given** orgs with plan states and events on a 7-day window **when** M03 runs **then** the numerator counts orgs with a `real_activity` event, the denominator only `trial`, `active` and `past_due` orgs, and a suspended org is out of the denominator. | TEL-026 |
| TLT-028 | integration | **Given** 450 eligible and 410 verified custody events plus 30 opening handovers **when** M04 runs **then** the value is 410 ÷ 450 and opening handovers are not in either count. | TEL-027, TEL-040 |
| TLT-029 | integration | **Given** SUB fixtures **when** M05, M06, M07 run **then**: with 9 trials of which 3 move to a paid plan inside the window and 1 of those is complimentary, M05 = 2 of 9; with 4 paying orgs at month start of which 1 cancels, M06 = 1 of 4; with one annual plan of ₹14,988, two monthly plans of ₹1,499, one complimentary Growth org, one Setup Pack of ₹6,999, GST and a gateway fee, M07 = ₹1,249 + ₹1,499 + ₹1,499 = ₹4,247 ex-GST. The values equal a query on the SUB records, not on events. | TEL-028 |
| TLT-030 | e2e-web | **Given** a ratio with denominator 4 **when** S01 renders **then** it shows "3 of 4" and "Too few orgs to read as a rate", not a hidden or bare percentage. | TEL-029 |
| TLT-031 | integration | **Given** two months of fixtures **when** the job runs **then** `metric_snapshot` has one row per org per month for north star, activation status, weekly activity, verified rate and last activity, and S03 shows them. | TEL-030 |
| TLT-032 | integration | **Given** an owner, an operations user and a signed-in operator without `platform.metrics.read` **when** each calls `metrics.get` **then** `FORBIDDEN` and an audit entry. **Given** an operator with the key **then** data returns. | TEL-031 |
| TLT-033 | e2e-web | **Given** fixtures for a month **when** S02 renders **then** nine stages show with counts, conversion to the next stage and the assumed rates, and stages F1 to F5 are labelled "events". | TEL-032 |
| TLT-034 | integration | **Given** the API route table and SDK exports **when** inspected **then** no route returns row-level events, and `metrics.exportAggregates` returns only metric and funnel rows. | TEL-033 |
| TLT-035 | integration | **Given** the `insights-and-analytics` code and tenant roles **when** a dependency and grant scan runs **then** nothing in INS imports `analytics`, no tenant role has a grant on `analytics.*`, and no operator-visible screen, export or notice contains a telemetry value. | TEL-034 |
| TLT-036 | integration | **Given** event partitions aged 12, 13 and 14 months **when** the retention job runs **then** the 14-month partition is dropped, the 13-month partition is kept until its month is over, and platform snapshots are untouched. | TEL-035 |
| TLT-037 | integration | **Given** org A closed with deletion due **when** `analytics.purgeOrg(A)` runs **then** A's events and per-org snapshots are gone, org B's are untouched, platform-level snapshots keep their values, and the platform audit log holds counts only. | TEL-036 |
| TLT-038 | unit | **Given** the registry **when** the usage-data page is generated **then** it lists every event, its trigger and its properties, and a change in the registry changes the page in the same build. | TEL-037 |
| TLT-039 | review | **Given** the legal review checklist **when** the founder signs it **then** it covers the no-banner stance, notice wording, DPA coverage and Play Data safety answers, and is recorded before the first public site event or first paying org. Verified by review. | TEL-038 |
| TLT-040 | review | **Given** a PR adding an event **when** reviewed **then** it adds the Appendix A row and registry entry with purpose and PII review, and events from other specs' §6.9 not listed in Appendix C are not emitted. | TEL-039 |
| TLT-041 | integration | **Given** the owning specs' flows **when** a scan handover with photos and a typed name is recorded **then** `custody_event_recorded` has `scan_ok`, `evidence_ok`, `ack_ok` true, `verified` true, `eligible` true and a `ref`; **when** a manual handover with a reason **then** `scan_ok` is false and `verified` is false; **when** an opening handover **then** `eligible` is false. | TEL-040 |
| TLT-042 | integration | **Given** a handover event that is later reversed by a manual custody correction **when** `custody_event_corrected` carries its `ref` **then** M01 drops it within 30 days. | TEL-024, TEL-040 |
| TLT-043 | integration | **Given** org A and org B **when** org A's session sends an event batch and `platform_ops` runs M01 **then** each org's snapshot row uses only its own events, and a support session for org A (ADM) produces no event for org B. | TEL-006, TEL-030 |
| TLT-044 | integration | **Given** a revoked permission (a member removed from the org) with a queued client batch **when** it uploads **then** the server rejects it `UNAUTHENTICATED` or `FORBIDDEN` and stores nothing. | TEL-006, TEL-010 |
| TLT-045 | a11y | **Given** TEL-S01…S05 **when** axe runs and text is scaled to 200% **then** no violations and no clipped text; `MetricTile` is read as one sentence; `FunnelBar` offers the table alternative. | TEL-021, TEL-032 |
| TLT-046 | e2e-web | **Given** the UI states in §6.4 **when** each is forced (loading, empty, filtered, error, forbidden) **then** the copy key or behaviour in the matrix appears for S01…S04. | TEL-031 |

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| TEL-OQ-01 | First-party Postgres events, or a hosted analytics tool | **First-party** (cto-review §7 #10). A hosted tool needs an ADR, a data-processing review and a banner (TEL-018) | |
| TEL-OQ-02 | Can an org owner opt their org out of product events? | **No org-level opt-out in v1**: events carry no personal data and are disclosed (TEL-037). Add an owner toggle for client-side UI events if the DPA review (LGL) asks | |
| TEL-OQ-03 | Visitor consent under DPDP, and the activation definition. (a) Is the no-banner mode `none_needed` acceptable with no identifier stored? (b) ONB-004 says activated = assets + first rental; product-vision §8.3 says = assets + first handover not `opening_balance` within 14 days | (a) Yes, pending a written legal review (TEL-038). Mode `opt_in` is reserved (TEL-018). (b) Use the vision definition for M02 and report ONB-004 as "setup complete" beside it | |
| TEL-OQ-04 | Which corrections subtract from the north star? The vision lists reversals with an error reason, manual custody corrections and import reverts | In v1 only `manual_custody_correction` and `import_revert` subtract (they have a `ref`). Money reversals are reported on a diagnostic line until a rule ties a reversal to a lifecycle event | |
| TEL-OQ-05 | Retention: raw events 13 months; per-org snapshots while the org exists plus the deletion window | As written (TEL-035). LGL decides the numbers | |
| TEL-OQ-06 | `analytics.site_event` has no `org_id`, but the migration rule requires `org_id` on new tables | Allow it by exception, recorded in the platform-access ADR. The table has RLS on, an insert-only policy for `app_user` and a read policy for `platform_ops` | |
| TEL-OQ-07 | How are the founder's own test orgs and pilot orgs kept out of the metrics? | An `exclude_from_metrics` flag on the org, set by the runbook in v1 and from the console in v1.x. Pilot orgs that are real count | |
| TEL-OQ-08 | Trial to paid after a trial extension: count paid inside the extended window, or inside 30 days only | Inside trial length plus extension days (M05). Report the 30-day figure beside it | |
| TEL-OQ-09 | Should the founder see per-org activity (S03)? It is usage telemetry about a named org | **Yes**, counts only, disclosed in the privacy notice and the DPA (LGL). It is how he decides whom to help; no business data appears | |
| TEL-OQ-10 | Does collecting `locale`, `fleet_size_band` and `current_tool` at signup need an extra notice line? | Yes, in the signup notice (WSP-006, LGL). They are business answers, not personal data | |
| TEL-OQ-11 | Play Data safety form: how does in-app event collection have to be declared | Declare it per the Play Console Help guidance at release (REL). Not verified here: check the current form before the closed test | |
| TEL-OQ-12 | G2 thresholds on the dashboard: show as configuration or hide | Show as configuration beside values (S01), never inside definitions | |

## 9. Traceability

All 40 requirements (TEL-001…040) are proven by at least one test (TLT-001…046); TEL-018 and TEL-038 are *verified by review* (TLT-019, TLT-039), and TEL-039 by PR review (TLT-040). Every test proves at least one requirement. Every screen (TEL-S01…S05) appears in §6.3 (rows and coverage line), §6.4, §6.6 (as "each screen TEL-S01…S05"), §6.7 and §6.8.

Counts: 40 requirements (all `v1`; 6 of the 51 events and 3 of the 10 metrics are `v1.x`), 46 tests, 5 screens, 12 open questions, 9 commands and reads, 0 new error codes, 1 permission key, 51 events.

## Appendix A: Event catalogue

**Sources:** `server` = emitted from a committed domain fact through the outbox (TEL-009); `client` = sent by the web or mobile client (TEL-010); `site` = sent by the public site (TEL-015). **Class:** `site` events have no org; `product` events carry the org id (TEL-006). `actor_role` is optional on product events and omitted below.

**Property type key:** `e` enum · `b` bool · `n` count · `bk` bucket · `s` seconds bucket · `ref` record id (only where listed). Buckets and enums are defined in [Appendix B](#appendix-b-bucket-and-enum-definitions).

### A.1 Anonymous site events (11)

| ID | Event | Fires when | Properties | Source | Owner spec | Purpose | Tag |
|---|---|---|---|---|---|---|---|
| E01 | `site_page_viewed` | A public page loads | `page_group` e (landing, pricing, feature, help, tool, demo, legal, start), `locale` e, `src` e, `first_in_tab` b | site | MKT | F1 visits | v1 |
| E02 | `site_cta_clicked` | A registered call to action is clicked | `cta` e (start_trial, see_pricing, try_demo, continue_in_gearlivo, order_kit, whatsapp, call), `page_group` e, `src` e | site | MKT | F3 intent | v1 |
| E03 | `demo_step_viewed` | A step of the interactive walkthrough is shown | `step` n (1–12), `locale` e | site | MKT | Demo engagement (BIZ-02) | v1.x |
| E04 | `demo_video_played` | The walkthrough video reaches a quarter mark | `quarter` e (25, 50, 75, 100) | site | MKT | Demo engagement at M1 | v1 |
| E05 | `tool_started` | First valid input in a free tool, once per tab per tool | `tool` e, `first_in_tab` b | site | MKT | F2 tool use | v1 |
| E06 | `tool_result_downloaded` | The tool's file has been produced and offered | `tool` e, `size` bk (units), `format` e (pdf, csv, xlsx) | site | MKT | Tool value | v1 |
| E07 | `tool_handoff_clicked` | "Continue in Gearlivo" is clicked | `tool` e | site | MKT | F3 intent | v1 |
| E08 | `lead_captured` | The optional form after a result is submitted | `source` e (tool id or page group), `purposes` n (0–2), `fleet_size` e | site | MKT | Lead volume (no contact data in the event) | v1 |
| E09 | `kit_order_submitted` | A label-kit order form is submitted | `size` e (300, 1000) | site | MKT | Service demand (BIZ-28) | v1 |
| E10 | `signup_started` | A sign-in code is requested on the start page | `src` e, `tool` e (a tool id or `none`) | site | workspace-and-team | F4 | v1 |
| E11 | `signup_verified` | The code is verified, before a workspace exists | `src` e, `tool` e | site | workspace-and-team | F5 | v1 |

### A.2 Product events (40)

| ID | Event | Fires when | Properties | Source | Owner spec | Purpose | Tag |
|---|---|---|---|---|---|---|---|
| E12 | `workspace_created` | WSP-006 commits | `src` e, `tool` e, `fleet_size` e, `current_tool` e, `locale` e, `start_choice` e | server | workspace-and-team | F6; cohorts for M02, M05 | v1 |
| E13 | `trial_started` | SUB starts a trial | `trial_days` n (≤ 60) | server | SUB | M05 cohort | v1 |
| E14 | `onboarding_item_done` | A checklist item turns done (ONB-001) | `item` e (`onboarding.item`), `since_signup` s | server | onboarding-and-import | Setup funnel | v1 |
| E15 | `workspace_activated` | ONB-004 marks the org activated, once | `since_signup` s | server | onboarding-and-import | "Setup complete" beside M02 | v1 |
| E16 | `demo_created` | A demo org is created | none | server | onboarding-and-import | Demo use (exempt from TEL-007) | v1 |
| E17 | `demo_removed` | A demo org is removed | none | server | onboarding-and-import | Demo use (exempt) | v1 |
| E18 | `import_uploaded` | `import.upload` succeeds | `kind` e (`import.kind`), `rows` bk, `format` e (csv, xlsx), `via` e (manual, tool_handoff, support) | server | onboarding-and-import | F7 | v1 |
| E19 | `import_validated` | `import.validate` finishes | `errors` bk, `duplicates_decided` b | server | onboarding-and-import | Import friction | v1 |
| E20 | `import_committed` | `import.commit` succeeds | `kind` e, `rows` bk, `duration` s, `via` e | server | onboarding-and-import | F7; M02 | v1 |
| E21 | `import_failed` | An import ends `failed` | `reason` e (error code) | server | onboarding-and-import | Import friction | v1 |
| E22 | `import_reverted` | `import.revert` succeeds | `kind` e | server | onboarding-and-import | Quality; M01 corrections | v1 |
| E23 | `assets_added` | One command adds one or more assets | `count` bk, `via` e (manual, import, label_bind) | server | asset-catalog | F7; M02 | v1 |
| E24 | `labels_generated` | A label PDF is produced in the app | `count` bk, `layout` e (a4_24, single_50x25) | server | asset-catalog | Activation step | v1 |
| E25 | `rental_reserved` | `rental.reserve` succeeds | `lines` bk, `days` bk, `via` e (web, quick_start, mobile) | server | rental-golden-path | M03 activity | v1 |
| E26 | `reserve_conflict` | `RESERVATION_CONFLICT` is returned | `alternative_chosen` b | server | rental-golden-path | Product friction | v1 |
| E27 | `custody_event_recorded` | A dispatch or return custody fact is committed | `direction` e (dispatch, return), `method` e (movement method), `scan_ok` b, `evidence_ok` b, `ack_ok` b, `eligible` b, `verified` b, `ref` ref | server | rental-golden-path | M01, M02, M03, M04 | v1 |
| E28 | `custody_event_corrected` | A manual custody correction or import revert voids a recorded custody, inspection or action event | `kind` e (manual_custody_correction, import_revert), `age` bk (days), `ref` ref | server | rental-golden-path | M01 exclusion | v1 |
| E29 | `inspection_recorded` | An inspection outcome is committed | `outcome` e (pass, fail), `ref` ref | server | rental-golden-path | M01, M03 | v1 |
| E30 | `action_completed` | A Smart Action reaches `completed` | `type` e (`action.type`), `verified` b, `origin` e (`action.origin`), `ref` ref | server | smart-actions | M01, M03 | v1 |
| E31 | `extension_applied` | An approved date change takes effect | `direction` e (extended, shortened) | server | extensions | M03 | v1 |
| E32 | `swap_closed` | A swap closes | `progress` e (`swap.progress`) | server | service-and-replacement | M01, M03 | v1.x |
| E33 | `payment_recorded` | A payment is recorded | `method` e (`payment.method`) | server | rental-finance | M03 | v1 |
| E34 | `member_invited` | An invite is sent | `role` e | server | workspace-and-team | Team adoption | v1 |
| E35 | `member_joined` | An invite is accepted | `role` e | server | workspace-and-team | Team adoption | v1 |
| E36 | `link_issued` | A secure link is issued | `purpose` e (`link.purpose`) | server | secure-links | Link adoption | v1.x |
| E37 | `action_approved` | An action moves to `approved` | `type` e | server | smart-actions | M09 | v1.x |
| E38 | `help_article_opened` | A `HelpLink` or help list item is opened in the app | `article` e (registry id), `from` e (help_menu, empty_state, checklist, error) | client | platform-admin-and-support | Help usefulness | v1 |
| E39 | `support_contact_used` | Call, WhatsApp or Copy diagnostics is chosen | `channel` e (call, whatsapp, diagnostics), `from` e | client | platform-admin-and-support | M10 | v1 |
| E40 | `support_grant_changed` | A support grant is created, revoked or expires | `action` e (created, revoked, expired), `scope` e, `duration` e | server | platform-admin-and-support | Support load | v1 |
| E41 | `service_order_state_changed` | A service order changes state | `kind` e, `to_state` e | server | platform-admin-and-support | Service demand and delivery | v1 |
| E42 | `plan_viewed` | The plan or pricing screen is opened in the app | `from` e (banner, settings, limit_block) | client | SUB | Plan interest | v1 |
| E43 | `upgrade_clicked` | An upgrade or pay action is chosen | `plan` e, `period` e (monthly, annual) | client | SUB | Plan interest | v1 |
| E44 | `plan_changed` | SUB changes an org's plan or plan state | `from_plan` e, `to_plan` e, `from_state` e, `to_state` e, `via` e (self, operator), `complimentary` b | server | SUB | M05, M06, F9 | v1 |
| E45 | `trial_extended` | A trial is extended | `days` bk | server | SUB | M05 window | v1 |
| E46 | `trial_ended` | A trial ends | `outcome` e (converted, expired, cancelled) | server | SUB | M05 | v1 |
| E47 | `limit_warning_shown` | The 80 percent warning is first shown | `limit` e (assets, users, ai, storage), `pct` e (80, 90, 100) | server | SUB | Pricing limits | v1 |
| E48 | `limit_blocked` | A limit blocks an action | `limit` e | server | SUB | Pricing limits | v1 |
| E49 | `subscription_cancelled` | A subscription is cancelled | `reason` e (BIZ-14 list), `tenure` bk (months) | server | SUB | M06 reasons | v1 |
| E50 | `payment_failed` | A subscription payment fails | `attempt` n (1–5) | server | SUB | Gateway health | v1.x |
| E51 | `checkout_started` | Checkout opens | `plan` e, `period` e | client | SUB | Pricing funnel | v1.x |

**Totals:** 51 events: 11 site, 40 product. By source: 11 site, 35 server, 5 client (E38, E39, E42, E43, E51); the counts are re-checked by TLT-015. By tag: 45 `v1`, 6 `v1.x` (E03, E32, E36, E37, E50, E51).

## Appendix B: Bucket and enum definitions

| Name | Values |
|---|---|
| `rows` / `count` / `size` (units) buckets | `1_9` · `10_49` · `50_99` · `100_299` · `300_999` · `1000_plus` |
| `errors` bucket | `0` · `1_9` · `10_49` · `50_plus` |
| `days` bucket | `1_7` · `8_30` · `31_90` · `91_180` · `181_plus` |
| `age` bucket (days) | `0_1` · `2_7` · `8_30` |
| `months` bucket (`tenure`) | `0_1` · `2_3` · `4_6` · `7_12` · `13_plus` |
| `duration` / `since_signup` seconds bucket | `lt_1h` · `lt_1d` · `lt_3d` · `lt_7d` · `lt_14d` · `gte_14d` |
| `fleet_size` | `up_to_50` · `51_150` · `151_250` · `251_500` · `over_500` (WSP-057; amended 2026-12-01, integration) |
| `src` | MKT-050's registered list; unknown becomes `unknown` (amended 2026-12-01, integration) |
| `tool` | `t1_labels` · `t2_roi` · `t3_quote` · `t4_sheet` · `t5_checklist` · `none` |
| `locale` | `en-IN` · `hi-IN` · `te-IN` · `ta-IN` · `kn-IN` · `mr-IN` · `bn-IN` (vocabulary §14) |
| `ref` | A UUID of a record in the same org. Allowed only on E27, E28, E29 and E30. Never shown in the dashboard or any export |

## Appendix C: Existing §6.9 lists

The event lists in other specs' §6.9 are **proposals, not collected**, until adopted (TEL-039). Names as listed on 2026-10-29. This table covers the lists read for this spec; any spec not listed is `deferred`.

| Spec | Existing events | Decision |
|---|---|---|
| onboarding-and-import | `checklist_item_done`, `workspace_activated`, `demo_created`, `demo_removed`, `import_uploaded`, `import_validated`, `import_committed`, `import_failed`, `import_reverted`, `import_revert_blocked` | Adopted as E14–E22 (`checklist_item_done` renamed `onboarding_item_done`). `import_revert_blocked` deferred |
| rental-golden-path | `rental_reserved`, `reserve_conflict`, others | E25 and E26 adopted. Custody and inspection facts adopted as E27–E29. Others deferred |
| asset-catalog | `asset_created`, `asset_label_generated` | Replaced by E23 `assets_added` (one event per command, not per asset) and E24 `labels_generated` |
| secure-links | `link_issued`, `link_opened`, `link_otp_verified`, others | `link_issued` adopted as E36 (`v1.x`). Others deferred |
| ai-intake | `itk_intake_created`, `itk_ai_skipped`, `itk_proposal_shown`, `itk_proposal_decided`, `itk_manual_fallback_used` | Deferred to the AI release (AI is off at launch, cto-review §7 #7). Adopt with a metric for AI help |
| notifications | `notice_sent`, `notice_delivered`, `notice_bounced`, others | Deferred. Notice counts come from the usage rollups (ADM-006) |
| home-and-reports, search-and-history, app-shell | UI click and view events | Deferred until a question needs them |
| customers, rental-finance, extensions, service-and-replacement, vendors, ai-voice-receptionist, rental-messaging, evidence-video-ai | various funnel events | Deferred, except E31, E32, E33 adopted from their facts |
| design-system | none | none |
