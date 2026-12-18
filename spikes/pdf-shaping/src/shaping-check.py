import json, os, subprocess

OUT = 'out'
rows = [f'{s}-{k}' for s in ('devanagari', 'bengali', 'tamil', 'telugu', 'kannada') for k in ('sample', 'stress')]
DPI = 300
PX_PER_MM = DPI / 25.4

def docker(cmd):
    return subprocess.run(['docker', 'run', '--rm', '--network', 'none', '-v', f'{os.path.abspath(OUT)}:/o', 'pdfs-tools', 'sh', '-c', cmd],
                          capture_output=True, text=True)

os.makedirs(f'{OUT}/cmp', exist_ok=True)
cmds = []
for c in ('a', 'b-weasyprint', 'b-pdfkit'):
    cmds.append(f'pdftoppm -r {DPI} -singlefile -png /o/{c}/lines.pdf /o/cmp/{c}.lines')
    for i, r in enumerate(rows):
        y = int((10 + 25 * i) * PX_PER_MM)
        cmds.append(f'convert /o/cmp/{c}.lines.png -crop {int(190*PX_PER_MM)}x{int(25*PX_PER_MM)}+{int(5*PX_PER_MM)}+{y} +repage -trim +repage /o/cmp/{c}.{r}.png')
print(docker(' && '.join(cmds)).stderr)

res = {}
for c in ('b-weasyprint', 'b-pdfkit'):
    for r in rows:
        ref, t = f'/o/cmp/a.{r}.png', f'/o/cmp/{c}.{r}.png'
        out = docker(f'''
rs=$(identify -format "%wx%h" {ref}); ts=$(identify -format "%wx%h" {t})
convert {ref} -background white -gravity NorthWest -extent 2400x300 /tmp/r.png
convert {t} -background white -gravity NorthWest -extent 2400x300 /tmp/t.png
ae=$(compare -fuzz 30% -metric AE /tmp/r.png /tmp/t.png null: 2>&1 || true)
ink=$(convert {ref} -colorspace gray -threshold 50% -negate -format "%[fx:mean*w*h]" info:)
echo "$rs $ts $ae $ink"''').stdout.split()
        res.setdefault(c, {})[r] = out
json.dump(res, open(f'{OUT}/cmp/shaping-check.json', 'w'), indent=1)
for c, d in res.items():
    print(c)
    for r, p in d.items():
        ae, ink = float(p[2]), float(p[3])
        print(f'  {r:18} ref {p[0]:>8} got {p[1]:>8}  differing px {ae:7.0f} = {100*ae/ink:5.1f}% of ink')
