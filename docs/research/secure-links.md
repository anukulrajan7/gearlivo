# Research: secure links

- **Spec:** [secure-links](../specs/secure-links/spec.md)
- **Date:** 2026-10-27
- **Non-overlap verdict:** **CLEAR.** A link is a scoped, expiring, revocable key to one handover, report, assignment or recipient's own current devices. The recipient page has fixed typed actions and no message box, chat, comments or request history beyond the recipient's own typed requests. System email is outbound only (code and the link itself). Built from public sources and rental-domain needs; no employer material used.

## Job to be done

A customer's employee with a rented laptop has no account and will not install an app. They need to see their own device, report a fault or ask for more time. The rental team needs the link to be safe to send over WhatsApp or email, even though it can be forwarded, previewed by chat apps, or opened by the wrong person (PRD §5.1 #10, §5.2 "Vendor link forwarded", ADR-0006).

## Public sources consulted

| Source | Used for |
|---|---|
| W3C TAG, "Good Practices for Capability URLs" (Working Group Note) | Unguessable URL as the only credential; short or no lifetime; limit scope; treat the URL as a secret; avoid leaking via Referer, logs, analytics and third-party scripts; consider removing the token from the address bar after load (LNK-035) |
| OWASP Cheat Sheet Series: Session Management, Forgot Password, Authentication | 128+ bit random tokens from a CSPRNG; store only a hash of reset-like tokens; single use and expiry; neutral responses that do not reveal valid identifiers; rate limits on token and code attempts (LNK-001, LNK-012, LNK-036) |
| OWASP Cheat Sheet Series: Logging, and Top 10 (Security Logging and Monitoring; Broken Access Control) | Never log secrets or tokens; log security events; enforce access per resource, not by hiding URLs (LNK-032, LNK-033, LNK-037) |
| W3C Referrer Policy; MDN `Referrer-Policy` | `no-referrer` on link responses, plus `rel="noreferrer"` on outbound anchors (LNK-034) |
| RFC 9110 (HTTP Semantics), safe methods | GET must be safe, so previews and prefetch must not cause side effects: GET never consumes a use (LNK-011) |
| RFC 6750 (OAuth 2.0 Bearer Token Usage) and RFC 6749 §10 security considerations | Bearer tokens work for whoever holds them, so the risks are leakage and replay. Prefer the `Authorization` header over the query string; short lifetimes; scope; TLS only (LNK-011, LNK-022) |
| RFC 9700 (OAuth 2.0 Security Best Current Practice) | Sender-constrained or step-up approaches when a bearer can be replayed; here the equivalent is the OTP step-up to the verified contact (LNK-014, LNK-019) |
| MDN `History.replaceState()`; `autocomplete="one-time-code"`; Web Storage | Removing the token from the address bar; tab-scoped `sessionStorage`; OTP autofill (LNK-035, LNK-048) |
| NIST SP 800-63B (out-of-band authenticators and look-up secrets) | Short-lived single-use codes sent to a verified channel, attempt limits (LNK-017, LNK-019) |
| WCAG 2.1 AA; WAI-ARIA Authoring Practices | Link page accessibility at 360 px and 200% text |
| PRD §3.1, §4.3 CUS-04, §5.1 #10, §5.2, §9.2; ADR-0006, ADR-0008, ADR-0010 | Owned IDs, invariants, token model, rate limits in Valkey, outbox |

## Findings that shaped the spec

1. **A link is a bearer credential.** Whoever holds it can use it, so the design assumes it will be forwarded. Defence is layered: tiny scope, expiry, `max_uses`, revocation, and an OTP step-up to the verified contact for anything that shows personal data or accepts a sensitive action (the recipient device page, extensions, vendor assignments). This answers scenario #11 without pretending forwarding can be prevented.
2. **Chat apps fetch links.** WhatsApp, Slack and email scanners fetch URLs for previews and security checks. Because HTTP GET is safe, the shell page is static and `link.resolve` only reads, so only a POST of the purpose action consumes a use. A single-use link therefore survives its own preview.
3. **The token must not touch URLs after first load.** The credential in the path is unavoidable for a link people tap, but it reaches logs, Referer headers, browser history and analytics unless each is handled. Hence: route-template access logs, `Referrer-Policy: no-referrer`, the token in an `Authorization` header for API calls, `replaceState` after load, and no third-party scripts.
4. **Store a hash, not the token.** A database leak should not hand out working links. The cost is that the URL can be shown once. The same limit applies to a replayed issue command (LNK-010) and to the outbox for "Email it" (LNK-009, LNK-OQ-10).
5. **Atomic consumption.** Two tabs racing on `max_uses = 1` is a concurrency problem, not a UI one. A single conditional update inside the effect's transaction gives exactly-one-wins, and a rejected effect does not burn the use (LNK-024, LNK-025). Idempotent retries keep flaky mobile networks from turning a success into "link no longer valid" (LNK-026).
6. **The invalid page leaks nothing.** One neutral response for every failure, including the organization name, so the page cannot be used to probe which tokens or tenants exist. Rate limits apply per IP before the token lookup so a 429 does not confirm a token.
7. **OTP goes to the contact record, not to a copied address.** If the customer's contact changes mid-rental, the code follows the current verified contact (PRD §5.2 #12). The cost is that a brand-new customer with no verified email cannot get a link; the on-device signature is the fallback (LNK-OQ-07).
8. **Unverified reporters (H-13)** can be helped without being trusted: they get a status link whose OTP proves control of the email they typed, whose scope is that one report, and which exposes no customer data.

## Non-overlap verdict

**CLEAR.** The page answers "what do I have and when is it due" and offers four typed actions. It is not a portal, helpdesk or inbox:

- No message box, chat, comment, reply or note, and no free-text conversation. Any bounded text in a typed request belongs to the service spec.
- No request history beyond the recipient's own typed requests: open ones and a short recent window, as one fixed status label each.
- No staff names, notes, internal comments, prices or other rentals are exposed.
- Vendor links are one assignment per link, with no job list (vendors spec).
- Emails are outbound only: a code, and optionally the link itself, from fixed templates with no message field.

Drift risks (a contact box on the page, a request timeline, a portal login, a custom message on the email) are listed with their reshapes in the spec's §2.1.
