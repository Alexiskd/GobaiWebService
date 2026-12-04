// Exploration temporaire : lignes utiles de Horizons pour chaque astre du catalogue, et vecteurs de référence.
const H = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const corps = [['199', 10], ['499', 10], ['599', 10], ['699', 10], ['799', 10], ['899', 10], ['1;', 10], ['999', 10],
  ['136199;', 10], ['136108;', 10], ['136472;', 10], ['401', 499], ['402', 499], ['501', 599], ['502', 599], ['503', 599],
  ['504', 599], ['601', 699], ['602', 699], ['603', 699], ['604', 699], ['605', 699], ['606', 699], ['608', 699],
  ['701', 799], ['702', 799], ['703', 799], ['704', 799], ['705', 799], ['801', 899], ['901', 999]];
const utile = /Target body name|Center body name|Keplerian GM|GM=|JDTDB,|^\d{7}\.\d+,|\$\$SOE|\$\$EOE|rror|No ephemeris|Cannot|ambiguous|Multiple/;
async function lire(p) {
  const r = await fetch(`${H}?${new URLSearchParams(p)}`);
  const j = await r.json();
  return { statut: r.status, lignes: (j.result ?? '').split('\n').filter((l) => utile.test(l)), erreur: j.error };
}
for (const [cmd, centre] of corps) {
  const { statut, lignes, erreur } = await lire({ format: 'json', COMMAND: `'${cmd}'`, OBJ_DATA: "'YES'", MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'ELEMENTS'", CENTER: `'500@${centre}'`, TLIST: "'2461379.5'", TLIST_TYPE: "'JD'", REF_PLANE: "'ECLIPTIC'",
    REF_SYSTEM: "'ICRF'", OUT_UNITS: "'KM-S'", CSV_FORMAT: "'YES'", ELM_LABELS: "'YES'" });
  console.log(`=====DEBUT ELEMENTS ${cmd} 500@${centre} statut=${statut} erreur=${erreur ?? ''}=====`);
  console.log(lignes.join('\n'));
  console.log('=====FIN=====');
}
for (const [cmd, centre] of [['3', 10], ['299', 10], ['301', 399]]) {
  const { statut, lignes } = await lire({ format: 'json', COMMAND: `'${cmd}'`, OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'VECTORS'", CENTER: `'500@${centre}'`, TLIST: "'2461379.5' '2461500.5' '2461680.5'", TLIST_TYPE: "'JD'",
    REF_PLANE: "'ECLIPTIC'", REF_SYSTEM: "'ICRF'", OUT_UNITS: "'KM-S'", CSV_FORMAT: "'YES'", VEC_TABLE: "'1'" });
  console.log(`=====DEBUT VECTEURS ${cmd} 500@${centre} statut=${statut}=====`);
  console.log(lignes.join('\n'));
  console.log('=====FIN=====');
}
