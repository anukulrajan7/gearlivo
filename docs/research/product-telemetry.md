# Research: product telemetry

- **Spec:** [product-telemetry](../specs/product-telemetry/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR.** Telemetry is Gearlivo's own measurement of Gearlivo. It creates no work item, no message and no tracked object for operators, and operators never see it. It is kept apart from `insights-and-analytics`, which shows an operator their own rental data. Built from public sources and the repo's strategy documents; no employer material used.

## Job to be done

The founder sells without calls (PRD §7.2). The only way to learn whether signup, import, first handover and payment are working is to count what happens, without collecting anything personal. He needs, once a month and on demand: the funnel from site visit to paid, the north star (PRD §8.1), activation, weekly active orgs, verified handover rate, trial to paid, churn and MRR, each with its denominator (product-vision §8, launch-scope G2).

## Public sources consulted (each page opened on 2026-10-29)

| Source | Used for |
|---|---|
| Plausible Analytics, data policy | A working example of cookieless counting: no cookies, no persistent visitor identifier, no raw IP or User-Agent stored, query parameters dropped except campaign and referral ones, a visitor identifier that is specific to one site and device and does not carry across days. Used as the model for "visits without identifiers" |
| Umami docs, FAQ | The tracker uses no cookies, but whether a notice is needed depends on the other services used and local rules. Used to word the stance: no banner while nothing identifies a person, and a legal check (LGL) before that changes |
| MDN, `DNT` header | Do Not Track is deprecated and non-standard. Used to decide it is honoured as a courtesy but is not the privacy basis |
| W3C Global Privacy Control, `Sec-GPC` | `Sec-GPC: 1` is the HTTP request header for a person's opt-out preference. Honoured by the site endpoint: no event is stored |
| PostgreSQL docs, table partitioning | `DROP TABLE` or `DETACH PARTITION` on an old partition is far faster than a bulk `DELETE` and avoids vacuum work. Used for the 13-month retention of raw events |
| PostgreSQL docs, "Row Security Policies" | Policies per command and per role: used for an events table that tenants can insert into for their own org but cannot read |
| OWASP Logging Cheat Sheet | "Never log data unless it is legally sanctioned", and what to record per event (when, where, who, what). Used for the event contract and the forbidden-data list |
| Repo: PRD §7.2, §8.1; product-vision §8; launch-scope §5, G1/G2; cto-review §2, §6 (#4), §7 (#10), §8; market-and-gtm §5.8, R8, R12; landing-and-free-tools-design §3–§5; ONB §6.9 and ONB-004/012; SHL-037; every spec's §6.9 | Funnel stages, metric definitions, event lists and exclusions |

Not opened: the DPDP Act and Rules text. The cto-review cites a secondary source for the Rules; the spec therefore leaves every legal question (consent form for visitors, notice wording, retention periods) to `privacy-terms-and-data-lifecycle` and marks it as needing legal review. **This is not legal advice.**

## Findings that shaped the spec

1. **Make PII impossible by construction, not by review.** Event properties may only be enums, booleans, bounded counts, buckets, durations and one kind of reference id. There is no free-text type, so a name, email, serial or file name cannot be added by mistake. A canary test pushes fake PII through every flow and searches the analytics schema.
2. **Count visits without identifying visitors.** A per-tab "first page in this tab" flag, kept in session storage and sent as a boolean, gives a visit count with no cookie and no identifier. The cost is honest: the site funnel is a ratio of event counts ("visits"), not of people ("visitors"). The "qualified visitor" in market-and-gtm §5.8 cannot be measured and the dashboard says so.
3. **Join the site to the account through the account, not the browser.** Source and free-tool name travel in the signup URL and handoff (BIZ-09), and become account data at signup. No identifier follows a person from page to page.
4. **Two classes of events.** Anonymous site events have no org. Product events always have an org taken from the session on the server. Only the second class needs row-level security by org; the first needs an exception to "every new table has `org_id`", which the platform-data ADR must record.
5. **Tenants write, never read.** The app role can insert events for its own org and cannot select them. Reading belongs to a platform role with no `BYPASSRLS` (the same pattern as the support-access ADR).
6. **Server facts beat client clicks.** The numbers that decide the business (activation, verified handover, trial to paid) come from committed domain facts sent through the outbox, with at-least-once delivery and a unique event id. Client events are for funnel steps that have no server fact (help opened, plan viewed) and may be lost.
7. **MRR and churn are not event arithmetic.** They come from the subscription records that `plans-and-subscription` owns, so they match the invoices. Events carry no money amounts.
8. **The north star needs a 30-day look-back.** It excludes events corrected within 30 days, so the latest month is "provisional" until 30 days pass. The same is true of cohort metrics (activation within 14 days, trial to paid within 30 days). The dashboard labels these `maturing` rather than showing a falsely low number.
9. **Monthly SQL is enough at this size.** At about 100 orgs and a few thousand events a day, one partitioned Postgres table and versioned SQL files are cheap and need no new service (cto-review §7 #10). A hosted analytics tool would need an ADR and a third-party data-processing review.
10. **Small numbers need honesty.** With 12 to 40 orgs, a rate on a denominator of 4 is noise. The dashboard always shows numerator and denominator and labels any denominator under 10.
11. **Existing §6.9 lists are wishes, not a pipeline.** Nineteen specs list events; many are UI clicks with no metric behind them. The catalogue adopts only events that feed a metric or funnel step, and the rest wait until someone names the question they answer.
