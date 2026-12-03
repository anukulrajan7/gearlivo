# Gearlivo outbound outreach playbook

- **Author role:** Outbound outreach specialist
- **Date:** 2026-10-29
- **Status:** Draft for founder review. Every rate, price and date below is an **assumption or hypothesis**, not a fact, unless it names a page I opened.
- **Read first:** `market-and-gtm.md` (positioning, pillars, free tools T1 to T6, ARPA), PRD §1, §2, §7, `scope-and-guardrails.md` §2, PLAN H-24 (7 languages).
- **Not read:** any employer material. This plan never touches the Gearlivo product repo and builds no email feature (see the sister file `outreach-agent-design.md`).

> **GATE B1 (applies to every line in this file):** no outreach email, DM, WhatsApp or SMS may be **sent** until the founder clears the employment/IP check. Researching, drafting and setting up accounts is allowed. The system ships with sending OFF (`SENDING_ENABLED=false`).
>
> **Also gated on B1 (per market-and-gtm):** publishing the landing page and free tools, which every email links to. So the real earliest send date is the **latest** of: B1 cleared, mailboxes warmed for 3 weeks, landing page and free tools live, privacy notice published.

---

## 1. Goal and funnel maths

### 1.1 What "INR 20,000 net per month" means here

"Net" = subscription revenue ex-GST, minus payment-gateway fees, minus the outreach stack cost. All figures are assumptions.

| Item | Value | Basis |
|---|---|---|
| ARPA (average revenue per paying org) | **INR 2,249 per month ex-GST** | market-and-gtm §8.2, 70% Starter (INR 1,499) and 30% Growth (INR 3,999). A hypothesis. |
| Gateway fee | about 2.36% | market-and-gtm §8.1(c), itself an assumption |
| Outreach stack cost | about INR 7,000 per month | the cost table in §5 (tool plus domains plus mailboxes; FX and mailbox prices not fully verified) |
| Revenue needed | (20,000 + 7,000) / 0.9764 = **about INR 27,650** | arithmetic |
| **Paying orgs needed** | 27,650 / 2,249 = 12.3, so **13 orgs** | arithmetic |

If you ignore the tool cost and fees and count net as plain revenue, the answer is 9 orgs (20,000 / 2,249). Plan for **13** and treat 9 as the lucky case. If you give a founding discount, the number goes up (see §9).

### 1.2 The funnel (all rates are ASSUMPTIONS)

I did not open any cold-email benchmark report, so I cite none. The rates below are my guesses, tied to market-and-gtm §5.8 where possible (activation 35%, activated-to-paid 30%, so signup-to-paid about 10% base, 15% optimistic).

| Stage | Conservative | Base | Optimistic |
|---|---|---|---|
| Contacted to positive reply ("send me more", "I'll try it") | 1.5% | 3% | 5% |
| Positive reply to trial started | 40% | 50% | 60% |
| Trial to paid | 6% | 10% | 15% |
| **Contacted to paid** | **0.036%** | **0.15%** | **0.45%** |
| **Contacts needed for 13 paid orgs** | about 36,000 | **about 8,700** | **about 2,900** |
| Trials needed (13 / trial-to-paid) | 217 | 130 | 87 |
| Positive replies needed | 542 | 260 | 144 |

### 1.3 Honest reading

1. The universe is small. market-and-gtm §1 guesses about 1,000 to 3,000 target businesses in India. Even in the **optimistic** case, 13 paid orgs from cold email alone needs almost the whole universe. In the **base** case it needs 3 to 8 times more businesses than exist.
2. So cold email by itself will **not** reach INR 20k net within 2 months of launch. In the base case, contacting 1,000 businesses yields about 30 positive replies, 15 trials and **1 to 2 paid orgs** (about INR 2,200 to 4,500 per month).
3. What the plan can do: build the first 5 to 10 paying orgs, which is the real proof the product needs, and feed the free tools, LinkedIn posts, communities and referrals (market-and-gtm §5). Outreach is one of four channels.
4. market-and-gtm §8.4 already says the base case reaches about INR 18,800 MRR at month 6, not month 2. INR 20k net in 2 months is the **optimistic** case. This playbook says so plainly rather than hiding it.
5. Hindsight check at week 14 (§12): if fewer than 3 trials have started from outreach by then, the cold channel is not working. Do not send more volume; fix the message or the ICP.

**Targets this playbook commits to (outreach channel only, weeks 8 to 16):**

