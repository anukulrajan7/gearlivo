import json, os, resource, statistics, time
from weasyprint import HTML

t0 = time.perf_counter()
os.makedirs('out/b-weasyprint', exist_ok=True)
sizes, firsts = {}, {}
for name in ('contract', 'labels'):
    s = time.perf_counter()
    HTML(filename=f'out/{name}.html', base_url='/app/').write_pdf(f'out/b-weasyprint/{name}.pdf')
    firsts[name + '_first_ms'] = round((time.perf_counter() - s) * 1000)
    sizes[name] = os.path.getsize(f'out/b-weasyprint/{name}.pdf')
cold = round((time.perf_counter() - t0) * 1000)
HTML(filename='out/lines.html', base_url='/app/').write_pdf('out/b-weasyprint/lines.pdf')
warm = []
for _ in range(1 if os.environ.get('ONCE') else 10):
    s = time.perf_counter()
    HTML(filename='out/contract.html', base_url='/app/').write_pdf('/tmp/w.pdf')
    warm.append((time.perf_counter() - s) * 1000)

def peak():
    for p in ('/sys/fs/cgroup/memory.peak',):
        try:
            return round(int(open(p).read()) / 1048576)
        except OSError:
            pass

json.dump({'candidate': 'B1 weasyprint 70', 'coldMs_two_docs': cold, **firsts,
           'warmContractMedianMs': round(statistics.median(warm)), 'sizes': sizes, 'peakMemMiB': peak()},
          open('out/b-weasyprint/metrics.json', 'w'), indent=1)
