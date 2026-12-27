"""Downloads the chosen CC0 / public-domain photographs and makes the bundled puzzle pictures.
usage: python scripts/prepare_photos.py scripts/photos.source.json <download-dir> [id ...]
Writes public/photo/<id>.webp, <id>-s.webp, src/ui/photos.json and docs/PHOTOS.md."""
import io, json, pathlib, sys, time, urllib.error, urllib.parse, urllib.request
from PIL import Image, ImageOps
Image.MAX_IMAGE_PIXELS = 200_000_000
spec, raw = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')), pathlib.Path(sys.argv[2]); raw.mkdir(parents=True, exist_ok=True)
out = pathlib.Path('public/photo'); out.mkdir(parents=True, exist_ok=True); table, rows = [], []
def get(url):
    for _ in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'jigsaw-asset-fetch/1.0'}), timeout=90).read()
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
            wait = int(e.headers.get('Retry-After') or 60); print('the server asks to wait', wait, 's', flush=True); time.sleep(wait + 5)  # always the full time it asks for
    raise SystemExit('rate limited: ' + url)
only = sys.argv[3:]
for p in spec:
    if only and p['id'] not in only: continue
    f = raw / f"{p['id']}.img"
    if not f.exists(): f.write_bytes(get(p['url'])); time.sleep(5)
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(f.read_bytes()))).convert('RGB'); w, h = im.size; l, t, r, b = p.get('trim', [0, 0, 0, 0])
    im = im.crop((round(w * l), round(h * t), round(w * (1 - r)), round(h * (1 - b))))
    full = im.copy(); full.thumbnail((1800, 1800), Image.LANCZOS); full.save(out / f"{p['id']}.webp", quality=82, method=5)
    im.thumbnail((520, 520), Image.LANCZOS); im.save(out / f"{p['id']}-s.webp", quality=76, method=5)
    table.append({'id': p['id'], 'w': full.width, 'h': full.height, 'themes': p['themes'], 'title': p['title'], 'by': p['by']})
    rows.append(f"| {p['title'][0]} | {p['by'][1]} | {p['licence']} | {p['page']} |"); print(p['id'], full.size, (out / f"{p['id']}.webp").stat().st_size // 1024, 'KB', (out / f"{p['id']}-s.webp").stat().st_size // 1024, 'KB', flush=True)
if only: raise SystemExit  # a partial run only prepares pictures
pathlib.Path('src/ui/photos.json').write_text(json.dumps(table, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
pathlib.Path('docs/PHOTOS.md').write_text('# 사진 출처\n\n모두 CC0(저작권 포기) 또는 퍼블릭 도메인입니다. 긴 변을 1,800픽셀로 줄였고, 표시된 것 말고는 고치지 않았습니다. 원본 주소와 자른 정도는 `scripts/photos.source.json`에 있습니다.\n\n| 사진 | 찍은 사람·기관 | 이용 조건 | 출처 |\n|---|---|---|---|\n' + '\n'.join(rows) + '\n\nNASA 자료는 [NASA 이미지 이용 안내](https://www.nasa.gov/nasa-brand-center/images-and-media/)에 따라 출처를 밝혀 씁니다. NASA와 사진을 찍은 분들이 이 게임을 보증한다는 뜻은 아닙니다.\n', encoding='utf-8')
