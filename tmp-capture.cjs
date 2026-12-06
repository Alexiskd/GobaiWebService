// Essai jetable : démarre le site compilé (vraies sources, paquets refaits), ouvre les cinq astres de EF-313, compte les tuiles servies par les paquets et par les sources, et écrit des captures dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function session(site, chemin, { tel = false, nom }) {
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
      if (m.method === 'Network.responseReceived') { const r = m.params.response; const u = new URL(r.url); const parts = u.pathname.split('/'); let cle;
        if (u.pathname.startsWith('/api/v1/cartes/paquets/')) cle = `paquet ${parts[5]} z${parts[6]} ${r.status} ${r.mimeType}`;
        else if (u.host.startsWith('127.0.0.1')) { if (!u.pathname.startsWith('/api/')) return; cle = `site ${parts.slice(0, 5).join('/')} ${r.status}`; }
        else cle = `source ${u.host} ${/^\d+$/.test(parts.at(-3) ?? '') ? 'z' + parts.at(-3) : '-'} ${r.status}`;
        reseau.set(cle, (reseau.get(cle) ?? 0) + 1); }
      if (m.method === 'Network.loadingFailed') echecs.push(`${m.params.errorText}${m.params.canceled ? ' annulée' : ''}`); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    const evaluer = async (expression) => (await envoyer('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
    await envoyer('Runtime.enable'); await envoyer('Page.enable'); await envoyer('Log.enable'); await envoyer('Network.enable'); await envoyer('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.gpu;' });
    const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? ''; await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: 'fr-FR,fr' });
    await envoyer('Emulation.setDeviceMetricsOverride', tel ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    if (tel) await envoyer('Emulation.setTouchEmulationEnabled', { enabled: true });
    const t0 = Date.now(); await envoyer('Page.navigate', { url: site + chemin });
    let fini = false; let finiA = 0;
    for (let k = 0; k < 400 && !fini; k += 1) { await pause(100); fini = await evaluer("getComputedStyle(document.querySelector('[role=progressbar]').parentElement.parentElement).display === 'none'") ?? false; finiA = Date.now() - t0; }
    await pause(8000);
    const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 82 });
    console.log(`=====DEBUT-IMAGE ${nom} chargement-fini=${fini}@${finiA}ms=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    console.log('RESEAU', nom, JSON.stringify([...reseau].sort()));
    console.log('ECHECS', nom, JSON.stringify(echecs));
    console.log('CONSOLE', nom, JSON.stringify(messages));
    canal.close();
  } finally { try { process.kill(-nav.pid, 'SIGKILL'); } catch {} await pause(300); }
}
(async () => {
  const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '4321' }, stdio: 'inherit' });
  const site = 'http://127.0.0.1:4321';
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch(site + '/api/v1/health')).ok) break; } catch {} await pause(200); }
    await pause(3000);
    for (const [source, z, x, y] of [['sentinel-2-2016', 3, 1, 7], ['sentinel-2-2016', 2, 1, 1], ['kaguya-tc', 3, 15, 7], ['kaguya-tc', 4, 0, 0], ['nimporte', 0, 0, 0], ['lroc-wac', 'a', 0, 0]]) { const r = await fetch(`${site}/api/v1/cartes/paquets/${source}/${z}/${x}/${y}`); console.log('ROUTE', source, z, x, y, r.status, r.headers.get('content-type'), r.headers.get('cache-control'), (await r.arrayBuffer()).byteLength); }
    for (const [chemin, nom] of [['/', 'terre'], ['/lune', 'lune'], ['/mars', 'mars'], ['/mercure', 'mercure'], ['/venus', 'venus']]) await session(site, chemin, { nom });
    for (const [chemin, nom] of [['/', 'terre-tel'], ['/mars', 'mars-tel']]) await session(site, chemin, { tel: true, nom });
  } finally { serveur.kill(); }
})();