| Metric | Floor | Target |
|---|---|---|
| Businesses contacted | 600 | 1,000 |
| Positive replies | 15 | 30 |
| Trials started | 8 | 15 |
| Paid orgs from outreach | 1 | 3 |

---

## 2. ICP filter and lead sources

### 2.1 ICP filter (from PRD §2.2 and market-and-gtm §1)

A business goes on the list only if **all** of these hold, based on public information:

1. Independent business in India that rents out laptops, desktops or monitors to other businesses (startups, events, training, offices). Not a retailer, not a refurbisher who does not rent, not a global brand.
2. Signs of 100 to 1,000 devices (public hints: "500+ laptops in stock", many cities, bulk-rental page). If unknown, mark `fleet_unknown` and rank lower.
3. A **business enquiry contact** the business itself has published for enquiries (see 2.3).
4. Not on the suppression list, not a competitor (Kivotex, RentInvoice and similar tools), not a past complainer.
5. Does not appear to be an employer-related or conflict-of-interest company (founder checks this with B1).

Skip: individuals, home sellers, consumers, and anyone who lists "no marketing calls/emails" on their page.

### 2.2 Lead sources, terms of use and status

"Opened" means I fetched the page on 2026-10-29. Where the fetch failed I say so and mark it **UNVERIFIED: treat as not allowed until the founder reads it**.

| Source | What I found | Allowed method | Status |
|---|---|---|---|
| **Company's own website** (contact, "enquiry", footer) | Not a third-party platform. The business published the address for enquiries. Check the site's own terms and `robots.txt` per site. | Manual reading, or a polite fetch of one contact page where `robots.txt` allows. Prefer role addresses (info@, sales@, enquiry@) over personal names. | **Allowed**, per-site check |
| **Google Search / Maps / Business Profile** | Google Terms (opened, policies.google.com/terms): bans automated access that violates machine-readable instructions such as robots.txt, bypassing protections, and scraping content that is not yours. It says services have separate service-specific terms; I did not open the Maps ones. | **Manual** reading of listings to find the business and its website. For structured data use the official Places API under its own terms (not opened: check caching and storage rules first). No scraping tools. | **Manual: allowed. Automated: only via official API, UNVERIFIED terms** |
| **IndiaMART** | Terms (opened, indiamart.com/terms-of-use.html): Section VI restricts "systematic retrieval" of content "to create or compile" databases or listings "whether through robots, spiders, automatic devices or manual processes" without written permission. Sections XI and VIII ban using the service to send spam or junk mail. | **Do not compile a lead list from IndiaMART, even by hand.** Use it only to learn which businesses exist and what they charge (research, as market-and-gtm §5.2 says). Find the business again on its own website or Google, and use only the contact published there. Do not email via IndiaMART. | **Restricted. Name discovery only** |
| **JustDial** | Page returned HTTP 403 when I tried; market-and-gtm also got 403. I could not read the terms. | Do not use until the founder has read the terms himself. | **UNVERIFIED: do not use** |
| **LinkedIn company pages** | User Agreement (opened, linkedin.com/legal/user-agreement) section 8.2: no software, scripts or bots to scrape or copy profiles or data; no unauthorized automated methods; no copying information obtained from the service without consent. | Founder reads company pages **manually** while logged in, only to find the company website. No scrapers, no automated connection requests, no copying personal profiles into a list. | **Manual viewing only. No automation. Do not copy people's data** |
| Industry associations, event exhibitor lists, public tender/vendor lists | Not opened. Terms differ per site. | Read each site's terms first. | **UNVERIFIED per site** |
| Bought or scraped email lists | Not a source. Breaks platform terms, DPDP purpose and notice duties, and tool policies. | None. | **Banned** |
| Partners' referrals and inbound (free tool users, waitlist) | The person asked or was introduced with consent. | Contact only within what they agreed to. | **Allowed, best quality** |

**Rule of thumb for the agent:** the lead record must have a `source_url` that is the business's **own** site or a page a human opened manually; and a `consent_basis` note (see 2.3). A row with no clean source is dropped.

### 2.3 Consent basis wording used on every lead row

- `public-business-enquiry-address`: role address published on the business's own site for enquiries.
- `public-named-owner-on-own-site`: a named person's address on the business's own site. Higher risk (personal data). Allowed only if the page presents it for business contact. Founder may choose to use role addresses only.
- `inbound-opt-in`: the person asked via a free tool or waitlist box.
- `referral-with-intro`: partner introduced them.

