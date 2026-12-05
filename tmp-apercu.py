import base64, glob, io, os
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
def montrer(nom, im, largeur=None):
    if largeur: im = im.resize((largeur, int(im.size[1] * largeur / im.size[0])), Image.LANCZOS)
    t = io.BytesIO(); im.convert('RGB').save(t, 'WEBP', quality=82); c = base64.b64encode(t.getvalue()).decode()
    print(f'=====DEBUT-IMAGE {nom}====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-IMAGE')
for f in sorted(glob.glob('/tmp/telechargements/*')):
    print('FICHIER', os.path.basename(f), os.path.getsize(f))
    if not f.endswith('.png'): continue
    im = Image.open(f); print('image', im.size, im.mode, 'transparence', im.getextrema()[-1] if im.mode == 'RGBA' else '-')
    montrer('carte-' + os.path.basename(f), im, 1024)
