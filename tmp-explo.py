import urllib.request, io
from PIL import Image
base='https://trek.nasa.gov/tiles/Ganymede/EQ/Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m/1.0.0/default/default028mm/{z}/{y}/{x}.png'
for z,y,xs in [(2,1,(3,4)),(3,3,(7,8)),(4,7,(15,16))]:
    for x in xs:
        u=base.format(z=z,y=y,x=x)
        try:
            d=urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent':'Mozilla/5.0'}), timeout=60).read()
            im=Image.open(io.BytesIO(d)); print('TUILE', z, y, x, im.mode, im.size)
            im=im.convert('RGBA'); w,h=im.size; px=im.load()
            for row in (32,128,224):
                print('  ligne', row, 'debut', [px[c,row] for c in range(0,4)], 'fin', [px[c,row] for c in range(w-4,w)], 'milieu', px[w//2,row])
        except Exception as e:
            print('ECHEC', u, e)
