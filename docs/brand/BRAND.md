# Gearlivo brand: logo and usage

> **Status:** draft v0.1, 2026-10-30. **"Gearlivo" is a provisional working name. A trademark and domain check is pending** (PRD "Brand status", DS-OQ-01). Every file here assumes the name may change. The mark is a G, so a rename means redrawing the mark, not just the wordmark.
>
> **Palette:** Ink + Indigo on Radix Colors v3 ([ADR-0015 amendment](../architecture/adr/0015-ui-stack-and-tokens.md), DS-057). The logo uses **ink only**.
>
> **Look at it:** open [`preview.html`](preview.html) directly in a browser. It needs no network.

## 1. Summary

| | Direction | One line | Verdict |
|---|---|---|---|
| **A** | **Finder-G** | A G drawn on the 7 × 7 module grid of a QR finder pattern: ring, gap, 3 × 3 centre block, with the ring opened and bridged to the centre. | **Recommended** |
| B | Hinge | An open laptop seen from the side: flat deck plus raised lid makes a tick. | Explored |
| C | Handover | Two custody rings overlap; the solid square they share is the handover moment. | Explored |

**Why A.** It is the only direction that comes from something the product physically does. Every laptop gets a QR label, and staff scan the finder squares many times a day. So the mark rhymes with the label it sits on, and needs no explanation.

It is also the most robust technically:
- **One shape:** a single closed contour.
- **Built on the 8-unit grid:** 7 modules × 8 = 56.
- **Pixel-snaps exactly at 16 and 32 px:** 2 px and 4 px modules.
- **Holds up at 6 mm** in 1-colour thermal print.
- **Fits a circle mask** without cropping.

It avoids the clichés (no gear, no swoosh, no shield-check). It also reads as a letter, so it doesn't need the wordmark next to it in the launcher or the favicon.

**Why not B.** The concept is charming, but at 16 px it reads as a slash or a generic tick, and a tick is one step from the "check" cliché. Its two parts also leave the mark lopsided, and it gets thin inside a circle.

**Why not C.** The story is clear, but overlapping shapes is a crowded logo category. At 16 px the two rings merge into a blob, and the shape has no tie to "laptop" or "QR".

## 2. Files

All files are hand-authored SVG with a `viewBox`. They contain no raster images, no `<text>` and no fonts. The wordmark is drawn as stroked monoline centrelines (see §4).

| File | What | Use |
|---|---|---|
| `logo-mark.svg` | Finder-G, ink `#21201c` | Default mark on light surfaces |
| `logo-mark-dark.svg` | Finder-G, `#eeeeec` | Dark theme, ink surfaces |
| `logo-mark-black.svg` | Finder-G, `#000000` | **QR labels**, print, stamps, 1-colour |
| `logo-wordmark{,-dark,-black}.svg` | "gearlivo" monoline wordmark | Where the mark is already present nearby |
| `logo-lockup-horizontal{,-dark,-black}.svg` | Mark + wordmark, side by side | **Default lockup**: app header, landing nav, PDFs |
| `logo-lockup-stacked{,-dark,-black}.svg` | Mark above wordmark | Square spaces: splash, login card, social avatar fallback |
| `app-icon-background.svg` | 108 dp solid ink | Android adaptive icon, background layer |
| `app-icon-foreground.svg` | 108 dp, sand.1 mark at 46 dp | Android adaptive icon, foreground layer |
| `app-icon-monochrome.svg` | 108 dp, same geometry, black (alpha only) | Android 13+ themed icon layer |
| `favicon.svg` | 16 px grid, pixel-snapped, switches colour with `prefers-color-scheme` | Browser tab |
| `powered-by-badge.svg` / `powered-by-badge-dark.svg` | "powered by [mark] gearlivo", neutral pill | Secure-link page and PDF footers |
| `directions/a-finder-g.svg`, `b-hinge.svg`, `c-handover.svg` | One lockup per explored direction | For the founder decision only |
| `preview.html` | Self-contained board of all of the above at real sizes | Review |

"Light" means *for light backgrounds* (ink artwork). "Dark" means *for dark backgrounds* (light artwork).

