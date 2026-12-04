// Exploration temporaire : réponses brutes de Horizons et du listing USGS, pour écrire les lecteurs du serveur.
const H = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const requetes = [
  ['199', '500@10', 'YES'], ['401', '500@499', 'YES'], ['402', '500@499', 'NO'], ['301', '500@399', 'YES'],
  ['501', '500@599', 'YES'], ['606', '500@699', 'NO'], ['705', '500@799', 'NO'], ['801', '500@899', 'NO'],
  ['901', '500@999', 'YES'], ['999', '500@10', 'YES'], ['599', '500@10', 'YES'], ['1;', '500@10', 'YES'],
  ['136199;', '500@10', 'YES'], ['136108;', '500@10', 'NO'], ['136472;', '500@10', 'NO'], ['10', '500@0', 'YES'],
];
for (const [cmd, centre, obj] of requetes) {
  const p = new URLSearchParams({ format: 'json', COMMAND: `'${cmd}'`, OBJ_DATA: `'${obj}'`, MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'ELEMENTS'", CENTER: `'${centre}'`, TLIST: "'2461379.5'", TLIST_TYPE: "'JD'", REF_PLANE: "'ECLIPTIC'",
    REF_SYSTEM: "'ICRF'", OUT_UNITS: "'KM-S'", CSV_FORMAT: "'YES'", ELM_LABELS: "'YES'" });
  const t0 = Date.now();
  try {
    const r = await fetch(`${H}?${p}`);
    const texte = await r.text();
    console.log(`=====DEBUT ${cmd} ${centre} statut=${r.status} ms=${Date.now() - t0}=====`);
    console.log(texte);
  } catch (e) { console.log(`=====DEBUT ${cmd} ${centre} erreur=${e}=====`); }
  console.log('=====FIN=====');
}
const t1 = Date.now();
await Promise.all(['299', '499', '699'].map((c) => fetch(`${H}?format=json&COMMAND='${c}'&OBJ_DATA='NO'&MAKE_EPHEM='YES'&EPHEM_TYPE='ELEMENTS'&CENTER='500@10'&TLIST='2461379.5'&TLIST_TYPE='JD'&CSV_FORMAT='YES'`).then((r) => r.status)));
console.log(`=====PARALLELE ms=${Date.now() - t1}=====`);
for (const u of ['https://raw.githubusercontent.com/thareUSGS/GDAL_scripts/master/OGC_IAU2000_WKT_v2/naifcodes_radii_m_wAsteroids_IAU2015.csv',
  'https://raw.githubusercontent.com/USGS-Astrogeology/GDAL_scripts/master/OGC_IAU2000_WKT_v2/naifcodes_radii_m_wAsteroids_IAU2015.csv']) {
  try {
    const r = await fetch(u);
    console.log(`=====DEBUT ${u} statut=${r.status} etag=${r.headers.get('etag')}=====`);
    console.log(await r.text());
  } catch (e) { console.log(`=====DEBUT ${u} erreur=${e}=====`); }
  console.log('=====FIN=====');
}
