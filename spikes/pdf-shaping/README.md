# Spike: PDF engine for DS-060 (pdf-shaping)

Throwaway. Decides the engine that renders contract PDFs (GP-035) and labels (CAT-S06) so Devanagari, Bengali, Tamil, Telugu and Kannada shape correctly (DS-060, DST-080). Spike code is never promoted. Findings: [RESULT.md](RESULT.md).

## Run it

Needs Docker only (no Node or pnpm on the host; Python 3 on the host is used for the comparison scripts).

```sh
./run.sh        # builds 4 images, renders every candidate offline, then runs the checks
./bench.sh      # 7 fresh containers per candidate, medians for time and memory
SKIP_BUILD=1 ./run.sh   # reuse the images
```

Output goes to `out/` (gitignored). Open `out/a/contract.pdf`, `out/b-weasyprint/contract.pdf`, `out/b-pdfkit/contract.pdf` and `out/a/contract.screenshot.png` (browser ground truth). `out/cmp/` holds the per-row crops used for the shaping diff.

## Candidates

| ID | Engine | Image | Files |
|---|---|---|---|
| A | Headless Chromium (Playwright `chromium-headless-shell`, driven by `playwright-core` 1.66.1) printing HTML | `pdfs-a` | `src/a-chromium.mjs`, `docker/a-chromium.Dockerfile` |
| B1 | WeasyPrint 70.0 (Pango + HarfBuzz) printing the same HTML | `pdfs-b-weasy` | `src/b-weasyprint.py`, `docker/b-weasyprint.Dockerfile` |
| B2 | pdfkit 0.21.0 + fontkit (pure Node, own layout code) | `pdfs-b-pdfkit` | `src/b-pdfkit.mjs` |
| C | pdfkit, Latin and QR only (non-Latin text dropped) | `pdfs-b-pdfkit` with `MODE=c` | `src/b-pdfkit.mjs` |

`src/fixtures.mjs` holds the fixture data and the HTML templates (contract page, label row, five-script line test). `src/shaping-check.py` diffs each candidate's script rows against Chromium; `src/extract-check.py` checks text extraction and decodes the QR codes with `zbarimg`.

## Rules the run follows

- Every render runs with `--network none`, `--read-only`, `--cap-drop ALL`, `no-new-privileges`, a non-root user, and only `out/` writable.
- Fonts are self-hosted Noto Sans (OFL), see `fonts/ORIGIN.md`. Nothing is fetched at render time.
- Not in the pnpm workspace: `pnpm-workspace.yaml` globs are `apps/*`, `packages/*`, `tests/*`. The spike's `package.json` is only used inside the Docker builds (npm).
