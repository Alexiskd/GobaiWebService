// Essai jetable : démarre le site compilé (vraies sources), l'ouvre dans Chrome et écrit des captures de la scène dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
async function visiter(site, { heure, tel, chemin = '/', molette = 0, image, attente = 4000 }) {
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
      if (m.method === 'Log.entryAdded') messages.push('journal ' + m.params.entry.level + ' ' + m.params.entry.text); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    await envoyer('Runtime.enable'); await envoyer('Page.enable'); await envoyer('Log.enable'); await envoyer('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.gpu;' }); await envoyer('Emulation.setTimezoneOverride', { timezoneId: fuseau(heure) });
    const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? ''; await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: 'fr-FR,fr' });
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
    const etat = (await envoyer('Runtime.evaluate', { expression: "JSON.stringify({ theme: document.documentElement.dataset.theme, toile: (() => { const c = document.querySelector('canvas'); return c ? [c.width, c.height] : null; })(), info: [document.querySelector('aside .t-h4')?.textContent, document.querySelector('aside .t-body2')?.textContent], reperes: [...document.querySelectorAll('[data-astre]')].filter((r) => !r.hidden).map((r) => r.dataset.astre) })", returnByValue: true })).result?.result?.value;
    const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 82 });
    console.log(`=====DEBUT-IMAGE ${image} toile=${premiere}ms etat=${etat} console=${JSON.stringify(messages)}=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    canal.close();
  } finally { try { process.kill(-nav.pid, 'SIGKILL'); } catch {} await pause(300); }
}

const http = require('node:http');
const page = `<!doctype html><html><body style="margin:0;background:#05070D"><script type="importmap">{ "imports": { "three": "/three/build/three.webgpu.js", "three/webgpu": "/three/build/three.webgpu.js" } }</script>
<script type="module">
import * as T from 'three/webgpu';
const q = new URLSearchParams(location.search);
let device;
if (q.get('dev') === '1') { const a = await navigator.gpu.requestAdapter(); window.__a = a; device = await a.requestDevice({ requiredFeatures: [...a.features] }); }
if (q.get('sonde') === '1') { await navigator.gpu.requestAdapter(); }
const r = new T.WebGPURenderer({ antialias: q.get('aa') === '1', logarithmicDepthBuffer: q.get('log') === '1', trackTimestamp: q.get('ts') === '1', device, alpha: true });
await r.init();
r.setSize(800, 600); document.body.appendChild(r.domElement);
const s = new T.Scene(); const c = new T.PerspectiveCamera(45, 4 / 3, 1, 1e11); c.position.set(0, 0, 30000);
s.add(new T.Mesh(new T.SphereGeometry(6378, 64, 32), new T.MeshLambertMaterial({ color: 0x9daac4 })));
const l = new T.PointLight(0xffffff, Math.PI, 0, 0); l.position.set(1e8, 0, 1e8); s.add(l);
s.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(-1e4, 0, 0), new T.Vector3(1e4, 0, 0)]), new T.LineBasicMaterial({ color: 0x8baeff })));
let n = 0; r.setAnimationLoop(() => { r.render(s, c); n += 1; if (n % 60 === 0 && q.get('ts') === '1') r.resolveTimestampsAsync().then((d) => { window.__gpu = d; }); });
</script></body></html>`;
function serveurDiagnostic() {
  return new Promise((ok) => { const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x');
    if (u.pathname === '/essai.html') { r.setHeader('content-type', 'text/html'); return r.end(page); }
    if (u.pathname.startsWith('/three/build/')) { const f = path.join('node_modules/three/build', path.basename(u.pathname)); if (fs.existsSync(f)) { r.setHeader('content-type', 'text/javascript'); return r.end(fs.readFileSync(f)); } }
    r.writeHead(404).end(); }).listen(4500, '127.0.0.1', () => ok(srv)); });
}
(async () => {
  const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '4321' }, stdio: 'inherit' });
  const site = 'http://127.0.0.1:4321';
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch(site + '/api/v1/health')).ok) break; } catch {} await pause(200); }
    await visiter(site, { heure: 0, chemin: '/informations', image: 'nuit-infos' });
    await visiter(site, { heure: 0, chemin: '/informations', molette: 14, image: 'nuit-infos-lune' });
    await visiter(site, { heure: 0, chemin: '/informations', molette: 40, image: 'nuit-infos-loin' });
    await visiter(site, { heure: 0, molette: 60, image: 'nuit-tres-loin' });
    await visiter(site, { heure: 12, molette: 40, image: 'jour-loin' });
    await visiter(site, { heure: 0, tel: true, chemin: '/informations', image: 'tel-infos' });
  } finally { serveur.kill(); }
})();
