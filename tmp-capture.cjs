// Essai jetable : démarre le site compilé (vraies sources), ouvre Vénus, la Terre, Mars et la Lune, et écrit des captures dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
const DIAG = "(() => { const w = window.__cesium; if (!w) return 'sans globe'; const s = w.scene; const g = s.globe; const c = s.camera.positionCartographic; const couches = []; for (let i = 0; i < w.imageryLayers.length; i++) { const l = w.imageryLayers.get(i); couches.push([String(l.imageryProvider?.url ?? '').slice(8, 60), l.show, +l.alpha.toFixed(2), +l.dayAlpha.toFixed(2), +l.nightAlpha.toFixed(2), l.imageryProvider?.tilingScheme?.constructor?.name]); } const C = c.constructor; const hauteurs = []; for (let i = -2; i <= 2; i++) { const p = new C(c.longitude + i * 0.004, c.latitude, 0); const h = g.getHeight(p); hauteurs.push(h === undefined ? null : Math.round(h)); } return JSON.stringify({ rayon: Math.round(g.ellipsoid.maximumRadius / 1000), h: Math.round(c.height / 1000), lon: +(c.longitude * 180 / Math.PI).toFixed(2), lat: +(c.latitude * 180 / Math.PI).toFixed(2), charge: g.tilesLoaded, exageration: +s.verticalExaggeration.toFixed(2), hauteurs, niveaux: (() => { const n = {}; for (const tuile of g._surface?._tilesToRender ?? []) n[tuile.level] = (n[tuile.level] ?? 0) + 1; return n; })(), terrain: g.terrainProvider?.constructor?.name, erreurs: (window.__erreurs ?? []).length, couches }); })()";
const INFOS = "JSON.stringify({ chemin: location.pathname, lien: document.querySelector('a[href=\"/donnees\"]')?.hidden === false, fenetre: document.querySelector('aside')?.textContent?.slice(0, 400) ?? '' })";
const ATMOS = "JSON.stringify((window.__atmos ?? []).map(([a, c]) => [c.mesh.visible, c.mesh.material.side, c.mesh.material.depthTest, +c.mesh.scale.x.toFixed(0)]))";
async function session(site, chemin, { sansOmbre = false, donnees = false, heure = 0, tel = false, profond = false, telecharger = false, poses = [], relatives = [], nom: nomForce = '' }) {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-chrome-'));
  const nav = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  const nom = nomForce || chemin.replace(/\W/g, '') || 'terre';
  try {
    const port = await new Promise((ok, ko) => { let j = ''; nav.stderr.on('data', (m) => { j += m; const t = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(j); if (t) ok(t[1]); }); nav.once('exit', () => ko(new Error('Chrome arrêté'))); });
    const onglet = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const canal = new WebSocket(onglet.webSocketDebuggerUrl); await new Promise((ok) => canal.addEventListener('open', ok));
    const attentes = new Map(); let n = 0; const messages = []; const reseau = new Map(); const echecs = []; const departs = new Map(); const durees = [];
    canal.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id) attentes.get(m.id)?.(m);
      if (m.method === 'Runtime.consoleAPICalled') messages.push('console.' + m.params.type + ' ' + JSON.stringify(m.params.args?.map((a) => a.value ?? a.description)));
      if (m.method === 'Runtime.exceptionThrown') messages.push('erreur ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      if (m.method === 'Log.entryAdded') messages.push('journal ' + m.params.entry.level + ' ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
      if (m.method === 'Network.requestWillBeSent' && m.params.request.url.includes('/api/v1/cartes/relief/')) departs.set(m.params.requestId, [m.params.request.url.split('/relief/')[1], Date.now()]); if (m.method === 'Network.responseReceived' && departs.has(m.params.requestId)) { const [tuile, depart] = departs.get(m.params.requestId); durees.push(`${tuile}:${m.params.response.status}:${((Date.now() - depart) / 1000).toFixed(1)}s`); } if (m.method === 'Network.responseReceived') { const u = new URL(m.params.response.url); if (u.pathname.startsWith('/api/v1/cartes/relief/')) { const cle = `relief ${u.pathname.split('/')[5]} z${u.pathname.split('/')[6]} ${m.params.response.status}`; reseau.set(cle, (reseau.get(cle) ?? 0) + 1); return; } if (u.pathname.startsWith('/textures/')) { const cle = `${u.pathname} ${m.params.response.status}`; reseau.set(cle, (reseau.get(cle) ?? 0) + 1); return; } if (u.host.includes('127.0.0.1')) return; const cle = `${u.host} ${u.pathname.split('/').slice(0, 5).join('/')} ${m.params.response.status}`; reseau.set(cle, (reseau.get(cle) ?? 0) + 1); }
      if (m.method === 'Network.loadingFailed') echecs.push(`${m.params.errorText} ${m.params.canceled ? 'annulée' : ''}`);
      if (m.method === 'Browser.downloadWillBegin' || m.method === 'Page.downloadWillBegin') console.log('TELECHARGEMENT-DEBUT', nom, m.method, String(m.params.url).slice(0, 120), m.params.suggestedFilename);
      if (m.method === 'Browser.downloadProgress' && m.params.state !== 'inProgress') console.log('TELECHARGEMENT-FIN', nom, m.params.state, m.params.receivedBytes); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    const evaluer = async (expression) => (await envoyer('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
    await envoyer('Runtime.enable'); await envoyer('Page.enable'); await envoyer('Log.enable'); await envoyer('Network.enable'); await envoyer('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.gpu;' }); await envoyer('Emulation.setTimezoneOverride', { timezoneId: fuseau(heure) });
    await envoyer('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: '/tmp/telechargements', eventsEnabled: true });
    const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? ''; await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: 'fr-FR,fr' });
    await envoyer('Emulation.setDeviceMetricsOverride', tel ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    if (tel) await envoyer('Emulation.setTouchEmulationEnabled', { enabled: true });
    const t0 = Date.now();
    await envoyer('Page.navigate', { url: site + chemin });
    let fini = false; let finiA = 0;
    for (let k = 0; k < 400 && !fini; k += 1) { await pause(100); fini = await evaluer("getComputedStyle(document.querySelector('[role=progressbar]').parentElement.parentElement).display === 'none'") ?? false; finiA = Date.now() - t0; }
    const capturer = async (image) => {
      const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 82 });
      console.log(`=====DEBUT-IMAGE ${image} chargement-fini=${fini}@${finiA}ms reseau=${JSON.stringify([...reseau])} echecs=${JSON.stringify(echecs.slice(-6))} console=${JSON.stringify(messages)}=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    };
    const cliquer = async (selecteur) => { const c = await evaluer(`(() => { const r = document.querySelector(${JSON.stringify(selecteur)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`); await envoyer('Input.dispatchMouseEvent', { type: 'mouseMoved', ...c }); await envoyer('Input.dispatchMouseEvent', { type: 'mousePressed', ...c, button: 'left', clickCount: 1 }); await envoyer('Input.dispatchMouseEvent', { type: 'mouseReleased', ...c, button: 'left', clickCount: 1 }); };
    const molette = async (fois, delta) => { for (let k = 0; k < fois; k += 1) { await envoyer('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 360, deltaX: 0, deltaY: delta }); await pause(60); } };
    await pause(9000); const ouverture = await evaluer(DIAG); console.log('DIAG', nom, 'ouverture', ouverture); console.log('INFOS', nom, await evaluer(INFOS)); console.log('ATMOS', nom, 'ouverture', await evaluer(ATMOS)); await capturer(`${nom}${tel ? '-tel' : ''}-ouverture`);
    if (profond) {
      const { lon, lat, rayon } = JSON.parse(ouverture);
      await molette(30, -100); await pause(9000); console.log('DIAG', nom, 'pres', await evaluer(DIAG)); await capturer(`${nom}-pres`);
      await molette(30, -100); await pause(9000); console.log('DIAG', nom, 'tres-pres', await evaluer(DIAG)); await capturer(`${nom}-tres-pres`);
      await evaluer(`window.__poser(${lon + 180}, ${-lat}, ${rayon * 1.5})`); await pause(8000); console.log('DIAG', nom, 'nuit', await evaluer(DIAG)); await capturer(`${nom}-nuit`);
      await evaluer(`window.__poser(${lon + 90}, ${lat}, ${rayon * 2})`); await pause(8000); console.log('DIAG', nom, 'terminateur', await evaluer(DIAG)); await capturer(`${nom}-terminateur`);
      await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(3000); console.log('DIAG', nom, 'sans-ombre', await evaluer(DIAG)); await capturer(`${nom}-terminateur-sans-ombre`);
      await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(3000);
    }
    if (relatives.length) {   // poses autour du point de l'ouverture : écart de longitude, latitude retournée ou non, altitude
      const { lon, lat } = JSON.parse(ouverture);
      for (const [etiquette, dlon, retourne, km, attente, ombre] of relatives) {
        await evaluer(`window.__poser(${lon + dlon}, ${retourne ? -lat : lat}, ${km})`); await pause(attente);
        console.log('DIAG', nom, etiquette, await evaluer(DIAG)); console.log('ATMOS', nom, etiquette, await evaluer(ATMOS)); await capturer(`${nom}-${etiquette}`);
        if (ombre) { await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(3000); console.log('ATMOS', nom, etiquette + '-sans-ombre', await evaluer(ATMOS)); await capturer(`${nom}-${etiquette}-sans-ombre`); await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(2000); }
      }
    }
    if (sansOmbre) { await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(2500); }
    for (const [etiquette, lon, lat, km, attente] of poses) {   // poses choisies : longitude et latitude de l'astre, altitude en km
      await evaluer(`window.__poserAstre(${lon}, ${lat}, ${km})`); await pause(attente); console.log('INFOS', nom, etiquette, await evaluer(INFOS)); console.log('DIAG', nom, etiquette, await evaluer(DIAG)); console.log('DUREES', nom, etiquette, JSON.stringify(durees.splice(0))); await capturer(`${nom}-${etiquette}`); console.log('TROIS', nom, etiquette, await evaluer('window.__trois()')); await pause(1500); console.log('TROIS', nom, etiquette + '-bis', await evaluer('window.__trois()')); await capturer(`${nom}-${etiquette}-bis`);
    }
    if (donnees) { await cliquer('a[href="/donnees"]'); await pause(1500); console.log('INFOS', nom, 'donnees', await evaluer(INFOS)); await capturer(`${nom}-donnees`); }
    if (telecharger) {
      await cliquer('a[href="/donnees"]'); await pause(2000); console.log('INFOS', nom, 'donnees', await evaluer(INFOS)); await capturer(`${nom}-donnees`);
      const debut = Date.now(); await cliquer('aside li button'); let occupe = true; for (let k = 0; k < 600 && occupe; k += 1) { await pause(250); occupe = await evaluer("document.querySelector('aside li button')?.disabled === true"); }
      await pause(3000); console.log('TELECHARGEMENT', nom, `${((Date.now() - debut) / 1000).toFixed(1)} s`, JSON.stringify(fs.existsSync('/tmp/telechargements') ? fs.readdirSync('/tmp/telechargements').map((f) => [f, fs.statSync(path.join('/tmp/telechargements', f)).size]) : []));
    }
    console.log('CONSOLE', nom, JSON.stringify(messages));
    console.log('DOSSIER', nom, JSON.stringify(fs.readdirSync('/tmp/telechargements').map((f) => [f, fs.statSync(path.join('/tmp/telechargements', f)).size])));
    canal.close();
  } finally { try { process.kill(-nav.pid, 'SIGKILL'); } catch {} await pause(300); }
}
(async () => {
  fs.mkdirSync('/tmp/telechargements', { recursive: true });
  const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '4321' }, stdio: 'inherit' });
  const site = 'http://127.0.0.1:4321';
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch(site + '/api/v1/health')).ok) break; } catch {} await pause(200); }
    await pause(5000);
    const texte = await (await fetch(site + '/api/v1/astres')).text(); const { astres } = JSON.parse(texte);
    for (const a of astres) if (a.atmosphere || a.couches.length || a.modele) console.log('LISTING', a.id, JSON.stringify(a.modele), JSON.stringify(a.rayons), a.couches.map((c) => c.sources.map((s) => `${s.id}:${s.niveaux}:${s.teinte ? 'teinte' : '-'}`).join('+')).join(' '), a.rotation ? 'rotation ' + a.rotation.vitesse : '-', 'atmosphere', JSON.stringify(a.atmosphere));
    for (const image of ['/modeles/phobos.glb', '/modeles/deimos.glb']) { const r = await fetch(site + image); console.log('TEXTURE', image, r.status, r.headers.get('content-type'), (await r.arrayBuffer()).byteLength); }
    for (const [chemin, r, f] of [['/io', 1821, 30], ['/europe', 1561, 30], ['/ganymede', 2634, 30], ['/callisto', 2410, 30], ['/encelade', 252, 30], ['/titan', 2575, 30], ['/mimas', 198, 30], ['/tethys', 531, 30], ['/dione', 561, 30], ['/rhea', 763, 30], ['/japet', 734, 100]]) await session(site, chemin, { sansOmbre: true, donnees: chemin === '/io' || chemin === '/mimas', poses: [['face-planete', 0, 0, 2 * r, 6000], ['dos-planete', 180, 0, f * r, 6000], ['meridien-0', 0, 0, r / 3, 6000]] });
    await session(site, '/phobos', { donnees: true, sansOmbre: true, poses: [['stickney', -49, -1, 14, 5000], ['face-mars', 0, 0, 30, 5000], ['dos-mars', 180, 0, 110, 5000], ['pole-nord', 0, 89, 30, 5000]] });
    await session(site, '/deimos', { donnees: true, sansOmbre: true, poses: [['face-mars', 0, 0, 25, 5000], ['est', 90, 0, 25, 5000], ['dos-mars', 180, 0, 70, 5000]] });
    await session(site, '/phobos', { tel: true, nom: 'phobos-tel' });
    await session(site, '/mars', { nom: 'mars' });
  } finally { serveur.kill(); }
})();
