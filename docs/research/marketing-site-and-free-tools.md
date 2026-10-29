# Research: marketing site and free tools

- **Spec:** [marketing-site-and-free-tools](../specs/marketing-site-and-free-tools/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR.** The public site, the free tools and the label-kit order are Gearlivo's own sales surfaces. They hold fixed-field records (a lead, a consent record, a kit order with a fixed status list) and no free-text message field, no reply box, no assignment and no conversation. A "talk to us" form, a chat widget, a newsletter tool and a blog CMS are all out; the spec records each as a drift item with its reshape. No ticket, task, comment or email-intake feature is marketed or built. No employer material was read or used.
- **B1 gate:** nothing here is published, no lead is collected and nothing is sold until the employment/IP check (B1) clears in writing. The spec makes that a release gate, enforced in the build and on the server.

## Job to be done

An owner of an Indian laptop-rental business, searching on a phone, wants a quick answer to "can this fix my lost-laptop and dispute problem?" and a useful thing for free before they hand over an email address. A label sheet, a clean inventory sheet and a quote with GST are the three things they already make by hand. Gearlivo wants those visits to turn into an imported fleet and a first handover without a sales call (PRD §7.2, market-and-gtm §5 and §9).

## Sources consulted

Pages I opened for this note (fetched 2026-10-29):

| Source | Used for |
|---|---|
| web.dev, *Web Vitals*, <https://web.dev/articles/vitals> | Core Web Vitals "good" lines: LCP within 2.5 s, INP 200 ms or less, CLS 0.1 or less, judged at the 75th percentile of page loads, mobile and desktop segmented. Our stricter targets (LCP 2.0 s, CLS 0.05) start from these (MKT-042). |
| Google Search Central, *Tell Google about localized versions of your page*, <https://developers.google.com/search/docs/specialty/international/localized-versions> | hreflang rules: each language version lists itself and all others; alternate URLs fully qualified; return links must be reciprocal or the annotations may be ignored; `x-default` for the fallback page; codes are ISO 639-1 plus optional ISO 3166-1 alpha-2; HTML tags, HTTP headers and sitemap are equivalent methods; Google uses its own algorithms for page language, not the `lang` attribute (MKT-039). |
| Google Search Central, *How to specify a canonical with rel="canonical"*, <https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls> | Add a self-referential canonical on the canonical page; no URL fragments; do not use `noindex` to steer canonical choice; with hreflang, the canonical must be in the same language (MKT-043). |
| Google Search Central, *FAQ structured data* page and its change log, <https://developers.google.com/search/docs/appearance/structured-data/faqpage> | The change log says the FAQ feature is shown only for well-known, authoritative government and health sites. So `FAQPage` markup brings no search-result benefit for us; we keep the visible FAQ and treat the markup as optional (MKT-008, MKT-OQ-16). |
| PRS Legislative Research, *The Digital Personal Data Protection Bill, 2023* summary, <https://www.prsindia.org/billtrack/digital-personal-data-protection-bill-2023> | Notice before consent with the data and purpose; consent can be withdrawn at any time; erase data when the purpose is met. This is a summary of the 2023 Bill, not the Act or the 2025 Rules; wording must be checked by whoever owns the legal text (MKT-028, MKT-029, MKT-030). |

Internal documents used (not external sources): [landing-and-free-tools-design](../strategy/landing-and-free-tools-design.md), [market-and-gtm](../strategy/market-and-gtm.md) (§4, §9, Requests to product), [business-model](../strategy/business-model.md) (§1.2, §1.4, §3), [ux-review](../strategy/ux-review.md) (§5, §7), [WAVE-7-DECISIONS](../strategy/WAVE-7-DECISIONS.md), [onboarding-and-import spec](../specs/onboarding-and-import/spec.md), [asset-catalog spec](../specs/asset-catalog/spec.md), [app-shell spec](../specs/app-shell/spec.md) (SHL-036, SHL-037), [rental-finance spec](../specs/rental-finance/spec.md) (RF-009), [react-web standards](../standards/react-web.md). Competitor facts (Kivotex and others) are as recorded in market-and-gtm; I did not re-open those pages.

Not opened: the DPDP Act text and Rules, MeitY pages, Razorpay, any GST notification. Claims that depend on them are marked as open questions.

## Findings that shaped the spec

1. **Mobile-first speed is a product feature here.** Google's "good" line is a p75 line. Our buyers use low-end Android on 4G, so the spec sets LCP 2.0 s and CLS 0.05 (stricter than the 2.5 s and 0.1 above) and keeps INP at 200 ms. Heavy work (QR drawing, PDF, XLSX and CSV parsing) runs in a Web Worker and loads only when the user acts (MKT-041, MKT-042).
2. **hreflang is a list of published pages, not of planned languages.** A link to a page that does not exist is a broken return link, and Google says such annotations may be ignored. So hreflang, the sitemap and the language switcher all read one `published` list, and an unpublished locale URL returns 404 (MKT-038, MKT-039). The `lang` attribute still matters for screen readers and font choice, but it is not how Google picks the page language.
3. **No tool state in the URL.** Canonical URLs must be clean, and a URL holding a customer name or a rate would leak into history, analytics and referrers. Tool state lives only in the page and in local browser storage (MKT-015, MKT-043).
4. **FAQ markup is not an SEO lever.** The visible FAQ stays (it answers the last objections, market-and-gtm §4), but the JSON-LD is optional and cheap, not a promise (MKT-008).
5. **A free tool is only trusted if the network tab agrees.** "Stays in your browser" is a claim a technical buyer can check. The spec makes it a test: during a tool session, the only request that carries user input is the explicit one (the pool count request, "Continue", or the optional form) (MKT-013).
6. **Pre-printed QR labels need a server-side pool, and the pool must not become a data leak.** The browser sends only a count. The server returns unguessable codes (same format as CAT-010) and a batch key it stores only as a hash. The codes bind to a unit at import. An unbound code and an unknown code must look identical in a browser, or the scan page becomes a way to test which codes are real (MKT-017, asset-catalog ask in §5.z).
7. **The label cannot show the Gearlivo business ID.** CAT-008 assigns `GL-000123` at create time, after the label is printed. The printed label therefore shows the operator's own asset tag; that needs an optional `asset_tag` field in asset-catalog (already noted in ONB-OQ-06) and an amendment to CAT-026 (MKT-018).
8. **Indian-language text in generated PDFs is a known risk.** ux-review §5 and §7 note that many JavaScript PDF libraries do not shape Indic scripts. Customer and business names are often Devanagari. The spec requires a visual test per script and leaves the rendering route as an open question (MKT-018, MKT-024, MKT-OQ-10).
9. **The checker must be the importer's twin.** If the free checker says "all clear" and the importer then rejects the file, trust is lost on the first use. The checker therefore reuses the same parsing and row-rule module as the importer, and a fixture test compares the issue codes (MKT-021).
10. **Lead capture is where DPDP bites.** Notice first, one unticked box per purpose, a withdrawal path, and a stored notice version (market-and-gtm R12). Each email must come from a marketing sender outside the product's system-email pipeline, because system email is limited to OTP and transactional notices (scope-and-guardrails §2.2) (MKT-028..030).
11. **"Send me this file" would store user files on our servers.** That contradicts "nothing leaves the browser". The spec replaces it with "email me a link to this tool" (no user data) and records the change as an open question (MKT-OQ-02).
12. **Claims are a shipping risk.** The three pillars mention seven languages, offline capture and verified swaps, but D-4 may launch the app in English only. A claims register tied to shipped features, plus a copy lint for banned words (including the line "not an open thread", noted in ux-review §7), stops the site from promising what the app does not do yet (MKT-003, MKT-004, MKT-007).
13. **The "Powered by" badge needs a landing rule.** The badge itself is owned by secure-links (SHL-036, SHL-037; BIZ-31). The site must accept `?ref=<code>`, not echo the organisation behind it, and hand the code to signup (MKT-047).

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps or breaks a rule) | Reshape | Where |
|---|---|---|
| "Contact us" form or chat widget on the site | No form and no widget. A link to the published off-product support channel (BIZ-21) | MKT-004, spec §2.1 |
| Newsletter or campaign tool | Not built. Updates go from a separate marketing sender, outbound only | MKT-030 |
| Blog or CMS | Static content kept in the repo | MKT-041 |
| Kit order form with a notes box | Fixed fields only; no free-text field except the delivery address | MKT-031 |
| Order status as a conversation | Fixed status list, fixed notices | MKT-032 |
| Agreement tool as a clause editor | Fixed template with a few choices; lawyer review is a hard gate | MKT-027 |
| Label shows the serial (marketing's T1) | Opaque code and operator tag only (CAT-026, D-11) | MKT-018 |
| Waitlist survey with free-text answers | Fixed options only | MKT-049 |

## Open points

- DPDP Rules 2025 text not opened; the notice wording and retention periods belong to `privacy-terms-and-data-lifecycle`.
- GST treatment of the label kit (goods, possibly inter-state) and of quote deposits is a CA question.
- Whether a Hindi site can be human-reviewed before launch depends on the founder finding a reviewer (D-4).
- Exact Lighthouse throttling profile and the field-measurement approach need a spike once a page exists.
- Print-vendor lead time and the cost of variable QR printing are unverified (business-model Q5).

## Proposed changes for the integrator

See the spec §5.x and §5.z. In short: a `public-api` command path and two error codes (`PUBLIC_SURFACE_CLOSED`, `CONSENT_NOTICE_STALE`), platform letter `P`, new enums (`kit_order.status`, `lead.purpose`, `site.mode`), five new composites plus `PosterVideo`, the claimable QR pool and `asset_tag` in asset-catalog, a published asset-template manifest and a system mapping template in onboarding-and-import, and a hosting/origin decision.