---

## 3. Compliance checklist

I could not open the DPDP Act or TRAI pages (HTTP 403 and 404). Everything under "India law" below is from general knowledge and is **UNVERIFIED**. **A lawyer must review it before B1 clears.** This is not legal advice.

### 3.1 India law (UNVERIFIED, get a lawyer to confirm)

| Law | What to do |
|---|---|
| **DPDP Act 2023** (personal data of individuals, even in B2B) | A named person's email is personal data. Be able to say: why we hold it (purpose: tell this business about Gearlivo), where it came from (public business enquiry page), and how to be erased. Keep only what the purpose needs (name, role, business email, source URL). Give a plain notice in the first email footer and a longer one on the site (the site notice is a GTM item, R12). Honour "delete me" quickly. Do not reuse the data for any other purpose. Confirm with the lawyer whether the "publicly available" exemption applies to a business-published address (my understanding: it is narrow, so do not rely on it). Confirm the current commencement dates and penalty levels, which I could not verify. |
| **IT Act 2000** | No unauthorized access, no bypassing logins or access controls, no scraping behind a login or against site terms. No impersonation, no fake sender names. |
| **TRAI rules (TCCCPR 2018)** (only if SMS or voice is ever used) | Promotional SMS and calls need registered sender headers/templates and DND checks. **This playbook uses no SMS or calls.** Do not add them without legal review. |
| **WhatsApp** | Do not cold-message on WhatsApp. WhatsApp Business policy needs prior opt-in; also market-and-gtm sets this as a later, consented channel. Only message people who gave their number and consent. |

### 3.2 Mailbox-provider rules (opened)

