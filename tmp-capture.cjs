// Essai jetable : démarre le site compilé (vraies sources), l'ouvre dans Chrome et écrit des captures de la scène dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
async function visiter(site, { heure, tel, chemin = '/', molette = 0, image, attente = 4000 }) {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-chrome-'));
  const nav = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  try {
    const port = await new Promise((ok, ko) => { let j = ''; nav.stderr.on('data', (m) => { j += m; const t = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(j); if (t) ok(t[1]); }); nav.once('exit', () => ko(new Error('Chrome arrêté'))); });
    const onglet = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const canal = new WebSocket(onglet.webSocketDebuggerUrl); await new Promise((ok) => canal.addEventListener('open', ok));
    const attentes = new Map(); let n = 0; const messages = [];
    canal.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id) attentes.get(m.id)?.(m);
      if (m.method === 'Runtime.consoleAPICalled') messages.push('console.' + m.params.type + ' ' + JSON.stringify(m.params.args?.map((a) => a.value ?? a.description)));
      if (m.method === 'Runtime.exceptionThrown') messages.push('erreur ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      if (m.method === 'Log.entryAdded') messages.push('journal ' + m.params.entry.level + ' ' + m.params.entry.text); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    await envoyer('Runtime.enable'); await envoyer('Page.enable'); await envoyer('Log.enable'); await envoyer('Emulation.setTimezoneOverride', { timezoneId: fuseau(heure) });
    await envoyer('Emulation.setDeviceMetricsOverride', tel ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    if (tel) await envoyer('Emulation.setTouchEmulationEnabled', { enabled: true });
    const t0 = Date.now();
    await envoyer('Page.navigate', { url: site + chemin });
    let toile = null;
    for (let k = 0; k < 100 && !toile; k += 1) { await pause(100); toile = (await envoyer('Runtime.evaluate', { expression: "document.querySelector('canvas') ? 'oui' : null", returnByValue: true })).result?.result?.value; }
    const premiere = Date.now() - t0;
    await pause(attente);
    for (let k = 0; k < molette; k += 1) { await envoyer('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 360, deltaX: 0, deltaY: 400 }); await pause(60); }
    if (molette) await pause(2500);
    const etat = (await envoyer('Runtime.evaluate', { expression: "JSON.stringify({ theme: document.documentElement.dataset.theme, toile: (() => { const c = document.querySelector('canvas'); return c ? [c.width, c.height, c.style.width, c.style.height] : null; })(), webgpu: 'gpu' in navigator })", returnByValue: true })).result?.result?.value;
    const adaptateur = (await envoyer('Runtime.evaluate', { expression: "navigator.gpu ? navigator.gpu.requestAdapter().then((a) => a ? JSON.stringify({ vendeur: a.info?.vendor, architecture: a.info?.architecture, horodatage: a.features.has('timestamp-query') }) : 'aucun') : 'sans API'", awaitPromise: true, returnByValue: true })).result?.result?.value;
    messages.push('adaptateur ' + adaptateur);
    const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 82 });
    console.log(`=====DEBUT-IMAGE ${image} toile=${premiere}ms etat=${etat} console=${JSON.stringify(messages)}=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    canal.close();
  } finally { try { process.kill(-nav.pid, 'SIGKILL'); } catch {} await pause(300); }
}
(async () => {
  const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '4321' }, stdio: 'inherit' });
  const site = 'http://127.0.0.1:4321';
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch(site + '/api/v1/health')).ok) break; } catch {} await pause(200); }
    await visiter(site, { heure: 0, image: 'nuit-terre' });
    await visiter(site, { heure: 12, image: 'jour-terre' });
    await visiter(site, { heure: 0, molette: 14, image: 'nuit-lune' });
    await visiter(site, { heure: 0, molette: 30, image: 'nuit-loin' });
    await visiter(site, { heure: 0, tel: true, image: 'tel-terre' });
    await visiter(site, { heure: 0, chemin: '/?rendu=webgl', image: 'nuit-webgl' });
  } finally { serveur.kill(); }
})();
