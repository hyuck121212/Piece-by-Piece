"""Resizes the downloaded Met Open Access scans into the bundled puzzle pictures."""
import sys, pathlib
from PIL import Image
src, dst = map(pathlib.Path, sys.argv[1:3])
for f in sorted(src.glob('*.jpg')):
    im = Image.open(f).convert('RGB')
    full = im.copy(); full.thumbnail((2048, 2048), Image.LANCZOS); full.save(dst / f'{f.stem}.webp', quality=86, method=5)
    t = im.copy(); t.thumbnail((560, 560), Image.LANCZOS); t.save(dst / f'{f.stem}-s.webp', quality=80, method=5)
    print(f.stem, full.size, (dst / f'{f.stem}.webp').stat().st_size // 1024, 'KB')
