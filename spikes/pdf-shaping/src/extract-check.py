import os, re, subprocess

OUT = 'out'
src = open('src/fixtures.mjs', encoding='utf-8').read()
strs = re.findall(r"(?:sample|devanagari|bengali|tamil|telugu|kannada): '([^']+)'", src)
cands = ['a', 'b-weasyprint', 'b-pdfkit']

def docker(cmd):
    return subprocess.run(['docker', 'run', '--rm', '--network', 'none', '-v', f'{os.path.abspath(OUT)}:/o', 'pdfs-tools', 'sh', '-c', cmd],
                          capture_output=True, text=True)

for c in cands:
    docker(f'pdftotext /o/{c}/lines.pdf /o/cmp/{c}.lines.txt')
    txt = open(f'{OUT}/cmp/{c}.lines.txt', encoding='utf-8').read()
    flat = re.sub(r'\s+', '', txt)
    ok = [s for s in strs if re.sub(r'\s+', '', s) in flat]
    print(f'{c}: extracted text matches source for {len(ok)} of {len(strs)} strings')
    for s in strs:
        if s not in ok: print('   MISMATCH:', s)

print('QR decode (zbarimg, 200 dpi raster of labels.pdf)')
for c in cands + ['c-latin']:
    r = docker(f'pdftoppm -r 200 -singlefile -png /o/{c}/labels.pdf /o/cmp/{c}.labels && zbarimg -q --raw /o/cmp/{c}.labels.png')
    print(f'  {c}: {r.stdout.split()}')
