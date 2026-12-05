// Essai jetable : démarre le site compilé (vraies sources), ouvre la Lune, Mars, Mercure et la Terre, et écrit des captures dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
const DIAG = "(() => { const w = window.__cesium; if (!w) return 'sans globe'; const s = w.scene; const g = s.globe; const c = s.camera.positionCartographic; const couches = []; for (let i = 0; i < w.imageryLayers.length; i++) { const l = w.imageryLayers.get(i); couches.push([String(l.imageryProvider?.url ?? '').slice(8, 60), l.show, +l.alpha.toFixed(2), +l.dayAlpha.toFixed(2), +l.nightAlpha.toFixed(2), l.imageryProvider?.tilingScheme?.constructor?.name]); } const C = c.constructor; const hauteurs = []; for (let i = -2; i <= 2; i++) { const p = new C(c.longitude + i * 0.004, c.latitude, 0); const h = g.getHeight(p); hauteurs.push(h === undefined ? null : Math.round(h)); } return JSON.stringify({ rayon: Math.round(g.ellipsoid.maximumRadius / 1000), h: Math.round(c.height / 1000), lon: +(c.longitude * 180 / Math.PI).toFixed(2), lat: +(c.latitude * 180 / Math.PI).toFixed(2), charge: g.tilesLoaded, exageration: +s.verticalExaggeration.toFixed(2), hauteurs, niveaux: (() => { const n = {}; for (const tuile of g._surface?._tilesToRender ?? []) n[tuile.level] = (n[tuile.level] ?? 0) + 1; return n; })(), terrain: g.terrainProvider?.constructor?.name, erreurs: (window.__erreurs ?? []).length, couches }); })()";
const PROFOND = "(() => { const w = window.__cesium; if (!w) return 'sans globe'; const s = w.scene; const gl = s.context._gl; const cam = s.camera; const p = cam.position; const n = Math.hypot(p.x, p.y, p.z); const vers = (cam.direction.x * -p.x + cam.direction.y * -p.y + cam.direction.z * -p.z) / n; const cadre = w.container.parentElement; const lire = () => { w.render(); const px = new Uint8Array(4); gl.readPixels(gl.drawingBufferWidth / 2, gl.drawingBufferHeight / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [...px]; }; const avant = lire(); const tuiles = (s.globe._surface?._tilesToRender ?? []).length; const exa = s.verticalExaggeration; s.verticalExaggeration = 0; const plat = lire(); const tuilesPlat = (s.globe._surface?._tilesToRender ?? []).length; s.verticalExaggeration = exa; return JSON.stringify({ perdu: gl.isContextLost(), cache: cadre?.className ?? '', visibilite: cadre ? getComputedStyle(cadre).visibility : '', sousTerre: s.cameraUnderground, regard: +vers.toFixed(3), near: cam.frustum.near, far: cam.frustum.far, fov: +cam.frustum.fov.toFixed(3), exageration: exa, pixel: avant, tuiles, pixelPlat: plat, tuilesPlat, hauteurSol: s.globe.getHeight(cam.positionCartographic), h: Math.round(cam.positionCartographic.height) }); })()";
const SONDE = "(() => { const w = window.__cesium; if (!w) return 'sans globe'; const s = w.scene; w.render(); const surf = s.globe._surface; const tp = surf.tileProvider; const fs = s.frameState; const occ = surf._occluders; const oc = occ.ellipsoid; const c = oc._cameraPositionInScaledSpace; const vis = surf._levelZeroTiles.map((t) => [t.x, t.y, t.state, t.renderable, tp.computeTileVisibility(t, fs, occ), t.data?.tileBoundingRegion ? [Math.round(t.data.tileBoundingRegion.minimumHeight), Math.round(t.data.tileBoundingRegion.maximumHeight)] : null, t.data?.occludeePointInScaledSpace ? [t.data.occludeePointInScaledSpace.x, t.data.occludeePointInScaledSpace.y, t.data.occludeePointInScaledSpace.z].map((v) => +v.toFixed(4)) : null]); const d = surf._debug; return JSON.stringify({ vis, camScaled: c ? +Math.hypot(c.x, c.y, c.z).toFixed(6) : null, limb: oc._distanceToLimbInScaledSpaceSquared, debug: d ? { visites: d.tilesVisited, coupees: d.tilesCulled, rendues: d.tilesRendered, attente: d.tilesWaitingForChildren, profondeur: d.maxDepth, profondeurVisitee: d.maxDepthVisited } : null }); })()";
const CHEMIN = "(() => { const w = window.__cesium; const s = w.scene; w.render(); const surf = s.globe._surface; const tp = surf.tileProvider; const fs = s.frameState; const occ = surf._occluders; const c = s.camera.positionCartographic; let tuile = surf._levelZeroTiles.find((t) => t.rectangle.west <= c.longitude && c.longitude <= t.rectangle.east); const chemin = []; while (tuile && chemin.length < 12) { const d = tuile.data; const r = d?.tileBoundingRegion; const o = d?.occludeePointInScaledSpace; chemin.push({ n: tuile.level, etat: tuile.state, rendable: tuile.renderable, vis: tp.computeTileVisibility(tuile, fs, occ), min: r ? Math.round(r.minimumHeight) : null, max: r ? Math.round(r.maximumHeight) : null, occ: o ? [o.x, o.y, o.z].map((v) => +v.toPrecision(6)) : null, terrain: d?.terrainState, exaEncodage: d?.renderedMesh?.encoding?.exaggeration, normales: d?.renderedMesh?.encoding?.hasGeodeticSurfaceNormals, sse: +surf._tileProvider?.computeTileLoadPriority?.(tuile, fs)?.toFixed?.(2) }); const enfants = tuile.children; tuile = enfants.find((e) => e.rectangle.west <= c.longitude && c.longitude <= e.rectangle.east && e.rectangle.south <= c.latitude && c.latitude <= e.rectangle.north); } return JSON.stringify({ exa: fs.verticalExaggeration, chemin }); })()";
const INFOS = "JSON.stringify({ chemin: location.pathname, lien: document.querySelector('a[href=\"/donnees\"]')?.hidden === false, fenetre: document.querySelector('aside')?.textContent?.slice(0, 400) ?? '' })";
async function session(site, chemin, { heure = 0, tel = false, profond = false, telecharger = false, poses = [] }) {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-chrome-'));
  const nav = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  const nom = chemin.replace(/\W/g, '') || 'terre';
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
    await pause(9000); const ouverture = await evaluer(DIAG); console.log('DIAG', nom, 'ouverture', ouverture); console.log('INFOS', nom, await evaluer(INFOS)); await capturer(`${nom}${tel ? '-tel' : ''}-ouverture`);
    if (profond) {
      const { lon, lat, rayon } = JSON.parse(ouverture);
      await molette(30, -100); await pause(9000); console.log('DIAG', nom, 'pres', await evaluer(DIAG)); await capturer(`${nom}-pres`);
      await molette(30, -100); await pause(9000); console.log('DIAG', nom, 'tres-pres', await evaluer(DIAG)); await capturer(`${nom}-tres-pres`);
      await evaluer(`window.__poser(${lon + 180}, ${-lat}, ${rayon * 1.5})`); await pause(8000); console.log('DIAG', nom, 'nuit', await evaluer(DIAG)); await capturer(`${nom}-nuit`);
      await evaluer(`window.__poser(${lon + 90}, ${lat}, ${rayon * 2})`); await pause(8000); console.log('DIAG', nom, 'terminateur', await evaluer(DIAG)); await capturer(`${nom}-terminateur`);
      await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(3000); console.log('DIAG', nom, 'sans-ombre', await evaluer(DIAG)); await capturer(`${nom}-terminateur-sans-ombre`);
      await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(3000);
    }
    for (const [etiquette, lon, lat, km, attente] of poses) {   // poses choisies : longitude et latitude de l'astre, altitude en km
      await evaluer(`window.__poser(${lon}, ${lat}, ${km})`); await pause(attente); console.log('DIAG', nom, etiquette, await evaluer(DIAG)); console.log('DUREES', nom, etiquette, JSON.stringify(durees.splice(0))); console.log('PROFOND', nom, etiquette, await evaluer(PROFOND)); console.log('SONDE', nom, etiquette, await evaluer(SONDE)); console.log('CHEMIN', nom, etiquette, await evaluer(CHEMIN)); await capturer(`${nom}-${etiquette}`);
    }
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
    for (const a of astres) if (a.couches.length || a.rotation) console.log('LISTING', a.id, JSON.stringify(a.rayons), a.couches.map((c) => c.sources.map((s) => `${s.id}:${s.grille}:${s.niveaux}`).join('+')).join(' '), a.rotation ? 'rotation ' + a.rotation.vitesse : '-', 'ombre', a.ombre ? 'oui' : 'non');
    await session(site, '/lune', { poses: [['orientale-80', -92.8, -19.4, 80, 12000], ['orientale-50', -92.8, -19.4, 50, 10000], ['orientale-40', -92.8, -19.4, 40, 10000], ['orientale-30', -92.8, -19.4, 30, 10000]] });
    await session(site, '/', { poses: [['alpes-80', 7, 46, 80, 12000], ['alpes-30', 7, 46, 30, 12000]] });
  } finally { serveur.kill(); }
})();
