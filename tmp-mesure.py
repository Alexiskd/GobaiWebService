# Mesure, niveau par niveau, du poids des tuiles des sources du monde entier de la Terre, de la Lune, de Mars, de Mercure et de Vénus.
import urllib.request, concurrent.futures, json, math, sys, time
TREK = 'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0/default/default028mm/{{z}}/{{y}}/{{x}}.{ext}'
SOURCES = {
  'kaguya-tc': ('geo', TREK.format(corps='Moon', produit='Kaguya_TCortho_Mosaic_Global_4096ppd', ext='png'), 6),
  'lroc-wac': ('geo', TREK.format(corps='Moon', produit='LRO_WAC_Mosaic_Global_303ppd_v02', ext='jpg'), 6),
  'viking-mdim21-couleurs': ('geo', TREK.format(corps='Mars', produit='Mars_Viking_MDIM21_ClrMosaic_global_232m', ext='jpg'), 6),
  'messenger-mdis-couleurs': ('geo', TREK.format(corps='Mercury', produit='Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m', ext='jpg'), 6),
  'magellan-sar-75m': ('geo', TREK.format(corps='Venus', produit='Venus_Magellan_LeftLook_mosaic_global_75m', ext='png'), 6),
  'magellan-sar-2km': ('geo', TREK.format(corps='Venus', produit='Venus_Magellan_C3-MDIR_Global_Mosaic_2025m', ext='png'), 5),
  'magellan-sar-couleurs': ('geo', TREK.format(corps='Venus', produit='Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m', ext='png'), 4),
  'sentinel-2-2016': ('merc', 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', 6),
}
def tuiles(grille, z):
    return [(x, y) for y in range(2 ** z) for x in range(2 ** (z + 1) if grille == 'geo' else 2 ** z)]
def lire(url):
    for essai in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'GobaiWebService/1.0 (+https://www.gobaispace.com)'}), timeout=60) as r:
                return len(r.read())
        except Exception as e:
            time.sleep(1 + essai)
    return None
resultats = {}
with concurrent.futures.ThreadPoolExecutor(24) as pool:
    for nom, (grille, gabarit, dernier) in SOURCES.items():
        for z in range(dernier + 1):
            liste = tuiles(grille, z)
            tailles = list(pool.map(lambda xy: lire(gabarit.replace('{z}', str(z)).replace('{x}', str(xy[0])).replace('{y}', str(xy[1]))), liste))
            ok = [t for t in tailles if t]
            resultats.setdefault(nom, []).append([z, len(liste), len(ok), sum(ok)])
            print('MESURE', nom, z, len(liste), len(ok), sum(ok), flush=True)
print('RESULTATS', json.dumps(resultats))
