"""Resizes the downloaded Met Open Access scans into the bundled puzzle pictures.
Only the photographed canvas edge / black backdrop is trimmed (left, top, right, bottom fractions)."""
import sys, json, pathlib
from PIL import Image
src, dst = map(pathlib.Path, sys.argv[1:3])
TRIM = {'cypresses': (.042, .052, .05, .052), 'unicorn': (.022, .02, .022, .02), 'lion': (.012, .014, .012, .014), 'pitcher': (.03, .022, .026, .022),
        'chrysanthemums': (.03, .022, .03, .022), 'andes': (.008, .014, .008, .014), 'primroses': (.014, .016, .014, .016), 'harvesters': (.006, .01, .006, .01)}
size = {'balloons': [2000, 2000], 'harbour': [2048, 1366]}
for f in sorted(src.glob('*.jpg')):
    im = Image.open(f).convert('RGB'); w, h = im.size; l, t, r, b = TRIM.get(f.stem, (0, 0, 0, 0))
    im = im.crop((round(w * l), round(h * t), round(w * (1 - r)), round(h * (1 - b))))
    full = im.copy(); full.thumbnail((2048, 2048), Image.LANCZOS); full.save(dst / f'{f.stem}.webp', quality=86, method=4); size[f.stem] = list(full.size)
    im.thumbnail((560, 560), Image.LANCZOS); im.save(dst / f'{f.stem}-s.webp', quality=80, method=4)
pathlib.Path('src/ui/art-size.json').write_text(json.dumps(size, indent=1, sort_keys=True) + '\n')
