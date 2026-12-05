import re, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
x = urllib.request.urlopen(urllib.request.Request('https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetCapabilities', headers=UA), timeout=120).read().decode('utf-8', 'replace')
for nom in ['HR.ORTHOIMAGERY.ORTHOPHOTOS', 'ORTHOIMAGERY.ORTHOPHOTOS', 'ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO']:
    for bloc in re.findall(r'<Layer>(.*?)</Layer>', x, re.S):
        if re.search(r'<ows:Identifier>' + re.escape(nom) + r'</ows:Identifier>', bloc):
            titre = re.search(r'<ows:Title>(.*?)</ows:Title>', bloc, re.S); resume = re.search(r'<ows:Abstract>(.*?)</ows:Abstract>', bloc, re.S)
            niveaux = [int(n) for n in re.findall(r'<TileMatrix>(\d+)</TileMatrix>', bloc)]
            print(nom, '|', titre and titre.group(1).strip(), '|', resume and re.sub(r'\s+', ' ', resume.group(1)).strip()[:500], '| niveaux', min(niveaux) if niveaux else None, max(niveaux) if niveaux else None)
