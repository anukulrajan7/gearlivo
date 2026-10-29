# Gearlivo outreach agent: design

- **Date:** 2026-10-29
- **Status:** Design only. Nothing is built, no account is created, nothing is sent.
- **Companion:** `outreach-playbook.md` (goal, ICP, copy, compliance, stop rules). This file is the automation plan.

> **GATE B1:** sending stays OFF until the founder clears the employment/IP check. The system ships with `SENDING_ENABLED=false`. Research, drafting and approval can run before B1; the push-to-tool step cannot create a live campaign.

## 1. Where it lives (nothing goes in the Gearlivo product repo)

Gearlivo must not build email features (`scope-and-guardrails.md` §2.1), and the rule also covers helper code that looks like an email product. So:

- **Location:** a **separate private repo**, working name `gearlivo-outreach` (suggested), cloned at `~/Desktop/personal-tools/gearlivo-outreach/`. A private repo gives version history and a clean split from the product. `~/Desktop/personal-tools/` without a repo is the fallback.
- **Git identity:** pin repo-local git credentials to the personal account (same pattern the founder uses for other personal repos). Never use the employer's account, machine or network for this repo.
- **Nothing from the Gearlivo repo is imported.** Gearlivo docs are read-only inputs (positioning, copy rules). Copy the approved wording into this repo's `copy/` folder once, with a version note.
- **Work only on personal time and personal devices.** Part of the B1 conversation.
- Language: plain scripts (Python or TypeScript, founder's choice) plus Claude Code skills. No framework, no server, no database server. Files and a spreadsheet are enough at 1,000 leads.

Proposed layout:

```
gearlivo-outreach/
  README.md              how to run each step
  config.yaml            SENDING_ENABLED, caps, tool name (no secrets)
  .env                   API keys (gitignored)
  copy/                  approved touch 1-4 text, EN and HI, with version
  leads/
    raw/                 agent output, one CSV per city+date
    approved/            founder-approved CSVs
  suppression/
    master.csv           email hashes + domains; never deleted
  logs/
    batches.csv          who approved what, when, how many
    metrics/             weekly CSV snapshots from the tool
  skills/ (or .claude/skills/)
    lead-research/ draft-emails/ weekly-digest/
```

## 2. Components

```
[1 Research agent] -> leads/raw/*.csv
        -> [2 Drafting agent] -> leads/raw/*_drafted.csv
        -> [3 Approval queue] founder ticks rows -> leads/approved/*.csv
        -> [4 Push to tool API] (blocked unless SENDING_ENABLED=true)
        -> tool sends (warm inboxes, schedule)
        -> [5 Weekly digest] from tool analytics + replies log
```

### 2.1 Lead-research agent

**Input:** a city (for example "Pune") or a source file the founder supplies, plus the ICP rules from the playbook §2.1.

**What it does:**
1. Uses web search and page reading (Claude Code's search and fetch) to find IT-equipment rental businesses in that city.
2. For each candidate, reads the business's **own website** for the enquiry contact, a one-line summary of what they rent, and fleet hints.
3. Applies source rules from the playbook §2.2. It **does not** compile lists from IndiaMART (terms ban even manual compiling), LinkedIn (no scraping), JustDial (terms not verified), and does not run any scraping tool against Google Maps. If Google Places API is wanted later, the founder reads its terms first.
4. Drops rows with no clean `source_url`, no published enquiry address, or a match on the suppression list.
5. Never guesses email addresses. Never pulls an address from a paid list.

**Output CSV columns:**

| Column | Meaning |
|---|---|
| `lead_id` | stable id (hash of domain) |
| `business` | trading name |
| `city` | city or "pan-India" |
| `website` | root URL |
| `contact_email` | address as published |
| `contact_type` | `role` (info@) or `named` (person) |
| `contact_name` | only if the page shows it, else empty |
| `source_url` | exact page where the contact appears (their own site) |
| `date_collected` | ISO date |
| `fit_notes` | one or two lines: what they rent, signs of fleet size (`fleet_unknown` if none) |
| `fit_score` | 1 to 3, based on the ICP filter |
| `language_hint` | `en`, `hi`, other (from their site) |
| `consent_basis` | one of the four values in the playbook §2.3 |
| `status` | `new` |

The agent also writes a short `research_log.md` per run: sites visited, sites skipped and why (for example "robots.txt disallows"), rows dropped. This is the audit trail if anyone asks "where did you get this".

**Verification:** before approval, an email verifier (tool's built-in or a separate one) marks `deliverable` or `risky`. Risky rows are not approved.

### 2.2 Drafting agent

**Input:** an approved-for-drafting leads CSV and the `copy/` templates.

**What it does:** fills the personalisation slots from the row (`first_name` or "team", `business`, `city`, `observed`, `how_found`) and writes the final plain-text subject and body for touch 1 (touches 2 to 4 use fixed text with only name and links changed). Picks the Hindi variant only where `language_hint=hi`.

**Hard rules for the agent (put in the skill prompt):**
- Use only facts present in the row; if a slot cannot be filled truthfully, leave the lead out and flag it. Never invent a fact, a compliment or a statistic.
- No claims about ticketing, chat, helpdesk, email features, GPS, GST filing, "only product with QR", hosting or integrations (positioning rules in `market-and-gtm.md` §4).
- No urgency tricks, no fake "Re:", no fake familiarity, no pretending to be a team.
- One link only (the free tool). Plain text. No images. No tracking links.
- Max 110 words in touch 1.
- Add the footer block exactly as in the playbook (name, address, STOP line, unsubscribe link).

**Output:** `*_drafted.csv` with `subject`, `body_t1`, `fit_score`, `needs_review` (true if the agent had any doubt).

### 2.3 Approval queue (human gate)

- A CSV or Google Sheet (Sheet is easier on the phone). Columns: all lead fields, the drafted subject/body, and an `approved` column (blank, `Y`, `N`), `reviewer_notes`.
- The founder reads **each row's source URL** by clicking it, checks the draft, ticks `Y`. A rule: if he has not looked, he does not tick.
- Batch size cap: 50 rows per batch in the first two weeks, then 100.
- On approval the script writes a line to `logs/batches.csv` (batch id, date, row count, approver "founder", B1-cleared date).
- Only rows with `approved=Y` and not on the suppression list move to `leads/approved/`.
- No bulk "approve all" shortcut. Rows with `needs_review=true` must be opened.

### 2.4 Push into the chosen tool's API

Recommended tool: **Instantly Growth** (see playbook §5). Backup: Smartlead Base. The push script is the only code that talks to the tool:

1. Refuses to run unless `SENDING_ENABLED=true` **and** `B1_CLEARED_DATE` is set in config **and** the batch is in `logs/batches.csv`. Otherwise it exits with a clear message.
2. Checks every lead against `suppression/master.csv` one more time.
3. Uploads leads and the personalised first-touch text to a campaign through the tool's lead/campaign API (Instantly API v2 manages "accounts, campaigns, leads, and lists" per developer.instantly.ai; exact endpoints and plan access must be confirmed in the API reference before building).
4. The campaign's four-touch schedule, daily caps and mailbox list are set **in the tool UI once** by the founder and checked by the script (it reads them back and refuses to proceed if the cap exceeds `config.yaml`).
5. Creates the campaign **paused** first. The founder presses the final "launch" in the tool himself for the first batches.
6. Records returned campaign and lead ids in `logs/`.

Reply handling is outside the code: replies land in the founder's inbox and he answers by hand (playbook §10). The tool may stop the sequence on reply; nothing is auto-sent.

**Webhook / sync-back (optional later):** pull unsubscribes, bounces and replies from the tool to update `suppression/master.csv` daily. Until it exists, the founder exports the tool's unsubscribe and bounce lists each Monday and runs a one-line merge script.

### 2.5 Weekly metrics digest

- Runs Monday 08:00 IST (scheduled; §3). Reads tool analytics through the API (or an exported CSV), the master suppression file and `logs/batches.csv`.
- Produces one short Markdown note for the founder: emails sent, bounce %, unsubscribe %, spam complaints if the tool reports them, replies, positive replies (founder tags these in the tool or a column), trials, paid, and **every stop rule from the playbook §11 with a red/amber/green mark**.
- If any red rule is hit, the digest says "PAUSE" at the top and the script sets `SENDING_ENABLED=false` in a local flag file (the founder must flip it back by hand).
- It also lists leads whose retention date is within 7 days (§4).
- It never emails the founder through the same sending domains. It writes a file, and optionally a Calendar reminder or notification.

## 3. Where Claude Code fits

| Step | Claude Code role | Manual or automated |
|---|---|---|
| Lead research | A **skill** `lead-research` run by the founder ("research Pune") in a session; uses search and page reading | Semi-automated; founder starts it and reads the research log |
| Verification | Script calls verifier API | Automated |
| Drafting | A **skill** `draft-emails`; reads CSV, fills templates | Automated after founder starts it |
| Approval | None. Human only | **Manual** |
| Push to tool | Script, guarded by config | Automated, but only on founder command and only when flags allow |
| Launching the first batches in the tool | None | **Manual** (founder presses launch) |
| Reply handling | None | **Manual** |
| Weekly digest | A **scheduled agent** (the `schedule` skill / routines, or cron + `claude -p`) | Automated, read-only |
| Suppression merge | Script, daily or weekly | Automated |
| Domain/mailbox/tool setup, B1, lawyer, notices | None | **Manual** |

Guard rails for the agent runs:
- Read-only on the web; writes only inside the outreach repo.
- No access to the founder's mailbox. It cannot send or read replies.
- No credentials in prompts or skill text; keys in `.env` and the tool only.
- The agent proposes; the founder commits (same principle as the product: "AI never commits").
- A scheduled digest agent should have no write access to config except the pause flag.

## 4. Data handling

| Question | Decision |
|---|---|
| Where is lead data stored? | Local files in the private repo folder, on the founder's personal machine, disk encryption on. Approved sheet in a personal Google account if used (not an employer account). The sending tool holds uploaded leads too (its own retention). `leads/` is gitignored, so personal data never goes to the Git host. Only code, copy and config are pushed. |
| What is stored per lead? | Only the columns in §2.1. No phone numbers, no personal social profiles, no home addresses, no notes about individuals beyond business fit. |
| Retention | **Leads with no reply: delete 90 days after the last touch** (touch 4 date). **Positive reply or trial:** keep while the relationship is live, then follow product data policy; review every 6 months. **Not now:** keep until `snooze_until` + 30 days. **Anyone who asks to be erased:** delete within the same week, keep only the suppression entry. The digest lists what is due. These periods are my proposal; the lawyer should confirm. |
| Suppression list | One file, `suppression/master.csv`: `sha256(lower(email))`, domain if the whole company opted out, date, reason (`unsub`, `bounce`, `complaint`, `erasure`, `competitor`). It is **permanent and the only data kept after erasure** (so we never re-contact them). Hashing means it holds no readable address. |
| Across tools | The master file is the source of truth. Every push checks it first. Weekly, export the tool's unsubscribe, bounce and spam lists and merge them in. If the tool is replaced, upload the hashes' source list (or the original emails retained in a separate encrypted file only for suppression, see note) as that tool's blocklist before sending anything. The suppression list also feeds the Gearlivo product's own email/OTP world only through a manual note; do not wire it into the product repo. Note: to upload a blocklist to a new tool you need the real addresses; keep a separate encrypted `suppression/emails.enc` for that purpose, and tell the person in the notice that we keep a minimal "do not contact" record. Confirm this approach with the lawyer. |
| Notice | First-email footer plus the site privacy notice: who we are, what we hold (business, contact, source), why, how long, how to be erased. Record the notice version in `logs/batches.csv`. |
| Access | Founder only. No sharing of lead files with anyone, no export to other tools, no resale. |
| Breach | If the laptop or the Sheet account is lost: change passwords, note the date, and ask the lawyer about duties under the DPDP Act (UNVERIFIED: I could not read the Act). |
| Evidence for "where did you get my data" | `source_url` and `research_log.md` per lead. |

## 5. Kill switch and B1 gating

`config.yaml`:

```yaml
SENDING_ENABLED: false        # master switch; default false
B1_CLEARED_DATE: null         # must be an ISO date; set only by the founder
MAX_BATCH_SIZE: 50
MAX_PER_MAILBOX_PER_DAY: 20
MAX_NEW_LEADS_PER_WEEK: 100
TOOL: instantly               # or smartlead
REQUIRE_PAUSED_FIRST: true
```

Rules the push script enforces (checked in code, not just in a prompt):
1. `SENDING_ENABLED` is not `true` -> exit, print "sending off (B1)". Default is false, so a missing or malformed file also means off.
2. `B1_CLEARED_DATE` is empty -> exit.
3. No matching approved batch line -> exit.
4. Any lead on suppression -> that lead is removed; if more than 0 were removed, print a warning.
5. Caps exceed config -> exit.
6. A local file `PAUSE` exists (set by the digest on a red stop rule, or by the founder) -> exit.
7. In the tool: campaigns are created paused; the founder starts them.

Emergency stop: (a) set `SENDING_ENABLED: false`; (b) pause all campaigns in the tool UI (one click); (c) remove the API key from `.env`. Also: unsubscribed or angry replies stop sending to that person at once; two angry replies or any legal mention stop everything (playbook §11).

**Before B1 clears, what can run:** research, drafting, approval of dry-run rows, seed tests to the founder's own addresses only if B1/lawyer allow (those are not outreach), the digest on empty data. What cannot: creating live campaigns, uploading real leads to a running campaign, any send.

## 6. Setup checklist (the founder does these himself)

Nothing below has been done. The agent must not create accounts or buy anything.

- [ ] **B1:** employment/IP check cleared, written, dated (blocking).
- [ ] **Lawyer:** review notice wording, retention, "public business contact" approach, DPDP duties. Confirm what the Act actually requires (I could not read it).
- [ ] **Postal address** to put in the footer (not an employer's).
- [ ] **Two sending domains**, not the product domain; registrar account in his own name.
- [ ] **Mailbox provider** account (Google Workspace, Zoho or similar); 4 to 6 mailboxes; 2FA on; one human reads all.
- [ ] **DNS:** SPF, DKIM, DMARC `p=none` with `rua` on both domains; redirect page.
- [ ] **Google Postmaster Tools** added for both domains.
- [ ] **Outreach tool account:** Instantly Growth (monthly). Before paying, check: API access on this plan; open tracking and link tracking can be turned off; List-Unsubscribe header (one-click) is added; per-day caps per mailbox; lead blocklist import.
- [ ] **API key** created and stored in `.env` only.
- [ ] **Email verifier**: tool's own or a separate one; checked pricing.
- [ ] **Private repo** `gearlivo-outreach` with personal git credentials; `leads/` and `.env` in `.gitignore`.
- [ ] **Free tools T1 and T4 and the landing page + privacy notice live** (they are in market-and-gtm; B1-gated).
- [ ] **Google Sheet** (personal account) for the approval queue.
- [ ] **Warm-up** switched on at least 3 weeks before the first real send.
- [ ] **Seed-test inboxes** at Gmail, Outlook, Yahoo.
- [ ] **A calendar slot** on Mondays for the digest and a daily 15-minute reply slot.
- [ ] Accountant: GST/reverse-charge on the foreign tool, and invoices for the business.

### Estimated monthly cost (assumptions; INR 88 per USD)

| Item | INR per month |
|---|---|
| Instantly Growth, monthly billing ($47 on the pricing page, opened 2026-10-29) | about 4,100 |
| 2 domains (annual cost spread) | about 200 |
| 4 to 6 mailboxes (price not verified) | 600 to 2,400 |
| Email verification | 0 to 500 |
| Claude Code / scheduled agent usage | Depends on the founder's existing plan; not estimated |
| **Total** | **about 5,000 to 7,500** |

Annual billing of the tool would drop it by about 20% ($37.6 per month) but commits 12 months; do not choose it before the channel proves out.

## 7. Build order (once B1 and the founder approve; none of it touches the product repo)

1. Repo, config, suppression file format, and the guard function (`can_send()`), with tests for the 7 rules in §5.
2. `lead-research` skill and CSV schema; run for one city by hand.
3. `draft-emails` skill with the copy folder.
4. Approval sheet and the "approved" filter script.
5. Push script for the tool, tested on a dummy campaign with the founder's own test addresses (only after B1).
6. Digest and suppression merge.

Do 1 to 4 during playbook weeks 3 to 6; 5 and 6 in weeks 6 to 7. All "built" claims only after they run; this file is a design, not a status report.

## 8. Risks

| Risk | Mitigation |
|---|---|
| Agent invents facts in personalisation | Slots only from the row; unfillable slot drops the lead; founder reads the source URL |
| Agent pulls from a site that bans it | Source allow-list in the skill; `research_log.md`; founder spot-checks 20 rows per batch |
| Founder approves too fast | Batch caps; no approve-all; `needs_review` rows must be opened |
| Tool changes pricing or API | Keep the push script small; backup tool named; export data weekly |
| Domain reputation damaged | Separate domains; low caps; stop rules; DMARC reports; product domain never used |
| Employer overlap in spirit | This is outbound marketing with an off-the-shelf tool, no inbox, no threads, no email feature in the product. Still confirm in the B1 conversation |
| Legal complaint | Stop, keep records, lawyer |
| Founder time (6 to 8 hours a week) | Digest is short; replies are the only daily task; batches are small |
