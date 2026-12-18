#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
dr() { docker run --rm --network none --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges -v "$PWD/out:/app/out" "$@"; }
N=${N:-7}
bench() { # label metricsfile image cmd...
  local label=$1 mf=$2; shift 2
  local walls=() colds=() warms=() mems=()
  for i in $(seq "$N"); do
    s=$(date +%s%N); dr -e ONCE=1 "$@" >/dev/null 2>&1; walls+=($(( ($(date +%s%N)-s)/1000000 )))
    dr "$@" >/dev/null 2>&1
    colds+=("$(grep -o '"coldMs[a-z_]*": [0-9]*' "$mf" | grep -o '[0-9]*$')")
    warms+=("$(grep -o '"warmContractMedianMs": [0-9]*' "$mf" | grep -o '[0-9]*$')")
    mems+=("$(grep -o '"peakMemMiB": [0-9]*' "$mf" | grep -o '[0-9]*$')")
  done
  med() { printf '%s\n' "$@" | sort -n | sed -n "$(( ($#+1)/2 ))p"; }
  echo "$label: container wall to first PDF ms median $(med "${walls[@]}") (min $(printf '%s\n' "${walls[@]}" | sort -n | head -1)); in-process cold ms $(med "${colds[@]}"); warm contract ms $(med "${warms[@]}"); cgroup peak MiB median $(med "${mems[@]}") (max $(printf '%s\n' "${mems[@]}" | sort -n | tail -1))"
}
bench "A chromium     " out/a/metrics.json pdfs-a node src/a-chromium.mjs
bench "B1 weasyprint  " out/b-weasyprint/metrics.json pdfs-b-weasy python src/b-weasyprint.py
bench "B2 pdfkit      " out/b-pdfkit/metrics.json pdfs-b-pdfkit node src/b-pdfkit.mjs
bench "C latin only   " out/c-latin/metrics.json -e MODE=c pdfs-b-pdfkit node src/b-pdfkit.mjs
