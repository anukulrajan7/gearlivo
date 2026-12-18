# RESULT: PDF shaping engine (DS-060)

- **Date:** 2026-12-18
- **Time spent:** about one agent session (not timed to the minute).
- **Overall:** PASS for candidate A (headless Chromium). Candidate B1 (WeasyPrint) is a usable fallback. Candidate B2 (pdfkit + fontkit) fails DST-080. Candidate C is only a stop-gap for Latin.
- **Done by:** Claude agent. Run on a Docker Desktop VM (aarch64, 2.9 GiB), not on the target VPS. Everything below was re-run from `./run.sh` and `./bench.sh`.

## Recommendation (DS-060)

Use headless Chromium printing HTML (candidate A) for every PDF. It is the only candidate whose output is the browser ground truth by construction, it is the only one whose extracted text round-trips for all five scripts (10 of 10), and the same HTML template serves the on-screen preview (CAT-S06 step 4) and the PDF. Keep WeasyPrint (B1) as the documented fallback if the 8 GB VPS cannot spare about 250 MiB per render worker; do not use pdfkit for any string that can contain Indic script.

## Versions and fixtures

| Item | Value |
|---|---|
| Chromium | `chromium-headless-shell` from Playwright 1.66.1 (Skia/PDF m161 in the PDF producer field), Node 24 on Debian bookworm-slim |
| WeasyPrint | 70.0 on python:3.13-slim (Pango and HarfBuzz from Debian bookworm) |
| pdfkit | 0.21.0 (bundles fontkit) on Node 24 |
| QR | `qrcode` 1.5.4, error correction Q, quiet zone 4 modules, drawn as SVG (A, B1) or vector rects (B2, C) |
| Fonts | Noto Sans Latin and Latin-ext, Devanagari, Bengali, Tamil, Telugu, Kannada, weights 400 and 600, WOFF, OFL 1.1, 708 KB for 14 files. Origin and licence in `fonts/ORIGIN.md` |
| Contract fixture | org header, customer and address in Devanagari, 3 line items with Latin serials and rupee amounts, a signature box, plus a five-script table (the DST-080 strings) |
| Label fixture | 3 labels on the first row of an A4 sheet (63.5 x 33.9 mm each), QR 24 mm, asset tag, English model, Tamil model name, org. Per CAT-026 the label prints the asset tag, not the serial, so the serial is on the contract only |
| Shaping test | `lines.pdf`: 10 rows (a sentence and a conjunct/vowel-sign stress string per script) 18 pt, identical content in every candidate |

## Results

| Measure | A Chromium | B1 WeasyPrint | B2 pdfkit + fontkit | C pdfkit Latin only |
|---|---|---|---|---|
| Shaping, Devanagari | Correct (reference) | Same glyphs, 0.4 to 1.5% pixel difference | Same glyphs for the stress row; sentence row differs only by a taller ink box (2.9%) | n/a (text dropped) |
| Shaping, Bengali | Correct | Same (2 to 4.5%) | **Broken**: `র‍্য` (ra + ZWJ + virama + ya) renders with a dotted circle, row 63% different | n/a |
| Shaping, Tamil | Correct | Same (0.6 to 2.6%) | Same (0.6 to 2.7%) | n/a |
| Shaping, Telugu | Correct | Not pixel-identical: rows 0.5 to 2% wider (about 54 and 103% pixel difference); glyphs look equal at 300 dpi but not confirmed by a native reader | Same (1.4 to 5.1%) | n/a |
| Shaping, Kannada | Correct | As Telugu (46 and 110% difference, 1 to 2% wider) | Same (0.0 to 1.5%) | n/a |
| Text extraction (`pdftotext`) matches source | 10 of 10 | 3 of 10 (pieces split, matras detached) | 2 of 10 (Devanagari matras reordered, e.g. `क्षित्रय`) | n/a |
| QR codes decode (`zbarimg`, 200 dpi) | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| Fonts embedded, subset | Yes, per script | Yes, per script | Yes, per script | Latin only |
| Contract PDF size | 42,285 B | 35,316 B | 33,183 B | 12,082 B |
| Label PDF size | 19,272 B | 14,173 B | 18,096 B | 14,148 B |
| Render time, warm (contract, median of 10) | 40 ms (browser reused, new page each) | 73 ms | 50 ms | 8 ms |
| Render time, in-process cold (launch + contract + labels) | 309 ms | 198 ms | 106 ms | 47 ms |
| Container start to exit, one render set (median of 7) | 1.07 s | 1.39 s | 0.94 s | 0.34 s |
| Peak memory (cgroup `memory.peak`, median; includes page cache) | 233 MiB (max 242; one earlier run 572) | 71 MiB (max 80) | 226 MiB (max 227) | 72 MiB (max 74) |
| Container image size | 1.31 GB | 350 MB | 431 MB | 431 MB (same image as B2) |
| Network at render | 0 requests attempted (routes abort anything not `file:`, run under `--network none`) | none (`--network none`) | none | none |
| Deterministic bytes (two fresh containers, 2 s apart) | No: `/CreationDate`, `/ModDate`, `/ID` differ. Identical after dropping those three | No by default; **identical with `SOURCE_DATE_EPOCH` set** | Yes, once `CreationDate` and `ModDate` are fixed in code | Same as B2 |
| Pure Node, no extra runtime | No (needs Chromium) | No (needs Python and Pango) | Yes | Yes |