**Still to export at build time** (not done here, because the repo is docs-only):
- `favicon.ico` (16/32/48) and `apple-touch-icon.png` (180 px, mark on an ink tile).
- Android `mipmap-anydpi-v26/ic_launcher.xml`: convert the three app-icon SVGs with Android Studio > Vector Asset.
- Play Store 512 px PNG.
- Open Graph image.

## 3. The icon grid (Finder-G)

```
 module = 8 units, mark = 7 × 7 modules = 56 × 56 units

   0  1  2  3  4  5  6  7
 0 ██ ██ ██ ██ ██ ██ ██      top bar runs full width; its right end is the G's terminal
 1 ██ ·  ·  ·  ·  ·  ·       mouth: rows 1–2 of column 6 are open
 2 ██ ·  ██ ██ ██ ·  ·
 3 ██ ·  ██ ██ ██ ██ ██      bridge: row 3, column 5 joins the centre block to the right column
 4 ██ ·  ██ ██ ██ ·  ██
 5 ██ ·  ·  ·  ·  ·  ██
 6 ██ ██ ██ ██ ██ ██ ██
```

**Corner radii:**
- Outer ring corners: **14** units. The inner ring corners are **6**, which makes them concentric (14 − 8 = 6).
- Centre block, terminal and bridge-end corners: **4** units.
- The two concave notches where the bridge meets the block are **square**, so the join stays sharp.

**Shape:** a single closed path, with no overlaps, strokes or masks.

**Optical checks:**
- **Ring corners:** concentric radii keep the stroke visually even. An earlier draft used an inner radius of 4, and its corners looked heavy.
- **Weight on the right:** the open mouth makes the right side lighter. In the launcher icon the mark is nudged **0.5 dp right** to compensate. In the logo files it is not nudged; there the lockup gap does the balancing.
- **Corner extremes:** at 46 dp in the launcher, the tight top-right terminal corner is the farthest point from centre, at **31.5 dp**. That is inside the **33 dp** safe radius (66 dp safe zone). The rounded corners sit at 28.1 dp.

**Why the bridge is on row 3.** I tried three bridge positions (preview iteration sheets):

| Variant | Bridge rows | Result |
|---|---|---|
| Centre ("mid") | row 3 | Reads best as a G, keeps the finder signature. **Chosen.** |
| 2-row | rows 3–4 | Breaks the scanner ratio on every row, but the stepped block looks like a folder icon |
| "low" | row 4 | Reads as an L inside a box |
| "flush" | rows 2–4 | Loses the finder resemblance |

**QR-scanner note (important for labels).** A QR finder pattern is detected by its 1:1:3:1:1 dark/light run ratio. The chosen mark keeps that ratio on row 4 and down the centre columns. On its own it cannot decode, because a QR code needs three finders in an L. But a fourth look-alike near a real code can, in theory, confuse candidate selection. So:

1. On labels, place the mark **outside the QR quiet zone** (at least 4 QR modules from the code). Use a different size from the code's own finders: on the reference label, the mark is 6 mm and the finders are about 4.8 mm.
2. **Before the label template ships, scan-test** it with the production scanner (ML Kit through the RN camera) at 0°, 90°, 180° and 270°, on thermal and laser prints. If it fails, fall back to the 2-row bridge variant, which breaks the ratio in every row.

### Wordmark

Lowercase "gearlivo" is drawn on its own monoline system. It is not a font, so it never depends on Inter being installed.

