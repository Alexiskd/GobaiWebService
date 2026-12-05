// Essai jetable : rejoue le test /mars du site avec de fausses sources, et écrit captures et état de CesiumJS dans le journal.
const { observerPage, trouverChrome, fuseauOuIlEst } = require('./backend/dist-tests/test/chrome.js');
const { lancerServeur } = require('./backend/dist-tests/test/serveur.js');
const { lancerSources } = require('./backend/dist-tests/test/sources.js');
const DIAG = "(() => { const w = window.__cesium; if (!w) return 'sans globe'; const s = w.scene; const g = s.globe; const surf = g._surface; const tuiles = surf._tilesToRender || []; const etats = {}; for (const t of tuiles) { for (const ti of (t.data?.imagery || [])) { const r = ti.readyImagery || ti.loadingImagery; const cle = String(r?.imageryLayer?.imageryProvider?.url ?? '?').slice(-12) + ':' + (r ? r.state : 'x') + ':' + (ti.readyImagery ? 'pret' : 'attente') + ':' + (r ? r.level : '-'); etats[cle] = (etats[cle] || 0) + 1; } } const c = s.camera.positionCartographic; return JSON.stringify({ rayon: g.ellipsoid.maximumRadius, tuiles: tuiles.length, niveaux: [...new Set(tuiles.map((t) => t.level))], etats, fondu: [g.lightingFadeOutDistance, g.lightingFadeInDistance], lumiere: [s.light.direction.x, s.light.direction.y, s.light.direction.z].map((v) => +v.toFixed(3)), cam: [s.camera.position.x, s.camera.position.y, s.camera.position.z].map((v) => Math.round(v / 1000)), h: Math.round(c.height / 1000), lon: +(c.longitude * 57.3).toFixed(1), lat: +(c.latitude * 57.3).toFixed(1), base: g.baseColor.toCssColorString(), erreurs: window.__erreurs ?? [] }); })()";
(async () => {
  const sources = await lancerSources();
  const serveur = await lancerServeur({ HORIZONS_URL: `${sources.url}/horizons.api`, USGS_URL: `${sources.url}/usgs.csv` });
  try {
    const listing = await (await fetch(`${serveur.url}/api/v1/astres`)).json();
    const mars = listing.astres.find((a) => a.id === 'mars');
    console.log('MARS', JSON.stringify({ rayons: mars.rayons, perivolume: mars.perivolume, rotation: mars.rotation, trajet: mars.trajet?.points.slice(0, 6), periode: mars.trajet?.periode }));
    const vu = await observerPage(trouverChrome(), serveur.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/mars' }, { attendre: 2000 }, { capturer: true }, { lire: DIAG }, { attendre: 8000 }, { capturer: true }, { lire: DIAG }] });
    console.log('MESSAGES', JSON.stringify(vu.messages));
    vu.lus.forEach((lu, k) => {
      const texte = String(lu);
      if (texte.length < 20000) { console.log('LU', k, texte); return; }
      console.log(`=====DEBUT-IMAGE e2e-${k}=====`); console.log(texte.replace(/(.{4000})/g, '$1\n')); console.log('=====FIN-IMAGE');
    });
  } finally { await serveur.arreter(); await sources.arreter(); }
})();
