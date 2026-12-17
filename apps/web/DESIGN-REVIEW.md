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
| DS-073 | The logo is the ink artwork on light and the `-dark` file in dark theme: horizontal 20 px in the expanded sidebar, mark 24 px in the rail and narrow top bar, stacked 48 px above sign-in and create workspace. |
