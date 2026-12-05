// Essai jetable : démarre le site compilé (vraies sources), pose la caméra sur des lieux choisis et écrit des captures dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
const maintenant = new Date(); const heuresUTC = maintenant.getUTCHours() + maintenant.getUTCMinutes() / 60;
const soleil = (((12 - heuresUTC) * 15 + 540) % 360) - 180;   // longitude sous le Soleil, à peu près
const nuit = ((soleil + 360) % 360) - 180;                     // longitude de minuit
const crepuscule = ((soleil + 90 + 540) % 360) - 180;          // terminateur du soir
const DIAG = "(() => { const w = window.__cesium; const s = w.scene; const g = s.globe; const c = s.camera.positionCartographic; const couches = []; for (let i = 0; i < w.imageryLayers.length; i++) { const l = w.imageryLayers.get(i); couches.push([String(l.imageryProvider?.url ?? '').slice(8, 30), l.show, +l.alpha.toFixed(2), +l.dayAlpha.toFixed(2), +l.nightAlpha.toFixed(2)]); } return JSON.stringify({ h: Math.round(c.height / 1000), lon: +(c.longitude * 180 / Math.PI).toFixed(1), lat: +(c.latitude * 180 / Math.PI).toFixed(1), charge: g.tilesLoaded, eclairage: g.enableLighting, fondu: [Math.round(g.lightingFadeOutDistance / 1000), Math.round(g.lightingFadeInDistance / 1000)], couches }); })()";
const NOMS = "JSON.stringify([...document.querySelectorAll('div[aria-hidden=\"true\"] > span.t-overline')].map((n) => { const c = n.getBoundingClientRect(); return [n.textContent, n.hidden, n.style.opacity, Math.round(c.left + c.width / 2), Math.round(c.top + c.height / 2)]; }))";
async function session(site, { heure = 0, tel = false }) {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-chrome-'));
  const nav = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  try {
    const port = await new Promise((ok, ko) => { let j = ''; nav.stderr.on('data', (m) => { j += m; const t = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(j); if (t) ok(t[1]); }); nav.once('exit', () => ko(new Error('Chrome arrêté'))); });
    const onglet = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const canal = new WebSocket(onglet.webSocketDebuggerUrl); await new Promise((ok) => canal.addEventListener('open', ok));
    const attentes = new Map(); let n = 0; const messages = []; const reseau = new Map(); const echecs = [];
    canal.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id) attentes.get(m.id)?.(m);
      if (m.method === 'Runtime.consoleAPICalled') messages.push('console.' + m.params.type + ' ' + JSON.stringify(m.params.args?.map((a) => a.value ?? a.description)));
      if (m.method === 'Runtime.exceptionThrown') messages.push('erreur ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      if (m.method === 'Log.entryAdded') messages.push('journal ' + m.params.entry.level + ' ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
      if (m.method === 'Network.responseReceived') { const u = new URL(m.params.response.url); if (u.host.includes('127.0.0.1')) { if (u.pathname.includes('textures')) reseau.set('nuages ' + m.params.response.status, 1); return; } const cle = `${u.host}${u.pathname.includes('wms') ? ' wms' : ''} ${m.params.response.status}`; reseau.set(cle, (reseau.get(cle) ?? 0) + 1); }
      if (m.method === 'Network.loadingFailed') echecs.push(`${m.params.errorText} ${m.params.canceled ? 'annulée' : ''}`); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    const evaluer = async (expression) => (await envoyer('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
    await envoyer('Runtime.enable'); await envoyer('Page.enable'); await envoyer('Log.enable'); await envoyer('Network.enable'); await envoyer('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.gpu;' }); await envoyer('Emulation.setTimezoneOverride', { timezoneId: fuseau(heure) });
    await envoyer('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: '/tmp/telechargements' });
    const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? ''; await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: 'fr-FR,fr' });
    await envoyer('Emulation.setDeviceMetricsOverride', tel ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    if (tel) await envoyer('Emulation.setTouchEmulationEnabled', { enabled: true });
    const t0 = Date.now();
    await envoyer('Page.navigate', { url: site + '/' });
    let fini = false; let finiA = 0;
    for (let k = 0; k < 400 && !fini; k += 1) { await pause(100); fini = await evaluer("getComputedStyle(document.querySelector('[role=progressbar]').parentElement.parentElement).display === 'none'") ?? false; finiA = Date.now() - t0; }
    const capturer = async (image) => {
      const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 82 });
      console.log(`=====DEBUT-IMAGE ${image} chargement-fini=${fini}@${finiA}ms reseau=${JSON.stringify([...reseau])} echecs=${JSON.stringify(echecs.slice(-6))} console=${JSON.stringify(messages)}=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    };
    const cliquer = async (selecteur) => { const c = await evaluer(`(() => { const r = document.querySelector(${JSON.stringify(selecteur)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`); await envoyer('Input.dispatchMouseEvent', { type: 'mouseMoved', ...c }); await envoyer('Input.dispatchMouseEvent', { type: 'mousePressed', ...c, button: 'left', clickCount: 1 }); await envoyer('Input.dispatchMouseEvent', { type: 'mouseReleased', ...c, button: 'left', clickCount: 1 }); };
    await pause(9000); console.log('SOLEIL', soleil.toFixed(1), 'NUIT', nuit.toFixed(1)); console.log('NOMS', await evaluer(NOMS)); if (!tel) console.log('DIAG monde', await evaluer(DIAG)); await capturer(tel ? 'tel-monde' : 'monde');
    if (tel) {
      await cliquer('main > button'); await pause(1500); await capturer('tel-feuille');
      await cliquer('[role="dialog"] [aria-pressed]:nth-child(4)'); await pause(2500); await capturer('tel-sans-ombre');
    } else {
      for (const [nom, lon, lat, km, attente] of [['nuit-asie', nuit, 25, 20000, 12000], ['crepuscule-12000', crepuscule, 20, 12000, 12000], ['crepuscule-6000', crepuscule, 20, 6000, 9000], ['crepuscule-2500', crepuscule, 30, 2500, 9000]]) {
        await evaluer(`window.__poser(${lon}, ${lat}, ${km})`); await pause(attente); console.log('DIAG', nom, await evaluer(DIAG)); console.log('NOMS', nom, await evaluer(NOMS)); await capturer(nom);
      }
      await evaluer(`window.__poser(${crepuscule}, 20, 12000)`); await pause(4000);
      await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(3000); console.log('DIAG sans-ombre', await evaluer(DIAG)); await capturer('crepuscule-12000-sans-ombre');
      await cliquer('[role="toolbar"] button:nth-of-type(4)'); await pause(3000); console.log('DIAG ombre-rendue', await evaluer(DIAG));
      await cliquer('a[href="/donnees"]'); await pause(2000); await capturer('donnees');
      const debut = Date.now(); await cliquer('aside li button'); let occupe = true; for (let k = 0; k < 600 && occupe; k += 1) { await pause(250); occupe = await evaluer("document.querySelector('aside li button')?.disabled === true"); }
      await pause(3000); console.log('TELECHARGEMENT', `${((Date.now() - debut) / 1000).toFixed(1)} s`, JSON.stringify(fs.existsSync('/tmp/telechargements') ? fs.readdirSync('/tmp/telechargements').map((f) => [f, fs.statSync(path.join('/tmp/telechargements', f)).size]) : []));
      await capturer('apres-telechargement');
    }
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
    const terre = astres.find((a) => a.id === 'terre');
    console.log('LISTING', texte.length, 'octets ; ombre', JSON.stringify(terre.ombre).slice(0, 300), '; continents', terre.continents?.lieux.length, '; couche', JSON.stringify(terre.couches[0].noms));
    await session(site, { heure: 0 });
    await session(site, { heure: 12, tel: true });
  } finally { serveur.kill(); }
})();