| Rule | Source | What it means for us |
|---|---|---|
| SPF and DKIM set up; DMARC published (policy can be `none`) for bulk senders; From domain aligned | Google bulk-sender page (support.google.com/a/answer/81126, opened); Yahoo sender best practices (senders.yahooinc.com/best-practices/, opened) | Set all three on the sending domain before any warm-up ends. Use DKIM 2048-bit where possible (Google says at least 1024; recommends 2048). |
| One-click unsubscribe: `List-Unsubscribe` header, `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, plus a visible link in the body | Both pages | Google and Yahoo apply this to bulk senders (Google: more than 5,000 messages a day to Gmail; Yahoo's page gives no number). We will send far less, but we copy the rule anyway. **Check in the tool's settings that it adds the header.** I could not confirm this for any tool from its pricing page. |
| Spam rate below 0.3% (Google recommends below 0.10% and never reaching 0.30%) | Google page; Yahoo page | Our stop rule is stricter (§10). |
| Honour unsubscribes within 2 days | Yahoo page (Google's page did not state it) | We honour them the same day, by hand if needed. |
| Valid PTR/reverse DNS and TLS | Google page | Handled by the tool's or mailbox provider's servers; verify in their docs. |

### 3.3 Content and sending rules (our own, simple)

- [ ] Real sender name and a real reply-to that the founder reads. No fake "Priya from team".
- [ ] Say in the first line how we found them ("your website lists this address for enquiries").
- [ ] One link only in touch 1 (the free tool). No attachments. Plain text.
- [ ] Footer: sender name, Gearlivo, postal address (founder decides which address; do not use an employer address), one-line unsubscribe ("Reply STOP and I will remove you"), and the tool's unsubscribe link.
- [ ] No tracking pixels, no open tracking. Click tracking off by default; links go straight to the page (verify the tool can turn both off).
- [ ] No claims of ticketing, chat, helpdesk, email features, GPS, GST filing, or "only product with QR" (market-and-gtm §4).
- [ ] Do not claim features that are not live. Say "early access" until the product is live.
- [ ] Hosting-in-India and export claims only after the CTO confirms (market-and-gtm objection table).
- [ ] One master suppression list (design doc §5), checked before every batch.
- [ ] Every batch approved by the founder (human gate).
- [ ] B1 cleared in writing, date recorded.

---

## 4. Deliverability setup (steps for the founder; nothing here is done yet)

1. **Buy 2 separate sending domains** that are not the product domain (for example a "try" or "get" variant of the brand, not gearlivo's main site). Use a different registrar login than the product if possible. A separate domain protects the product site's reputation if a campaign goes badly. Check the domain name is not confusing or deceptive: its web page must say who you are.
2. **Put a simple web page on each sending domain** that redirects (301) to the Gearlivo site or shows a one-line "we are Gearlivo" with the privacy notice.
3. **Create 2 to 3 mailboxes per domain** (4 to 6 total) on a normal business mail provider (Google Workspace, Zoho or similar; I did not verify current prices). Use the founder's real name on 1 or 2 and a role mailbox (for example "hello") on the others. One human reads them all.
4. **DNS for each domain:** SPF, DKIM (2048-bit if offered), DMARC with `p=none` and an `rua` report address at first, move to `quarantine` after 4 clean weeks. Check with a free DNS checker.
5. **Sign up to Google Postmaster Tools** for each domain (free) to watch spam rate, once volume is enough to show data.
6. **Connect mailboxes to the sending tool and turn on warm-up** for at least 3 weeks before the first real send (a conservative rule of mine; the tools' own guidance, which I could not verify from pricing pages, may differ).
7. **Volume ramp per mailbox:** start with 5 per day, add about 5 per week, **cap at 20 to 25 cold emails per mailbox per day**. With 6 mailboxes that is at most about 120 to 150 per day. We stay far under this.
8. **Plain text only.** No images, no HTML templates, no logos. Open tracking off. Link tracking off.
9. **Verify addresses before sending.** Use the tool's verifier or a verifier you trust; do not send to unverified guesses. Never guess email patterns (for example `firstname@`).
10. **Send in business hours, Monday to Friday**, in India time, spread randomly.
11. **Seed test:** before the first batch, send to 3 or 4 of the founder's own addresses at different providers (Gmail, Outlook, Yahoo) and check inbox placement and the unsubscribe header.

---

## 5. Tool comparison and recommendation

All prices were read from each vendor's pricing page on 2026-10-29. All show "$" (USD assumed; only Lemlist stated its currency). INR conversion uses **INR 88 per USD, my assumption**, and does not include GST or reverse-charge tax on foreign services.

| | **Instantly** (instantly.ai/pricing, opened) | **Smartlead** (smartlead.ai/pricing, opened) | **lemlist** (lemlist.com/pricing, opened) | **Apollo** (apollo.io/pricing, opened) | **Brevo** (brevo.com/pricing) |
|---|---|---|---|---|---|
| Entry plan | Growth: $47/mo monthly, $37.6/mo annual (about INR 4,100 / 3,300) | Base: $39/mo monthly, $32 annual (about INR 3,400 / 2,800) | Email: $69/mo monthly, $55 annual, stated as billed in $, EUR or GBP (about INR 6,100 / 4,800) | Page listed Free, Basic, Professional, Custom but **no prices** appeared | **Page did not load any content. Not assessed** |
| Limits on that plan | 1,000 uploaded contacts, 5,000 emails per month, unlimited email accounts | 2,000 contacts, 6,000 sends per month, unlimited mailboxes (FAQ) | Unlimited contacts (table), 50,000 emails per month | No sending caps listed | n/a |
| Warm-up | Included, "unlimited warm-up" on Growth | Page mentions "AI Warmups" and a "Warmup Pool"; **per-plan inclusion not confirmed** | Included | Page says warm-up, domains and mailboxes use credits; no limits given | n/a |
| Inbox rotation | Unlimited accounts per campaign (rotation not described on the page I read; confirm in docs) | Unlimited mailboxes (rotation not described; confirm) | Senders unlimited; rotation not described | Not described | n/a |
| Unsubscribe handling | Not stated on pricing page | Not stated | **Included** (stated) | Not stated | n/a |
| API | Docs say API v2 manages accounts, campaigns, leads and lists, webhooks (developer.instantly.ai, opened). **Which plans include API: not stated** | "API & Webhooks" in the comparison table; per-plan inclusion unclear | **Included** on Email plan | **Custom plans only** (page statement) | n/a |
| India fit | USD billing | USD billing | USD billing | Page did not state INR | Not verified |
| Notes | Pricing page contradicted itself on some bundle prices. Cheapest page with explicit unlimited accounts + warm-up | Cheapest list price and biggest contact cap, but least confirmed on warm-up/API | Most expensive; adds multichannel (LinkedIn/phone) which we do not want | API too costly for a solo founder | Brevo is mainly a newsletter/transactional service. I could not open its terms or anti-spam policy, so I cannot say it permits cold outreach. Treat as **not suitable until read** |

### Recommendation

**Instantly, Growth plan, monthly billing (cancel any time), about $47 per month, about INR 4,100.**

Why:
- Explicit unlimited email accounts and warm-up at the lowest tier.
- A documented API v2 for campaigns and leads, which the agent design needs. **Before paying, confirm in the API reference that Growth includes API access** (not stated on the pricing page I read). If it does not, use Smartlead Base (about $39) after confirming the same thing.
- 1,000 uploaded contacts and 5,000 emails per month fit our whole plan: 1,000 leads x 4 touches = 4,000 emails over about 8 weeks.
- No multichannel features that tempt us into LinkedIn automation (banned, §2.2).

Backup: **Smartlead Base**, if Instantly API access is Growth-excluded or its contact cap bites. Skip lemlist (cost) and Apollo (API only on Custom). Skip Brevo until its policy is read.

### Monthly cost estimate (assumptions; this is the "INR 7,000" used in §1.1)

| Item | INR per month |
|---|---|
| Instantly Growth (monthly) | about 4,100 |
| 2 domains (about INR 1,000 to 1,500 per year each, my estimate) | about 200 |
| 4 to 6 mailboxes (about INR 150 to 400 each, **not verified**) | 600 to 2,400 |
| Email verification credits (if not in tool) | 0 to 500 |
| **Total** | **about 5,000 to 7,500** (plan with INR 7,000) |

GST/reverse-charge on the foreign tool may add up to 18%; ask the CA.

---

## 7. Sequence design (4 touches over 14 days)

**Principles:** plain text, short, one idea, offer a free tool, no hard sell, no fake familiarity. Each email says how we found them. All claims must be true on the send date. Until the product is live, call it "early access".

| Touch | Day | Hook (free tool) | Goal |
|---|---|---|---|
| 1 | Day 1 | QR label generator (T1) | Get a click or a reply |
| 2 | Day 4 | Inventory sheet (T4) with the duplicate/missing-serial checker | Different tool, same pain |
| 3 | Day 8 | Both tools plus one sentence on Gearlivo | Show what the tools lead to |
| 4 | Day 14 | Short "last note" with the tools; offer to stop | Close the loop politely |

Stop the sequence for that lead at the first reply of any kind, unsubscribe, bounce or complaint. Business days only.

**Personalisation slots (fill only from public info, max 2 per email):**

| Slot | Example | Where it comes from |
|---|---|---|
| `{first_name}` or "team" | "Rahul" or "team" | Their own site. Use "team" if only a role address |
| `{business}` | "Acme IT Rentals" | Site title |
| `{city}` | "Pune" | Site or listing |
| `{observed}` | "you list laptops for events and training" | One real line from their site |
| `{how_found}` | "your website lists this address for enquiries" | Match the `consent_basis` |
| `{sender_name}`, `{sender_address}` | Founder's details | Config |

The agent must drop the lead rather than invent a slot value.

### Touch 1 (English)

Subject: `Free QR labels for {business}'s laptops`