Timing caveats: the container-start column includes the Docker VM start, the import of the engine, a second document and the five-script `lines.pdf`; it is a one-shot worker cost, not a per-PDF cost. Warm numbers are the ones that matter for a worker that keeps its engine loaded.

## Operational notes

- **Fonts bundle:** 708 KB, 14 files, loaded from disk with `@font-face` and no network. Embedded subsets keep each PDF at 14 to 42 KB. Fontsource files are Unicode-range subsets; production should take the upstream Noto releases and pin their hashes. Weights stay at 400 and 600 (DS-009).
- **Image size on the 8 GB VPS:** A is 1.31 GB on disk (about 290 MB Chromium shell, 28 MB node_modules, the rest `apt --with-deps` libraries and Node). A trimmed install of only the needed shared libraries should save a few hundred MB; not tried. Disk is not the problem on a VPS; memory is: about 230 MiB per warm render worker with one page open, so one worker with a concurrency of 2 fits next to the API and Postgres. Not tested under 60-label jobs (CAT-027 maximum) or in parallel.
- **Security, Chromium:**
  - Render with `--network none`, `--read-only` plus a small `tmpfs`, `--cap-drop ALL`, `no-new-privileges`, non-root. All of that worked.
  - The Chromium sandbox could not start under Docker's default seccomp profile, and also failed with `--cap-add SYS_ADMIN` on this VM. It started only with `--security-opt seccomp=unconfined` (with all capabilities dropped). So the choice is: (a) `--no-sandbox` under the hardening above, or (b) an unconfined seccomp profile to keep the browser sandbox. Playwright documents a custom seccomp profile as the middle path; not tried. Either way the inputs must be ours: escape every customer string, set JavaScript off for the render context (not tried here), abort every non-`file:` request (done).
  - The spike renders HTML written by our own template. A user-supplied terms template (GP-035 uses an organization template) must be treated as untrusted: sanitize it, no scripts, no remote URLs.
- **Security, WeasyPrint:** no browser, no JS; its URL fetcher must be replaced with one that only allows the font directory. It is a second language runtime (Python, Pango) to patch and monitor.
- **Determinism:** GP-037 returns the stored document on replay, so byte equality is not a requirement. If wanted, rewrite `/CreationDate`, `/ModDate` and `/ID` after rendering (qpdf or a small PDF library). With the three fields removed two Chromium renders were identical (sha256 prefix `ba41ba913e8c1bb4` both times).
- **Text extraction and accessibility:** Chromium's PDF round-trips all fixture strings; the other two do not. This matters for search, copy and screen readers on the contract.

## Worker integration (S2-T10)

