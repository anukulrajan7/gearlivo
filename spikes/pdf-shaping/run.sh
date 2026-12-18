#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out

dr() { docker run --rm --network none --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges -v "$PWD/out:/app/out" "$@"; }

if [ "${SKIP_BUILD:-0}" != 1 ]; then
  docker build -q -f docker/a-chromium.Dockerfile -t pdfs-a .
  docker build -q -f docker/b-weasyprint.Dockerfile -t pdfs-b-weasy .
  docker build -q -f docker/b-pdfkit.Dockerfile -t pdfs-b-pdfkit .
  docker build -q -f docker/tools.Dockerfile -t pdfs-tools .
fi

dr pdfs-a node src/build-html.mjs
docker run --rm -v "$PWD/out:/o" pdfs-tools mkdir -p /o/cmp

echo "== A chromium (cold container start to exit)"
s=$(date +%s%N); dr pdfs-a node src/a-chromium.mjs; echo "container wall ms: $(( ($(date +%s%N)-s)/1000000 ))"
echo "== A chromium, sandbox ON under three container security profiles"
for prof in "" "--cap-add SYS_ADMIN" "--security-opt seccomp=unconfined"; do
  echo "-- extra flags: ${prof:-(none)}"
  # shellcheck disable=SC2086
  dr $prof -e SANDBOX=1 pdfs-a node src/a-chromium.mjs >/dev/null 2>out/sandbox.err && echo "sandbox launch OK" || { echo "sandbox launch FAILED"; grep -m1 -i "sandbox" out/sandbox.err; }
done
dr pdfs-a node src/a-chromium.mjs
echo "== B1 weasyprint"
s=$(date +%s%N); dr pdfs-b-weasy python src/b-weasyprint.py; echo "container wall ms: $(( ($(date +%s%N)-s)/1000000 ))"
echo "== B2 pdfkit + fontkit"
s=$(date +%s%N); dr pdfs-b-pdfkit node src/b-pdfkit.mjs; echo "container wall ms: $(( ($(date +%s%N)-s)/1000000 ))"
echo "== C pdfkit latin only"
dr -e MODE=c pdfs-b-pdfkit node src/b-pdfkit.mjs

echo "== determinism: render twice in fresh containers (2 s apart), compare sha256"
det() { # name image cmd...
  local n=$1; shift
  dr "$@" >/dev/null 2>&1; sha256sum out/$n/contract.pdf | cut -c1-16 > out/det.1; sleep 2
  dr "$@" >/dev/null 2>&1; sha256sum out/$n/contract.pdf | cut -c1-16 > out/det.2
  if cmp -s out/det.1 out/det.2; then echo "$n [$DETNOTE]: IDENTICAL"; else echo "$n [$DETNOTE]: DIFFERENT"; fi
}
DETNOTE="as is" det a pdfs-a node src/a-chromium.mjs
DETNOTE="as is" det b-weasyprint pdfs-b-weasy python src/b-weasyprint.py
DETNOTE="SOURCE_DATE_EPOCH set" det b-weasyprint -e SOURCE_DATE_EPOCH=1766016000 pdfs-b-weasy python src/b-weasyprint.py
DETNOTE="fixed CreationDate in code" det b-pdfkit pdfs-b-pdfkit node src/b-pdfkit.mjs
echo "chromium after dropping /CreationDate /ModDate /ID (qpdf qdf form):"
for i in 1 2; do
  dr pdfs-a node src/a-chromium.mjs >/dev/null 2>&1; sleep 2
  docker run --rm -v "$PWD/out:/o" pdfs-tools sh -c "qpdf --qdf --object-streams=disable /o/a/contract.pdf - | grep -av -e '/CreationDate' -e '/ModDate' -e '^  /ID' | sha256sum | cut -c1-16"
done

echo "== fonts and text per PDF"
for c in a b-weasyprint b-pdfkit c-latin; do for d in contract labels; do
  echo "--- $c/$d"; docker run --rm --network none -v "$PWD/out:/o" pdfs-tools sh -c "pdffonts /o/$c/$d.pdf; pdftoppm -r 110 -png /o/$c/$d.pdf /o/$c/$d-raster"
done; done

echo "== shaping compared with Chromium (lines.pdf, 10 rows per candidate)"
python3 -I src/shaping-check.py
echo "== text extraction and QR decode"
python3 -I src/extract-check.py
