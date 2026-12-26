"""Generates the test pictures (needs numpy, pillow, pillow-heif). No personal photos are used."""
import numpy as np, pathlib
from PIL import Image
import pillow_heif; pillow_heif.register_heif_opener()
o=pathlib.Path(".tooling/fixtures"); o.mkdir(parents=True,exist_ok=True); r=np.random.default_rng(1)
def smooth(w,h,ch=3):
    s=Image.fromarray((r.random((h//40+2,w//40+2,ch))*255).astype('uint8')).resize((w,h),Image.BICUBIC); return s
smooth(1800,1200).save(o/'landscape.jpg',quality=92)
smooth(1200,1800).save(o/'portrait.webp',quality=92)
smooth(1000,1000).save(o/'square.png')
a=np.array(smooth(900,700)); yy,xx=np.mgrid[:700,:900]; al=np.clip(255-(np.hypot(xx-450,yy-350)-250)*3,0,255).astype('uint8'); Image.fromarray(np.dstack([a,al]),'RGBA').save(o/'alpha.png')
low=np.array(smooth(1200,900)).astype(float)/255*8+124; Image.fromarray(low.astype('uint8')).save(o/'low.png')
# left half red, right half blue, stored turned so that EXIF 6 is needed to show it upright (600x400)
im=Image.new('RGB',(600,400),(220,30,30)); im.paste((30,30,220),(300,0,600,400)); ex=Image.Exif(); ex[0x0112]=6; im.transpose(Image.ROTATE_90).save(o/'exif6.jpg',quality=95,exif=ex)
smooth(8000,6000).save(o/'huge.jpg',quality=90)
smooth(1000,750).save(o/'photo.heic',quality=90)
(o/'broken.jpg').write_bytes((o/'landscape.jpg').read_bytes()[:900]); (o/'notes.jpg').write_text('this is not a picture'); (o/'empty.png').write_bytes(b'')
print([p.name for p in o.iterdir()])
