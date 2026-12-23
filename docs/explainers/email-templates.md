# Email templates and the Resend adapter: how it works

- **Status:** Current
- **Last updated:** 2026-12-23
- **Owner area:** `packages/email`

## 1. What it does, in simple English

Think of a printed form. The words are already on it, and a clerk may only fill the boxes: a rental number, a date, a device model. There is no box for "anything else". Each form has an edition number, so we can say later exactly which words a customer received. A courier (Resend) then carries it. Unlike a real form, the database of editions is code: changing a word means a code release.

Nothing calls this package yet. The planner and sender (part D of [the plan](../plans/2026-12-22-notifications.md)) will.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| NTF-003 | The build fails if an org type has no `en-IN` template | `packages/email/test/check.test.ts` |
| NTF-004, NTT-004 | Only typed fields, no free text; names and models as long as the database holds, with no control, bidi or surrogate characters | `test/fields.test.ts`, `test/render.test.ts` |
| NTF-012, NTT-014 | Versioned, approved templates; the release check lists missing and draft templates, missing bodies, layout lines and code labels | `test/templates.test.ts`, `test/check.test.ts`, `test/render.test.ts` (drafts are refused) |
| NTF-014, NTT-016 | Calendar dates never shift, instants use the org time zone, the locale's month names, Latin digits, `en-IN` grouping. A serial is at most four characters here; cutting the last four is part D, and no notice holds an amount | `test/render.test.ts`, `test/fields.test.ts` |
| NTF-015, NTT-017 | One fixed layout; nobody is asked to reply | `test/render.test.ts` |
| NTF-016, NTT-018 | Idempotency key, From, Reply-To, the two subdomains. Tracking is a domain setting that no test can see | `test/send.test.ts` |
| NTF-017 | Each provider answer is accepted, retryable, over quota or permanent (the retry itself is part D) | `test/send.test.ts` |
| NTF-020 | Secret fields are marked; results never carry them; no redirect is followed (sealing is part E) | `test/fields.test.ts`, `test/send.test.ts`, `test/render.test.ts` (localhost links) |
| NTF-021 | Outbound only: the port can only send | No test; the shape of `src/port.ts` |
| NTF-035 | Optional notices need the stop link and the unsubscribe headers; essential ones refuse it (the link itself is part J) | `test/render.test.ts`, `test/send.test.ts` |
| NTF-039 | What the sender settings may hold: no links in the footer, only phone characters in the phone (saving them is part H) | `test/fields.test.ts`, `test/send.test.ts` |
| NTF-049, NTT-052 | Semantic HTML, plain text, 16px, 4.5:1 in light and dark, no images or remote assets | `test/render.test.ts` |

## 3. The step-by-step flow

Screen, SDK, API and DB: n/a. This is a library with no caller yet.

1. **Choose a locale:** `resolveNoticeLocale` in `packages/domain` (NTF-011). This package never picks one.
2. **Render:** `renderNotice({ type, locale, fields, sender, timeZone, optOutUrl, allowLocalhostLinks })` in `src/render.ts`. It finds the template, refuses a missing or draft one, checks the fields (`src/fields.ts`), formats dates, fills the text and wraps it (`src/layout.ts`). The result is a `Result`: nothing is thrown for an expected refusal. `http://localhost` links are refused unless the caller passes `allowLocalhostLinks`, which production never does.
3. **Address:** `composeNoticeEmail` in `src/message.ts` checks the sender again, then builds the key `{notice_id}:{attempt_no}`, the From line and the headers. `otp` and `member_invite` use the sign-in address, every other type the notice address.
4. **Send:** `createResendSender({ apiKey, fetch })` in `src/resend.ts` returns `accepted`, `retryable` or `permanent`. A retryable `quota_exceeded` carries no wait.
5. **Outbox:** n/a until part D.

## 4. Where the data lives

In code only. No table is read or written.

| What | Where |
|---|---|
| Field kinds and the fields of each type | `src/fields.ts`. `secretFieldsOf(type)` names the codes and links |
| Copy, version, status | `src/templates.ts`. Not in `packages/i18n`, so a version always means one text |
| Text pins | `test/templates.test.ts`: one hash per (type, locale, version) |
| Colours | `packages/tokens` (generated native theme) |

`{org}` and `{replyTo}` are filled from the sender, not from the fields, so the body and the footer cannot disagree.

**To change a text:** change the spec first, then the template, raise its `version` and add the new pin. The pin covers the layout lines too.

**Known gaps** (`pnpm --filter @gearlivo/email check:release` lists them; a test pins the list):

