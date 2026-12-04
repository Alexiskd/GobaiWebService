// Essai jetable : démarre le site compilé (vraies sources, vraies tuiles), pose la caméra sur des lieux choisis et écrit des captures dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
const LIEUX = [
  ['paris-6km', 2.35, 48.86, 6, 18000, true], ['paris-3km', 2.35, 48.86, 3, 16000, true], ['geneve-4km', 6.14, 46.2, 4, 18000, true], ['bale-4km', 7.59, 47.56, 4, 16000],
  ['hendaye-3km', -1.77, 43.35, 3, 16000], ['marseille-4km', 5.36, 43.29, 4, 16000], ['tourcoing-4km', 3.16, 50.72, 4, 16000], ['zandvoort-3km', 4.53, 52.37, 3, 16000], ['luxembourg-4km', 6.0, 49.53, 4, 16000],
];
const DIAG = "(() => { const w = window.__cesium; const s = w.scene; const g = s.globe; const c = s.camera.positionCartographic; const couches = []; for (let i = 0; i < w.imageryLayers.length; i++) { const l = w.imageryLayers.get(i); couches.push([l.imageryProvider.constructor.name, String(l.imageryProvider.url ?? '').slice(8, 30), l.show]); } const t = g._surface && g._surface._tilesToRender ? g._surface._tilesToRender : []; return JSON.stringify({ h: Math.round(c.height), lon: +(c.longitude * 180 / Math.PI).toFixed(3), lat: +(c.latitude * 180 / Math.PI).toFixed(3), charge: g.tilesLoaded, couches, gl: s.context._gl.getError(), rendus: t.length, niveaux: [...new Set(t.map((x) => x.level))], imageries: t.slice(0, 3).map((x) => (x.data && x.data.imagery ? x.data.imagery : []).map((i) => [i.readyImagery ? i.readyImagery.level : null, i.readyImagery ? i.readyImagery.state : null, i.loadingImagery ? i.loadingImagery.state : null])) }); })()";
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
      if (m.method === 'Network.responseReceived') { const u = new URL(m.params.response.url); if (u.host.includes('127.0.0.1')) return; const cle = `${u.host}${u.pathname.includes('wms') ? ' wms' : ''} ${m.params.response.status}`; reseau.set(cle, (reseau.get(cle) ?? 0) + 1); }
      if (m.method === 'Network.loadingFailed') echecs.push(`${m.params.errorText} ${m.params.canceled ? 'annulée' : ''}`); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    const evaluer = async (expression) => (await envoyer('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
    await envoyer('Runtime.enable'); await envoyer('Page.enable'); await envoyer('Log.enable'); await envoyer('Network.enable'); await envoyer('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.gpu;' }); await envoyer('Emulation.setTimezoneOverride', { timezoneId: fuseau(heure) });
    const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? ''; await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: 'fr-FR,fr' });
    await envoyer('Emulation.setDeviceMetricsOverride', tel ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    const t0 = Date.now();
    await envoyer('Page.navigate', { url: site + '/' });
    let fini = false; let finiA = 0;
    for (let k = 0; k < 400 && !fini; k += 1) { await pause(100); fini = await evaluer("getComputedStyle(document.querySelector('[role=progressbar]').parentElement.parentElement).display === 'none'") ?? false; finiA = Date.now() - t0; }
    const capturer = async (image) => {
      const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 80 });
      console.log(`=====DEBUT-IMAGE ${image} chargement-fini=${fini}@${finiA}ms reseau=${JSON.stringify([...reseau])} echecs=${JSON.stringify(echecs.slice(-6))} console=${JSON.stringify(messages)}=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    };
    await pause(9000); await capturer(tel ? 'tel-monde' : 'monde');
    if (!tel) for (const [nom, lon, lat, km, attente, sans] of LIEUX) {
      await evaluer(`window.__poser(${lon}, ${lat}, ${km})`); await pause(attente); console.log('DIAG', nom, await evaluer(DIAG)); await capturer(nom);
      if (sans) { await evaluer("(() => { const w = window.__cesium; for (let i = 0; i < w.imageryLayers.length; i++) { const l = w.imageryLayers.get(i); if (i > 0) l.show = false; } })()"); await pause(5000); console.log('DIAG', nom + '-sentinel', await evaluer(DIAG)); await capturer(nom + '-sentinel'); await evaluer("(() => { const w = window.__cesium; for (let i = 0; i < w.imageryLayers.length; i++) w.imageryLayers.get(i).show = true; })()"); }
    }
    canal.close();
  } finally { try { process.kill(-nav.pid, 'SIGKILL'); } catch {} await pause(300); }
}
(async () => {
  const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '4321' }, stdio: 'inherit' });
  const site = 'http://127.0.0.1:4321';
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch(site + '/api/v1/health')).ok) break; } catch {} await pause(200); }
    await pause(5000);
    const texte = await (await fetch(site + '/api/v1/astres')).text(); const { astres } = JSON.parse(texte);
    const terre = astres.find((a) => a.id === 'terre');
    console.log('LISTING', texte.length, 'octets ; sources', JSON.stringify(terre.couches[0].sources.map((s) => [s.id, (s.emprise ?? []).flat().reduce((t, a) => t + a.length, 0), JSON.stringify(s.emprise ?? []).length])));
    await session(site, { heure: 0 });
  } finally { serveur.kill(); }
})();
