"""Subsets the two fonts to the characters the interface really uses. Run again after changing texts.
The subset of Pretendard is renamed because its licence reserves the name."""
import pathlib, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
src, out = pathlib.Path(sys.argv[1]), pathlib.Path('public/fonts'); out.mkdir(parents=True, exist_ok=True)
text = ''.join(p.read_text(encoding='utf-8') for p in [*pathlib.Path('src/ui').glob('*.ts*'), pathlib.Path('src/ui/photos.json')])
chars = {c for c in text if ord(c) >= 32} | {chr(c) for c in range(32, 127)} | set('·×°–—‘’“”…₩©é')
def make(font, name, family):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'tnum', 'ccmp', 'locl', 'mark']; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars]); s.subset(font)
    for r in font['name'].names:
        if r.nameID in (1, 3, 4, 6, 16): r.string = family.replace(' ', '') if r.nameID == 6 else family
    subset.save_font(font, out / f'{name}.woff2', o); print(name, (out / f'{name}.woff2').stat().st_size // 1024, 'KB', len(chars), 'chars')
make(TTFont(src / 'Jua.ttf'), 'jua', 'Jua PbP')
make(instancer.instantiateVariableFont(TTFont(src / 'Pretendard.ttf'), {'wght': (400, 700)}), 'text', 'PbP Text')
for a, b in (('Jua-OFL.txt', 'OFL-Jua.txt'), ('Pretendard-OFL.txt', 'OFL-Pretendard.txt')): (out / b).write_bytes((src / a).read_bytes())