| Gap | Why |
|---|---|
| Every org type in `hi-IN` | No human translation yet |
| `return_due_soon` `en-IN` is draft | Its text points to a link v1 does not have; founder decision |
| `member_invite` `en-IN` is draft | The spec has a subject but no body |
| `link_issued` `en-IN` is draft | No spec gives the link titles; the one used is from the link page and needs the founder's yes |
| `action_status_changed` `en-IN` is draft | `subjectLine` is not defined, status labels are open (NTF-OQ-05) |
| Every platform type | The spec has no copy for them |

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `TEMPLATE_NOT_APPROVED` or `TEMPLATE_MISSING` | One of the gaps above. There is no fallback in v1 (NTF-013 is v1.x) | `src/templates.ts` | `type`, `locale` |
| `INVALID_FIELDS` or `INVALID_SENDER` | A line break, a bidi control or lone surrogate, a name with nothing visible, a serial over four characters, an unknown purpose, a link that is not https, a link in the footer, a phone with letters | The named fields; values are never reported | `fields` |
| `OPT_OUT_URL_REQUIRED` | An optional notice without its stop link | The caller | `type` |
| `permanent` with status 401 or 403 | Wrong or inactive API key, or an unverified sending domain. This is our setup, not the recipient: part D should alert and not treat the address as bad | Resend dashboard | `status`, `code` |
| `permanent`, code `invalid_idempotent_request` | A retry under the same key had different content, for example the address or wording changed | Part D: open a new attempt number | `code` |
| The same email twice | A retry more than 24 hours after the first call: Resend forgets the key then | Part D retry timing | `provider_message_id` |
| `retryable`, `quota_exceeded` | The daily or monthly send quota is used up | Part D: back off on our own schedule; Resend dashboard | `status`, `code` |
| Long subject | A long organization or model name. Spec §6.5 asks for 78 characters; nothing shortens values | `src/templates.ts` | `type` |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/tokens build
pnpm --filter @gearlivo/email test
pnpm --filter @gearlivo/email check:release
```

No test and no script calls Resend: the adapter takes `fetch` as a dependency.

**Setup before the first real send** (founder's account):

1. Verify two sending subdomains in Resend, with SPF, DKIM and DMARC (OPS-036). No MX for inbound (NTF-021).
2. Leave open tracking and click tracking **off** on both domains. It is a setting of the domain, not of a request (off by default).
3. Create an API key that can only send.
4. Pass the key and the two From addresses in from configuration.

## 7. Official docs used

Read on 2026-12-23.

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| Resend send email | REST | https://resend.com/docs/api-reference/emails/send-email | `POST /emails` with `from`, `to`, `subject`, `html`, `text`, `reply_to`, `headers`; answer `{ "id" }` |
| Resend introduction | REST | https://resend.com/docs/api-reference/introduction | Bearer key; a request with no `User-Agent` gets 403 |
| Resend idempotency keys | REST | https://resend.com/docs/dashboard/emails/idempotency-keys | `Idempotency-Key` header, up to 256 characters, kept 24 hours; 409 `invalid_idempotent_request` and `concurrent_idempotent_requests` |
| Resend errors | REST | https://resend.com/docs/api-reference/errors | Error types per status. That the type arrives in a `name` property of the body is **[unverified]** |
| Resend usage limits | REST | https://resend.com/docs/api-reference/rate-limit | `retry-after` and `ratelimit-reset` in seconds; quota errors are also 429 |
| Resend tracking | REST | https://resend.com/docs/dashboard/domains/tracking | Per domain, off by default |
| Resend unsubscribe headers | RFC 8058 | https://resend.com/docs/dashboard/emails/add-unsubscribe-to-transactional-emails | `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`; the URL must accept a POST |
| intl-messageformat | 12.2.1 | https://formatjs.github.io/docs/intl-messageformat | ICU plural, `ignoreTag` |

## 8. Decisions and why

- **A refused value means no email.** So names are accepted as long as the database holds them (counted in characters, as `char_length` does), and only characters that break a header, reorder text or show nothing are refused. The API does not refuse these yet.
- **Names that look like domains** ("Acme.in") are kept. In HTML they sit in an `<a>` with no `href`, so the visible and copied text are the same. Whether a given mail app then leaves them unlinked is **[unverified]**. The subject and the plain text cannot be protected.
- **Footer links** are refused when they have `://`, a known scheme such as `mailto:`, `www.`, or a domain followed by a path. A bare domain without a path is accepted, and so is "Ph:040".
- **No Resend SDK.** One `POST` does not need a dependency. `intl-messageformat` was already in the repo through `packages/i18n`.
- **The caller passes two From addresses**, not bare domains, so no mailbox name is invented here.
- **The purpose title `Receipt of your device`** is the string the link page already shows (`lnk.purpose.handover_ack`). The notifications spec has `{purposeTitle}` but no titles. Only this purpose is sent in v1 (NTF-057); the others are refused.
- **The one-click header is a promise to part J:** a `POST` from a mail client to the stop link must opt the contact out. A `GET` still changes nothing (NTF-035).