```
Hi {first_name},

I found {business} because {how_found}. I saw that {observed}.

I'm building Gearlivo, rental operations software for Indian IT rental
businesses (early access, not launched yet). While building it I made a
free tool that turns a list of serial numbers into printable QR labels.
It runs in your browser, needs no login, and the PDF is yours to keep:

{t1_link}

If it saves you an hour, good. If you'd like to know what we are
building, just reply and I'll explain in two lines. No reply needed
otherwise.

{sender_name}
Gearlivo, {sender_address}
You are getting this one-time note because {how_found}. Reply STOP and
I will remove you and delete your details. Unsubscribe: {unsub_link}
```

### Touch 1 (Hindi variant)

Founder or a native reviewer must check the wording before use (market-and-gtm R11 asks for human review of all language copy; the 7-language rule H-24 starts with Hindi).

Subject: `{business} ke laptops ke liye free QR label`

(Use the Devanagari subject below if the lead's site is in Hindi; otherwise the Roman-script subject above is easier to read on a phone.)

Devanagari subject: `{business} के लैपटॉप के लिए फ्री QR लेबल`

```
नमस्ते {first_name} जी,

मुझे {business} इसलिए मिला क्योंकि {how_found_hi}। मैंने देखा कि {observed_hi}।

मैं Gearlivo बना रहा हूँ। यह भारत के IT रेंटल व्यवसायों के लिए रेंटल
ऑपरेशंस सॉफ़्टवेयर है (अभी अर्ली एक्सेस, लॉन्च नहीं हुआ)। इसे बनाते समय मैंने एक फ्री टूल बनाया है:
सीरियल नंबर की सूची से प्रिंट करने लायक QR लेबल। यह ब्राउज़र में चलता है, लॉगिन नहीं चाहिए,
और PDF आपकी अपनी रहती है:

{t1_link}

अगर यह आपका एक घंटा बचा दे तो अच्छा। अगर आप जानना चाहें कि हम क्या बना रहे हैं,
तो बस जवाब दें, मैं दो लाइन में बता दूँगा। वरना जवाब देना ज़रूरी नहीं।

{sender_name}
Gearlivo, {sender_address}
आपको यह एक बार का संदेश इसलिए मिला क्योंकि {how_found_hi}। हटाने के लिए STOP लिख दें;
मैं आपका नाम और ईमेल हटा दूँगा। Unsubscribe: {unsub_link}
```

Send the Hindi version only to leads whose site is in Hindi or whose notes say Hindi is preferred. Other six languages follow in the order of waitlist demand.

### Touch 2 (Day 4)

Subject: `Re: Free QR labels for {business}'s laptops` (a real reply-to-self thread is fine; do not fake "Re:" if touch 1 was not actually sent from that mailbox. Use `A free laptop stock sheet for {business}` instead.)

```
Hi {first_name},

One more free thing, then I'll leave you alone for a few days.

This is a laptop stock sheet (serial, make, model, purchase date,
condition, location, accessories) with a checker. Drop in your file and
it lists duplicate serials, missing serials and bad dates. It all runs
in your browser; nothing is uploaded.

{t4_link}

{sender_name}
Reply STOP to be removed. Unsubscribe: {unsub_link}
```

Rule for the drafting agent: never add statistics we have not measured.

### Touch 3 (Day 8)

Subject: `What the labels and sheet lead to`

```
Hi {first_name},

In case the two free tools were useful (QR labels: {t1_link}, stock
sheet: {t4_link}): they are the first steps of Gearlivo.

Gearlivo is for rental businesses that need to prove which laptop is
with which customer and in what condition. Your staff scan the QR,
record a short video at handover, and swaps and returns are checked
against that record. It works in Hindi and other Indian languages and
offline. We are in early access and I am looking for a few businesses
with 100+ devices to try it.

If that is not you, or not now, no problem.

{sender_name}
Reply STOP to be removed. Unsubscribe: {unsub_link}
```

(Features named here must be in the launch scope. Check against the PRD before send; remove "offline" or any language that is not shipped at that date.)

### Touch 4 (Day 14)

Subject: `Closing the loop, {business}`

```
Hi {first_name},

Last note from me. The QR label tool ({t1_link}) and the stock sheet
({t4_link}) are free to keep either way.

If proving who holds which laptop is a real headache for {business},
reply "yes" and I will send you early access with a 30-day free trial,
no card. If not, I will not write again.

{sender_name}
Reply STOP to be removed. Unsubscribe: {unsub_link}
```

---

## 8. Founding-customer offer (B1-GATED: do not publish or send before B1 clears)

**Wording to use when B1 clears and the product slice is live. Replace each hypothesis with real terms first.**

> **Founding customers.** We are inviting the first 15 rental businesses to run Gearlivo. You get a 30-day free trial with no card. If you continue, your Starter or Growth price is **locked for 12 months**, even when our list price changes. I will help you import your first sheet by email or a written guide, and you can tell me directly what to fix. In return we ask for honest feedback and, if you are happy, a short testimonial you approve before we use it.

Rules:
- Only say "first 15" if you will truly stop at 15.
- Do not promise a Tally integration, GST filing, tax invoices, or any feature not shipped (market-and-gtm §4).
- Pricing numbers (Starter INR 1,499, Growth INR 3,999) are hypotheses (PRD §7.1). Show "plus 18% GST".
- No big discount in the base plan: it would raise the paying orgs needed (§9).
- The 30-day trial and the 45-day extension follow market-and-gtm §3.

---

## 9. Sensitivity: what a discount does to the 13-org target

| Offer | ARPA ex-GST | Orgs for INR 27,650 revenue |
|---|---|---|
| List (70/30 mix) | 2,249 | 13 |
| 100% Starter | 1,499 | 19 |
| 20% founding discount for 12 months | 1,799 | 16 |
| Growth-heavy mix (50/50) | 2,749 | 11 |

This is why the offer is a price-lock, not a discount.

---

## 10. Reply-handling playbook (founder replies personally; no auto-replies that pretend to be human)

All replies come to the founder's inbox. Within 1 working day for positive replies, same day for STOP and angry replies. The tool may mark a lead "replied" and stop the sequence; it sends nothing else on its own.

| Reply type | What to do | Template (edit before sending) |
|---|---|---|
| **Interested** ("send details", "how much?") | Reply within a day, plain text, one link. Ask one question (how many devices, which city). Offer the trial link and, if B1-gated offer is live, the founding terms. Log in the lead sheet. | "Thanks {name}. Here is the early-access link: {link}. 30 days free, no card. How many laptops do you rent out today? That helps me set up the sample sheet." |
| **Not now / later** | Thank them, set a reminder (60 to 90 days), mark `snooze_until`, stop the sequence. Do not re-add until then. | "Understood. I will check back in about 3 months. The free tools stay free in the meantime." |
| **Unsubscribe / STOP / "remove me"** | Add to the master suppression list **today** (email AND domain if they ask), unsubscribe in the tool, delete their personal details from the lead sheet except the suppression entry (email hash is enough), confirm in one line. Never argue. | "Done. You are removed and I have deleted your details. Sorry for the interruption." |
| **Angry / "how did you get my email?" / "this is spam"** | Stay calm and short. Apologise, say exactly where the address came from (the `source_url`), remove and suppress them, delete their details. Do not defend. If they mention a lawyer, a legal notice, the police, DPDP, or a platform, **stop all sending**, keep the thread, and talk to a lawyer before replying further. | "Sorry about that. I found this address on {source_url}, where it was listed for business enquiries. I have removed you and deleted your details. You will not hear from me again." |
| **Wrong person / forward** | Thank them. Ask if they would like the note forwarded; do **not** email the person they name unless they give consent or the person's own site lists the address. | |
| **Out-of-office / auto-reply** | Ignore; tool should not count it as a reply. Do not re-send. | |
| **Competitor / journalist / other** | Treat as not-a-lead; no further sends; suppress. | |

Every complaint (angry, spam flag, legal word) is logged with date and cause, and reviewed in the weekly metrics.

---

## 11. Weekly metrics and stop rules

Review every Monday (30 minutes) using the digest from the agent design. Numbers are per week and per cumulative campaign.

| Metric | Healthy | Warning | **STOP / pause** |
|---|---|---|---|
| Bounce rate (hard bounces / sent) | below 2% | 2% to 3% | **above 3%: pause the sending mailbox/campaign, clean the list, re-verify** |
| Spam complaints (provider-reported or Postmaster Tools) | below 0.1% | 0.1% to 0.3% | **at or above 0.1%: pause and review; at or above 0.3%: stop all sending for 2 weeks and rebuild** (Google: stay below 0.10%, never reach 0.30%) |
| Unsubscribe rate | below 1% | 1% to 2% | **above 2%: stop and fix targeting or copy** |
| Angry replies | 0 | 1 | **2 in a week, or any legal threat: stop all sending** |
| Positive reply rate (after at least 200 sends) | at least 2% | 1% to 2% | **below 1% after 300 sends: stop, change the message or ICP** (my X = 1%, an assumption) |
| Any reply rate (all replies except auto) | at least 5% | 2% to 5% | below 2% after 300 sends: check deliverability first (seed test) |
| Inbox placement seed test | inbox | some in spam | **mostly spam: pause and fix DNS/warm-up** |
| Domain health (Postmaster) | good | declining | bad: pause that domain |
| Trials from outreach (cumulative) | on plan (§1.3) | below 50% of plan at week 12 | **fewer than 3 by week 14: do not add volume** |

Also track by hand: open-to-trial path via the free tools (landing analytics), trials started, activated workspaces, paid orgs, MRR, hours spent.

**Global kill:** `SENDING_ENABLED=false` (design doc). Any of: B1 not cleared; a legal complaint; a provider warning; the founder unwell or busy. Pausing is always safe.

---

## 12. 16-week calendar (matches the launch date)

> Superseded 2026-12-03 (founder): launch re-planned to mid-January 2027 (docs/specs/PLAN.md H-37). The calendar below is the original plan; shift each week by the same offset once the launch date is set (to re-date).

**Launch = Monday 2026-12-28 (start of week 9)**, about 2 months after today (2026-10-29). "Two months after launch" ends around 2027-02-28, just after week 16. Weeks start on Mondays. Founder time is about 6 to 8 hours a week (market-and-gtm §5.7).

| Wk | Starts | Phase | Outreach tasks | Gate |
|---|---|---|---|---|
| 1 | Nov 2 | Prep | Read this playbook; start the B1 check; lawyer review request for DPDP and notice wording; decide tool (confirm API on Growth) | B1 in progress |
| 2 | Nov 9 | Prep | Buy 2 sending domains; create mailboxes; set SPF, DKIM, DMARC; one-page redirect | none sent |
| 3 | Nov 16 | Prep | Sign up to the tool; connect mailboxes; **start warm-up** (no outreach, tool's warm-up pool only; founder decides if that is ok before B1); start lead research for city 1 | warm-up only |
| 4 | Nov 23 | Prep | Lead research: 150 clean leads (city 1, e.g. Delhi NCR); founder spot-checks 20; privacy notice text drafted | none sent |
| 5 | Nov 30 | Prep | Research 150 more (cities 2 and 3); drafts for touches 1 to 4 reviewed; Hindi copy checked by a native reader; free tools T1 and T4 built (per GTM) | none sent |
| 6 | Dec 7 | Prep | Dry run: agent drafts for 20 leads, founder approves in the sheet, **push to tool as draft with sending off**; seed-test addresses ready | none sent |
| 7 | Dec 14 | **B1 decision** | If B1 cleared and landing page and tools are live and notice published: seed test. If not cleared: hold everything and keep warm-up running; the calendar slides by the same number of weeks | **B1 check** |
| 8 | Dec 21 | Pilot | Send touch 1 to 40 leads (founder approves batch). Check bounce, placement, replies daily | B1 + approval |
| 9 | Dec 28 | **LAUNCH** | Public launch (per GTM). Touch 1 to 100 new leads per week; touches 2 to 4 follow the schedule. Reply to everyone personally | approval per batch |
| 10 | Jan 4 | Scale to plan | 100 new leads; first weekly review of all stop rules; fix copy if reply rate under 2% | review |
| 11 | Jan 11 | Run | 100 new leads; first founding-offer invitations to positive repliers | review |
| 12 | Jan 18 | Run | 100 new leads; **mid-point check** vs targets (§1.3); LinkedIn, community and partner work continues in parallel | review |
| 13 | Jan 25 | Run | 100 new leads (cities 4 and 5); ask first trial users for a testimonial | review |
| 14 | Feb 1 | **Decision point** | If under 3 trials from outreach, stop adding volume and fix message/ICP. If fine, continue | stop rule |
| 15 | Feb 8 | Run / convert | 50 to 100 new leads; chase trial-to-paid by hand (reply personally, no automation) | review |
| 16 | Feb 15 | Wrap | Last wave of touch 1 (so touch 4 lands before Feb 28); delete or archive old lead data per retention rule; write the retrospective: funnel actuals vs §1.2 | review |

Total new leads in weeks 8 to 16: about 40 + 100 x 6 + 75 = 715 to 1,000, matching the 1,000-contact cap of the recommended plan. **If B1 clears late, nothing speeds up**: sending starts only after warm-up, tools live and approval. Slide the sheet, do not skip steps.

---

## 13. Open items and unverified claims (summary)

| Item | Status |
|---|---|
| DPDP Act, IT Act, TRAI wording and penalties | Could not open (403/404). UNVERIFIED. Lawyer review required before B1. |
| JustDial terms | Fetch returned 403. UNVERIFIED. Not used. |
| Google Maps/Business Profile service-specific terms and Places API storage rules | Not opened. |
| Brevo pricing, terms and anti-spam policy | Pages returned titles only. Not assessed. |
| Instantly, Smartlead API per plan; unsubscribe header, open-tracking off; rotation | Not stated on the pages I read. Confirm in tool docs before paying. |
| Pricing currency | Pages show "$" (only lemlist named a currency). INR 88 per USD is an assumption. |
| Mailbox provider and domain prices | Not opened; estimates only. |
| Cold-email benchmark rates (reply, positive reply, conversion) | None opened. All are assumptions. |
| IndiaMART quotes | Taken from a fetch summary of the terms page; the founder should re-read Sections VI, VIII and XI himself. |
