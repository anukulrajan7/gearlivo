# ADR-0021: Marketing site hosting and origin

- **Status:** Accepted (founder, 2026-12-01): same origin on the one VPS at launch; move to an edge host later on the triggers in the Decision.
- **Date:** 2026-12-01
- **PRD drivers:** BIZ-01…08 (site, pricing, free tools), BIZ-09 (signup source and tool handoff), BIZ-22 (status page), §9.4 uptime; founder decision H-27 (one Mumbai VPS). Specs: [marketing-site-and-free-tools](../../specs/marketing-site-and-free-tools/spec.md) MKT-015, MKT-036, MKT-044, MKT-OQ-03, MKT-OQ-14; [platform-operations-and-trust](../../specs/platform-operations-and-trust/spec.md) OPS-025, OPS-029, OPS-OQ-07; [app-shell](../../specs/app-shell/spec.md) SHL-006, SHL-009. Integration queue #70. Related: [ADR-0011](0011-hosting-and-operations.md) Amendment 1 (one VPS).

## Context

The public site (landing, pricing, help centre, security page, free tools T1/T3/T4) is static pages plus a few `public-api` calls. Three facts pull in different directions:

1. **Handoff wants one origin.** Free tools keep staged data in the browser's IndexedDB on the site origin (MKT-015). If `/start` and the app share that origin, the data stays in the browser until the account exists. If not, "Continue" must upload it as a one-time `handoff.create` token (MKT-036), which means storing a visitor's data on our server before they have an account.
2. **Uptime wants another host.** OPS-OQ-07 asks that the site and the security page stay reachable when the VPS is down. The status page is already off-VPS on another domain (OPS-025); that is settled and not part of this ADR.
3. **Printed URLs are permanent.** QR labels carry `https://<domain>/q/<public_code>` (H-12), and the app's Universal and App Links cover `/q/*` and `/open/action/*` (SHL-006, SHL-055). Whatever hosts the site, those paths plus `/l/*`, `/v1/*` and `/.well-known/*` must reach the app host on that domain forever.

## Options considered

### Option A: same origin, static site served by Caddy on the VPS ahead of the app (recommended for launch)

- **How it works:** the site is built to static files and shipped in the Caddy container. Caddy uses mutually exclusive `handle` blocks ("only the first matching `handle` block will be evaluated", verified, Caddy docs `handle`): site paths (`/`, `/pricing`, `/tools/*`, `/help/*`, `/security`, `/privacy`, `/terms`) go to `file_server`; app paths, `/q/*`, `/l/*`, `/open/*`, `/v1/*` and `/.well-known/*` go to the app bundle and API. Each path group gets its own CSP header.
- **Pros:** handoff stays in the browser (no `handoff.create`, less personal data on the server); no new vendor or cost (H-27); one TLS certificate; MKT-OQ-03's default.
- **Cons:** the site is down whenever the VPS is down, so OPS-OQ-07 is **not** met; site deploys go through the app's deploy; the path list must be kept disjoint by a test.
- **Failure mode:** a VPS outage takes the landing page down during a campaign; a new app route collides with a site path.

### Option B: separate origin on a static host (for example `www.<domain>` on a CDN static host; app on `app.<domain>`)

- **How it works:** the site deploys to a static host outside the VPS; the app lives on its own subdomain; "Continue" uses `handoff.create` (MKT-036).
- **Pros:** meets OPS-OQ-07; site deploys independent of the app; edge caching.
- **Cons:** handoff uploads staged visitor data before an account exists (new storage, retention and privacy-notice text, LGL); one more sub-processor on the security page; the QR domain must still route to the VPS, so the brand domain splits across two hosts.
- **Failure mode:** handoff token leaks or expires; the printed QR domain points at the static host by mistake.

### Option C: same origin through an edge proxy in front of the VPS

- **How it works:** the whole domain sits behind an edge proxy; site paths are served from edge storage, app paths are proxied to the VPS.
- **Pros:** one origin (browser handoff) **and** the site survives a VPS outage.
- **Cons:** the edge terminates TLS for all app and API traffic, so it becomes a sub-processor for tenant data, which affects the "data stays in India" claim (MKT-OQ-14) and the security page; long-lived sync and WebSocket connections pass through it (support **[unverified]** for PowerSync's transport); another config surface for a solo founder.
- **Failure mode:** an edge misconfiguration caches an authenticated response, or breaks sync.

## Decision (accepted, founder, 2026-12-01)

**Option A for launch**, with the site built as plain static files that make no assumption about their host, so moving to C (or B) is a DNS and Caddy change, not a rebuild. Accept the OPS-OQ-07 gap for launch: the off-VPS status page (OPS-025) is the channel during an outage. Move to **Option C** when either holds: a VPS outage during a public campaign, or the ADR-0011 split. B only if C's sub-processor cost is refused, since B adds server-side handoff storage.

## Consequences

- **Easier:** MKT-036 stays "in the browser" (no `handoff.create` in v1); no new vendor.
- **Harder:** a test must assert that site paths and app paths are disjoint and that `/q/*`, `/l/*`, `/open/*`, `/.well-known/*` always reach the app; separate CSPs per path group (MKT-044, MKS-062).
- **Must test:** MKS-053 (same-origin handoff survives signup); SHT-007 and SHT-010 (`/q/<code>` with and without the app); path-collision test in CI.
- **Revisit when:** any trigger above; or the site needs server-side rendering.

## Review question for the founder (answered 2026-12-01)

> For launch, is "the landing page is down when the VPS is down" acceptable? If not, choose between C (an edge proxy that sees app traffic) and B (separate origin, plus storing tool data on the server for the handoff).
>
> **Answer (founder, 2026-12-01):** accepted. Same origin on the one VPS at launch (Option A); "the landing page is down when the VPS is down" is accepted for launch, with the off-VPS status page (OPS-025) as the outage channel. Move to an edge host (Option C, or B only if C is refused) on the triggers in the Decision.
