// Essai jetable : démarre le site compilé (vraies sources, vraies tuiles), l'ouvre dans Chrome et écrit des captures de la scène dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
async function visiter(site, { heure, tel, chemin = '/', glisser = null, molettes = [], image, attente = 8000, apres = 6000 }) {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-chrome-'));
  const nav = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  try {
    const port = await new Promise((ok, ko) => { let j = ''; nav.stderr.on('data', (m) => { j += m; const t = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(j); if (t) ok(t[1]); }); nav.once('exit', () => ko(new Error('Chrome arrêté'))); });
    const onglet = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const canal = new WebSocket(onglet.webSocketDebuggerUrl); await new Promise((ok) => canal.addEventListener('open', ok));
    const attentes = new Map(); let n = 0; const messages = [];
    canal.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id) attentes.get(m.id)?.(m);
      if (m.method === 'Runtime.consoleAPICalled') messages.push('console.' + m.params.type + ' ' + JSON.stringify(m.params.args?.map((a) => a.value ?? a.description)));
      if (m.method === 'Runtime.exceptionThrown') messages.push('erreur ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      if (m.method === 'Log.entryAdded') messages.push('journal ' + m.params.entry.level + ' ' + m.params.entry.text + ' ' + (m.params.entry.url || '')); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    await envoyer('Runtime.enable'); await envoyer('Page.enable'); await envoyer('Log.enable'); await envoyer('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.gpu;' }); await envoyer('Emulation.setTimezoneOverride', { timezoneId: fuseau(heure) });
    const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? ''; await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: 'fr-FR,fr' });
    await envoyer('Emulation.setDeviceMetricsOverride', tel ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    if (tel) await envoyer('Emulation.setTouchEmulationEnabled', { enabled: true });
    const t0 = Date.now();
    await envoyer('Page.navigate', { url: site + chemin });
    let toiles = 0;
    for (let k = 0; k < 150 && toiles < 2; k += 1) { await pause(100); toiles = (await envoyer('Runtime.evaluate', { expression: "document.querySelectorAll('canvas').length", returnByValue: true })).result?.result?.value ?? 0; }
    const premiere = Date.now() - t0;
    await pause(attente);
    if (glisser) { const [x0, y0, x1, y1] = glisser; await envoyer('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 }); await envoyer('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 }); for (let k = 1; k <= 20; k += 1) { await envoyer('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + ((x1 - x0) * k) / 20, y: y0 + ((y1 - y0) * k) / 20, button: 'left', buttons: 1 }); await pause(50); } await envoyer('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1 }); await pause(2500); }
    for (const [delta, fois] of molettes) { const c = tel ? { x: 195, y: 422 } : { x: 640, y: 360 }; for (let k = 0; k < fois; k += 1) { await envoyer('Input.dispatchMouseEvent', { type: 'mouseWheel', ...c, deltaX: 0, deltaY: delta }); await pause(80); } await pause(1500); }
    if (molettes.length) await pause(apres);
    const etat = (await envoyer('Runtime.evaluate', { expression: "JSON.stringify({ theme: document.documentElement.dataset.theme, toiles: [...document.querySelectorAll('canvas')].map((c) => [c.width, c.height]), info: [document.querySelector('aside .t-h4')?.textContent, document.querySelector('aside .t-body2')?.textContent], lien: (() => { const a = document.querySelector('a[href=\"/donnees\"]'); return a && !a.hidden ? a.textContent : null; })(), fenetre: document.querySelector('aside')?.textContent, reperes: [...document.querySelectorAll('[data-astre]')].filter((r) => !r.hidden).map((r) => r.dataset.astre) })", returnByValue: true })).result?.result?.value;
    const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 82 });
    console.log(`=====DEBUT-IMAGE ${image} toiles=${premiere}ms etat=${etat} console=${JSON.stringify(messages)}=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    canal.close();
  } finally { try { process.kill(-nav.pid, 'SIGKILL'); } catch {} await pause(300); }
}
(async () => {
  const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '4321' }, stdio: 'inherit' });
  const site = 'http://127.0.0.1:4321';
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch(site + '/api/v1/health')).ok) break; } catch {} await pause(200); }
    await pause(6000);
    await visiter(site, { heure: 0, image: 'nuit-terre' });
    await visiter(site, { heure: 0, chemin: '/informations', glisser: [720, 250, 640, 360], image: 'nuit-tourne' });
    await visiter(site, { heure: 0, chemin: '/informations', glisser: [720, 250, 640, 360], molettes: [[-400, 10]], image: 'nuit-mexique' });
    await visiter(site, { heure: 0, chemin: '/informations', glisser: [720, 250, 640, 360], molettes: [[-400, 10], [-300, 14]], image: 'nuit-mexique-pres', apres: 10000 });
    await visiter(site, { heure: 0, chemin: '/informations', glisser: [720, 250, 640, 360], molettes: [[-1000, 40]], image: 'nuit-mexique-sol', apres: 12000 });
  } finally { serveur.kill(); }
})();
