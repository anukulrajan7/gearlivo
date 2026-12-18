# Design review checklist (apps/web frame)

Parts of requirement IDs that jsdom cannot prove. Tick each in a real browser (or the Playwright run in T14). The component-level parts have Vitest tests named with the same ID.

| ID | Check by eye or in Playwright |
|---|---|
| SHT-016 | At 1536, 1280 and 1024 px the sidebar is 240 px wide; at 800 px it is a 56 px icon rail where each item shows a tooltip on hover and keyboard focus; at 600 px the sidebar is gone and "Open menu" opens a drawer. At 1536 the content is centred at 1440 px. |
| SHT-053 | At 200% text size, in dark mode and with reduced motion on: nothing clips in the sidebar, top bar or banner; the sync indicator keeps icon and word; nothing animates. |
| SHT-085 | With a support grant (when DS-081 exists): the bar stays above the top bar while the page scrolls and the window is resized across xl, md and below md. Without a grant the slot has zero height. |
| DST-004 | Emulate `prefers-color-scheme: dark`, load, then switch to light: the computed `--background` changes without a reload. |
| DST-010 | Computed body font-family starts with Inter and lists the Noto families; a serial uses JetBrains Mono; money, count and date use tabular numbers; a 500-weight Devanagari label computes to 600. |
| DST-012 | With reduced motion on, spinner, skeleton and dialog have zero animation and transition duration. |
| DST-046 | Measured boxes: every interactive element is at least 32 px high (inline text links excepted) and the primary action of a `PrimaryActionBar` at least 48 px. (Vitest only checks the `h-12` class of the sign-in primary.) |
| DST-050 | At 200% browser zoom the frame, sign-in, create workspace, invite and account pages show no clipped text and every action stays reachable. |
| DST-058 | The GSTIN field rule (error on the 15th character) belongs to the first screen with a GSTIN field, not this slice. |
| DS-073, SHT-077 | The logo is the ink artwork on light and the `-dark` file in dark theme: horizontal 20 px in the expanded sidebar, mark 24 px in the rail and narrow top bar, stacked 48 px above sign-in and create workspace. |

## Catalog screens (asset list, asset detail, add and edit asset, models)

| ID | Check by eye or in Playwright |
|---|---|
| CTT-046 | On the list, the detail header and the add form, every state and grade badge shows an icon and words; grayscale screenshots still tell Available, Out, In repair, Lost and Retired apart. The list does not repeat the badge colour as the only cue for a retired row. |
| CTT-047 | Type a serial that exists: the warning line under the field appears without moving the Save button, the field keeps focus, and a screen reader announces it once (polite, not on every keystroke after the first). |
| CTT-048 | Keyboard only: Tab reaches search, each filter, Show retired, a table sort button, a row link, paging, then the page action. On detail, Tab reaches Edit, Retire, Mark lost; Escape closes a dialog and focus returns to the button that opened it. |
| CTT-049 | Sign in as each role and compare to the matrix: owner and operations see Add asset and Models; warehouse sees Models read-only; technician sees the list and detail of assigned units only and no Models link. Operations has no Financial section and no Retire. |
| CTT-050 | At 1536, 1280 and 1024 px the list and detail are centred at 1440 px; at 800 px the list table scrolls inside its wrapper and the page does not; the detail goes to one column below lg with state, where, next step, financial, details, history in that order (DST-014). |
| CMD-005 | Turn the network off: Add asset, Save asset, Save model, Retire, Mark lost and Mark found keep their place, stay focusable and say "Needs connection" in words; the list and detail stay readable with "This may be out of date". |
| CMD-006 | After Retire, Mark lost or Mark found the page says "Saving…" and then the lifecycle line once the row arrives; there is no flash of the old state in between. |
| DST-014 | At 200% text size the detail header, state badges and action buttons wrap and nothing clips; the primary action stays reachable. |
| CAT-033, CAT-045 (deferred) | Derived-label filter (`label=`, `reservedWithinDays=`), derived chips and `StaleLabel` wait for the rental-golden-path replica data. Until then a link with `label=` shows the unfiltered list. Added 2026-12-17 (T11 review). |

## Settings screens (General and hours, Approvals)

| ID | Check by eye or in Playwright |
|---|---|
| WSP-S09 (720 px form) | At 1536, 1280 and 1024 px the General form stays at most 720 px wide (the build uses `max-w-[45rem]`, 720 px) and left-aligned under the header; at 800 px and below it fills the width and the seven weekday rows wrap (checkbox, day, two times) without clipping. |
| WSP-S09, DST-046 | The time fields are native `type="time"` inputs (the spec names `Switch` + `Select`; a `WeekHoursEditor` composite is a design-system request, spec section 5.y). Check that the browser's own time picker is keyboard-operable in Chrome, Safari and Firefox and that each field is at least 32 px high. |
| WSP-S09 | The timezone list is the browser's own list (400+ names in a Radix `Select`). Check that typing a few letters jumps to a zone and that the open list scrolls with the keyboard on a laptop screen. |
| WSP-S10 (880 px list) | The Approvals list is at most 880 px wide (`max-w-[55rem]`, 880 px); below `lg` a threshold field wraps under its row instead of squeezing the name. |
| WST-038, DS-044 | With a screen reader, the two locked rows read "Separation of duties: always on, cannot be changed" with the reason text after it, then the solo-owner line, then the count. The lock icon is next to the words "Always on", never alone. |
| WSP-023 (design-system gap) | Approval points use `Checkbox` with a visible row label where the spec names `Switch`; the primitive does not exist in `packages/ui-web` yet. Confirm the checked state is readable without colour (check mark) and ask DS to add `Switch` before the next settings screen. |
| WSP-021 | At 200% text size the timezone confirm and the leave-without-saving dialog wrap and both buttons stay reachable; "Stay and keep editing" has focus first. |
| DST-077 | `?lng=en-XA` on `/settings/general` and `/settings/approvals` at 1280 and 1024 px: no sideways scroll, no clipped label (the long point help text and the weekday labels are the likely offenders). Not added to `dst-077-en-xa-screens.e2e.ts` yet. |
| WSP-037 | The count "Self-approved this month" is 0 and not a link: no approval history exists to link to. Revisit when the approve commands and history land. |