| Metric | Units (in lockup) |
|---|---|
| x-height | 28 (exactly half the mark) |
| Ascender / descender | 40 / 12 |
| Stroke | 6.5 (the mark's module is 8, so the mark stays the heavier element) |
| Bowl width | 26 |
| Bowl corner radius | 8 (centreline): soft squares that echo the mark's module corners |
| Tracking | 4.5, with optical kerning on r-l (−1.5), i-v (−0.5) and v-o (−2) |

Two details tie the wordmark to the mark:
- **The dot on the i** is a square module, the same shape as a QR module.
- **The a and g are single-storey and closed**, so they repeat the ring-and-stem logic of the mark.

**Lockup geometry:**
- **Horizontal:** mark 56, gap 16 (two modules), wordmark baseline at y = 42, so the x-height (14 to 42) is centred on the mark. Ascender and descender stay inside the mark's height. Size 261 × 56.
- **Stacked:** the mark is centred above the wordmark with a 16-unit gap. Size 189 × 124.

Because the wordmark uses strokes, before sending artwork to a sign maker or print vendor, run **Outline stroke** (Figma / Illustrator) so the file becomes fills only. Web, Android vector drawables and PDF renderers handle the strokes as they are.

## 4. Colour

The logo is **ink, and only ink**. There is no second colour.

Hex values below were verified against the official Radix source (`radix-ui/colors`, `src/light.ts` and `src/dark.ts`) on 2026-10-30. They match the design-system spec Appendix A.5.

| Role | Radix v3 step | Hex | Used for |
|---|---|---|---|
| Logo on light | `sand.12` | `#21201c` | `logo-*.svg`, launcher background |
| Light surface | `sand.1` | `#fdfdfc` | Page; launcher foreground (mark) |
| Logo on dark | `sandDark.12` | `#eeeeec` | `logo-*-dark.svg` |
| Dark surface | `sandDark.1` / `sandDark.2` | `#111110` / `#191918` | Dark page / dark card; dark badge fill |
| Badge text (light / dark) | `sand.11` / `sandDark.11` | `#63635e` / `#b5b3ad` | "powered by" |
| Badge border (light / dark) | `sand.6` / `sandDark.6` | `#dad9d6` / `#3b3a37` | Decorative only; no contrast requirement |
| Print | n/a | `#000000` | `logo-*-black.svg`: labels, thermal, laser, stamps |
| Marketing hero only | `indigo.9` | `#3e63dd` | **Background** of the one hero band, never the logo itself |

**Rules:**
- **Never colour the logo** indigo (`indigo.*`), any status colour (`grass`, `amber`, `tomato`, `blue`) or `violet` (AI). Those colours carry meaning in the product, and a coloured logo would dilute it.
- **On the indigo hero band**, use the `-dark` artwork (`#eeeeec` on `#3e63dd` = **4.48:1**). Ink on indigo.9 is only 3.13:1, so don't use it there.
- **On photos**, place the logo only on a solid sand.1 or sand.12 panel.

### Contrast (WCAG 2.1 SC 1.4.11 non-text contrast, needs ≥ 3:1)

Computed with the WCAG relative-luminance formula.

| Use | Pair | Ratio | 3:1 |
|---|---|---|---|
| **Mark on sand.1 (light page)** | `#21201c` on `#fdfdfc` | **16.02:1** | pass |
| Mark on white card | `#21201c` on `#ffffff` | 16.30:1 | pass |
| Mark on sand.3 (muted) | `#21201c` on `#f1f0ef` | 14.32:1 | pass |
| **Dark mark on sandDark.1 (dark page)** | `#eeeeec` on `#111110` | **16.26:1** | pass |
| Dark mark on sandDark.2 (dark card) | `#eeeeec` on `#191918` | 15.14:1 | pass |
| **Dark mark on sand.12 (ink surface)** | `#eeeeec` on `#21201c` | **14.03:1** | pass |
| Launcher: sand.1 mark on sand.12 | `#fdfdfc` on `#21201c` | 16.02:1 | pass |
| Label, 1-colour | `#000000` on white stock | 21.00:1 | pass |
| Dark mark on indigo.9 hero | `#eeeeec` on `#3e63dd` | 4.48:1 | pass |
| Badge "powered by" text (also meets 4.5:1 text AA) | `#63635e` on `#ffffff` | 6.04:1 | pass |
| Badge text, dark | `#b5b3ad` on `#191918` | 8.39:1 | pass |

## 5. Clear space and minimum sizes

**Clear space:** **2 modules** on every side, where 1 module = 1/7 of the mark's height (16 units at the 56-unit master). For the horizontal lockup at 24 px high, that is about 7 px. The tightest allowed is **1 module**, and only in the favicon and on the QR label, where space is fixed.

| Context | Minimum | Why |
|---|---|---|
| Mark on screen | **16 px** (use `favicon.svg` below 24 px; it is pixel-snapped) | 2 px modules stay crisp |
| Horizontal lockup on screen | **20 px high** (≈ 93 px wide) | Wordmark x-height 10 px, stroke 2.3 px |
| Stacked lockup on screen | 48 px high | |
| Powered-by badge | **24 px high** | "powered by" strokes stay above 1.3 px |
| Mark in print | **5 mm** | Module 0.71 mm ≈ 5.7 dots at 203 dpi thermal; no line thinner than 0.57 mm |
| Mark on QR asset label (standard) | **6 mm**, 1-colour black, bottom-right | Module 0.86 mm. Keep outside the QR quiet zone (§3) |
| Horizontal lockup in print | **25 mm wide** (≈ 5.4 mm high) | Wordmark stroke ≈ 0.62 mm |

The geometry has **no hairlines**. The thinnest part of the mark is one module (1/7 of its size). The thinnest part of the wordmark is its 6.5-unit stroke, about 0.12 of its height.

## 6. Placements

- **Web app header:** horizontal lockup, 20 px high in the 56 px bar, left-aligned with the sidebar edge. In collapsed or narrow layouts, use the mark alone at 24 px.
- **Android launcher:**
  - Adaptive icon with an ink background layer and a sand.1 foreground.
  - The background is solid, with no gradient, so it survives every OEM mask (circle, squircle, rounded square, teardrop).
  - On a very dark wallpaper the ink tile is quiet by design. The white G still carries it.
  - **Themed icons (Android 13+)** use `app-icon-monochrome.svg`, which the system tints.
- **Favicon:**
  - `favicon.svg` uses ink in light browser chrome and `#eeeeec` in dark.
  - Also ship `favicon.ico` for older browsers.
- **QR asset labels:**
  - Use `logo-mark-black.svg` at 6 mm, bottom-right, on the tenant's label.
  - The tenant's name and the asset ID lead; the Gearlivo mark is a small sign-off.
  - No wordmark: at 6 mm the wordmark would fall below print minimums.
- **Secure-link footers and PDFs:**
  - Use `powered-by-badge.svg` (or the `-dark` file) at 24–32 px high.
  - It is always neutral, because the tenant's brand is the hero on those pages.
  - In PDFs, embed the SVG as a vector, not a PNG.
- **Landing page:** horizontal lockup in the nav. On the indigo hero band, use the `-dark` artwork.

### Hindi / Devanagari

The landing page may pair the **unchanged** Latin lockup with the Devanagari name **गियरलिवो**:
- Set it as live text in **Noto Sans Devanagari 600** (ADR-0016), at a cap height that optically matches the wordmark's x-height.
- Separate the two with a 2 px sand.6 rule and a 24 px gap (see preview §08).

**Do not:**
- Draw Devanagari into the logo files.
- Make the Devanagari heavier than the wordmark.
- Mix the scripts inside one word.

A proper Devanagari wordmark needs a native-script type designer, and it should wait until the name is final.

## 7. Don'ts

1. Don't recolour the logo with indigo, a status colour, violet, or a gradient.
2. Don't rotate or mirror the mark. The mouth always opens to the **top-right**.
3. Don't stretch, squash, re-space the modules, or round the mark into a circle.
4. Don't outline the mark or draw it as a hairline. It is a solid shape.
5. Don't re-type the wordmark in Inter or any font, change its case, or track it out.
6. Don't add a drop shadow, glow, bevel or a container shape (shield, badge, blob) to the mark. The launcher tile is the only container.
7. Don't put the logo on busy photos without a solid sand.1 or sand.12 panel.
8. Don't place the mark inside a QR code's quiet zone, or use it as a QR "logo overlay" in the centre of the code.
9. Don't use the Hinge or Handover directions anywhere in the product; they are exploration only.
10. Don't make the "Powered by" badge more prominent than the tenant's own brand.

## 8. Open items

| # | Item | Owner |
|---|---|---|
| 1 | Trademark and domain clearance for "Gearlivo" (class 9 and 42, India first). A rename means a redraw. | Founder (D-10 / PRD brand status) |
| 2 | Founder choice between A, B and C. A is recommended. | Founder |
| 3 | Scan-test the label template with the mark at 0/90/180/270° on thermal and laser prints (§3) | Mobile |
| 4 | Export PNG / ICO / Android XML assets at build time (§2) | Web / mobile |
| 5 | Optional Devanagari wordmark, after the name is final | Brand |
