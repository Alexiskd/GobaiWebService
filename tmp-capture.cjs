// Essai jetable : démarre le site compilé, l'ouvre dans Chrome et écrit des captures du bandeau dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
async function visiter(url, { heure, tel, langues, image }) {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-chrome-'));
  const nav = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  try {
    const port = await new Promise((ok, ko) => { let j = ''; nav.stderr.on('data', (m) => { j += m; const t = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(j); if (t) ok(t[1]); }); nav.once('exit', () => ko(new Error('Chrome arrêté'))); });
    const onglet = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const canal = new WebSocket(onglet.webSocketDebuggerUrl); await new Promise((ok) => canal.addEventListener('open', ok));
    const attentes = new Map(); let n = 0;
    canal.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id) attentes.get(m.id)?.(m); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    await envoyer('Page.enable'); await envoyer('Emulation.setTimezoneOverride', { timezoneId: fuseau(heure) });
    const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? ''; await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: langues });
    await envoyer('Emulation.setDeviceMetricsOverride', tel ? { width: 390, height: 844, deviceScaleFactor: 3, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 3, mobile: false });
    await envoyer('Page.navigate', { url }); await pause(3000);
    const polices = (await envoyer('Runtime.evaluate', { expression: "JSON.stringify([...document.fonts].filter((p) => p.status === 'loaded').map((p) => p.unicodeRange.slice(0, 24)))", returnByValue: true })).result.result.value;
    const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 90, clip: { x: 0, y: 0, width: tel ? 390 : 440, height: 90, scale: 1 } });
    console.log(`=====DEBUT-IMAGE ${image} polices=${polices}=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    canal.close();
  } finally { try { process.kill(-nav.pid, 'SIGKILL'); } catch {} await pause(300); }
}
(async () => {
  const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '4321' }, stdio: 'inherit' });
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch('http://127.0.0.1:4321/api/v1/health')).ok) break; } catch {} await pause(200); }
    await visiter('http://127.0.0.1:4321/', { heure: 0, langues: 'fr-FR,fr', image: 'nuit-ordi' });
    await visiter('http://127.0.0.1:4321/', { heure: 12, langues: 'fr-FR,fr', image: 'jour-ordi' });
    await visiter('http://127.0.0.1:4321/', { heure: 0, tel: true, langues: 'fr-FR,fr', image: 'nuit-tel' });
    await visiter('http://127.0.0.1:4321/attente.html', { heure: 12, langues: 'fr-FR,fr', image: 'attente-jour' });
  } finally { serveur.kill(); }
})();