1. Template: a pure function `renderContractHtml(data, termsVersion, locale)` returning one HTML string with `@page` size, `@font-face` rules pointing at `/app/fonts/*`, a `<base href="file:///app/">`, and every value HTML-escaped. The labels template is a second function. The web preview (CAT-S06) reuses the same function in an iframe.
2. Worker: the BullMQ-style job (or the Postgres outbox consumer used elsewhere) handles `contract.render` after the command has committed. It writes the PDF to object storage and inserts the immutable document row linked to the rental, with the terms version and acceptance state in the key so a replay finds the existing row (GP-037).
3. Engine host: one long-lived browser per worker process, one new page per job, closed after each job; recycle the browser every N jobs or on a memory threshold. A failure marks the job failed and leaves reserve, handover and return untouched (GP-037, `TERMS_TEMPLATE_MISSING` is checked before rendering).
4. Container: a separate `pdf-render` image/service, `--network none` on a private socket or queue only, read-only root, `tmpfs` for `/tmp`, non-root, memory limit about 512 MiB.
5. Tests: DST-080 as an integration test that renders the five-script fixtures, extracts the text, rasterizes and diffs against a stored golden; plus the lint rule that fails a build importing a non-shaping PDF library (the rule must name `pdfkit`, `jspdf`, `pdf-lib` drawing text, `@react-pdf/renderer`).

## Problems found

1. **pdfkit mishandles the Bengali ZWJ conjunct** (`র‍্য`): visible dotted circle, which DST-080 names as a failure. Cause not investigated beyond the symptom; fontkit's Indic shaper is not a full HarfBuzz.
2. **pdfkit needs manual script itemization and font fallback.** The spike splits strings by Unicode block and picks one font per run. Mixed Tamil and Latin on one line (the label model name) ended up on different baselines. That code would be ours to own and to extend per script.
3. **WeasyPrint's Telugu and Kannada output differs slightly from Chromium** (advances about 1 to 2% wider). The shapes look the same at 300 dpi, but I cannot judge them as a native reader would.
4. **WeasyPrint and pdfkit lose copy and search** for Indic text (3 of 10 and 2 of 10 strings extract correctly).
5. **Chromium sandbox does not start under Docker's default seccomp profile** (see security notes).

## Risks

- Chromium upgrades can change PDF bytes and, rarely, layout. Pin the image digest and keep the DST-080 golden diff in CI.
- Chromium image size and memory are the highest of the three; an 8 GB VPS shared with Postgres, Valkey and two API processes needs a memory limit on the render container and a concurrency cap.
- Per-script fonts for Hindi only at launch (H-33 #3); Bengali, Tamil, Telugu and Kannada are covered by the same bundle at 708 KB, so adding a launch language is a font-weight check, not an engine change.
- Untrusted terms template HTML is a real attack surface for any HTML-based engine.

## Not measured

- Any run on the target VPS (x86_64, real 8 GB). Numbers are from an aarch64 Docker Desktop VM with 2.9 GiB; `memory.peak` includes page cache so it overstates resident memory.
- Concurrency, 60-label jobs (3 A4 pages), the single-label 50 x 25 mm layout, the start-position grid, a multi-page contract with page breaks and a running header.
- Chromium's own sandbox with a Playwright custom seccomp profile; JavaScript disabled in the render context.
- Full Chromium (non-shell), `browserless` and other Chromium images; image trimming.
- Typst, `@react-pdf/renderer`, jsPDF and `pdf-lib`: not run. `@react-pdf/renderer` also uses fontkit, so the pdfkit findings are the best available proxy.
- Native-reader review of any script; Hindi is the only launch language that needs one before launch.
- Printed output on a physical label sheet (QR scan was checked from a 200 dpi raster only).
- Pixel diff against the browser screenshot: the comparison reference is Chromium's own PDF; the screenshot and the PDF were compared by eye only (they matched).

## Cleanup

- [x] Nothing outside `spikes/pdf-shaping/` changed; no root dependency changes; the spike is not in `pnpm-workspace.yaml` globs.
- [x] `out/` and `node_modules/` are gitignored; fonts are committed (708 KB, OFL).
- [x] Spike code is not copied into `apps/` or `packages/`.
