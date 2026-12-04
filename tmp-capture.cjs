// Essai jetable : démarre le site compilé, l'ouvre dans Chrome, joue des clics et écrit des captures dans le journal.
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fuseau = (h) => { const a = ((h - new Date().getUTCHours() + 36) % 24) - 12; return a === 0 ? 'Etc/GMT' : `Etc/GMT${a > 0 ? '-' : '+'}${Math.abs(a)}`; };
async function visiter(site, { heure, tel, chemin = '/', clics = [], image }) {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-chrome-'));
  const nav = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  try {
    const port = await new Promise((ok, ko) => { let j = ''; nav.stderr.on('data', (m) => { j += m; const t = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(j); if (t) ok(t[1]); }); nav.once('exit', () => ko(new Error('Chrome arrêté'))); });
    const onglet = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const canal = new WebSocket(onglet.webSocketDebuggerUrl); await new Promise((ok) => canal.addEventListener('open', ok));
    const attentes = new Map(); let n = 0; const messages = [];
    canal.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id) attentes.get(m.id)?.(m);
      if (m.method === 'Runtime.consoleAPICalled') messages.push('console.' + m.params.type + ' ' + JSON.stringify(m.params.args?.[0]?.value ?? m.params.args?.[0]?.description));
      if (m.method === 'Runtime.exceptionThrown') messages.push('erreur ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); });
    const envoyer = (methode, params = {}) => new Promise((ok) => { n += 1; attentes.set(n, ok); canal.send(JSON.stringify({ id: n, method: methode, params })); });
    await envoyer('Runtime.enable'); await envoyer('Page.enable'); await envoyer('Emulation.setTimezoneOverride', { timezoneId: fuseau(heure) });
    const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? ''; await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: 'fr-FR,fr' });
    await envoyer('Emulation.setDeviceMetricsOverride', tel ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await envoyer('Page.navigate', { url: site + chemin }); await pause(3000);
    for (const selecteur of clics) {
      const c = (await envoyer('Runtime.evaluate', { expression: `(() => { const r = document.querySelector(${JSON.stringify(selecteur)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`, returnByValue: true })).result?.result?.value;
      if (!c) { console.log('INTROUVABLE', selecteur); continue; }
      await envoyer('Input.dispatchMouseEvent', { type: 'mouseMoved', ...c }); await envoyer('Input.dispatchMouseEvent', { type: 'mousePressed', ...c, button: 'left', clickCount: 1 }); await envoyer('Input.dispatchMouseEvent', { type: 'mouseReleased', ...c, button: 'left', clickCount: 1 }); await pause(700);
    }
    const etat = (await envoyer('Runtime.evaluate', { expression: "JSON.stringify({ chemin: location.pathname, theme: document.documentElement.dataset.theme, barre: (() => { const b = document.querySelector('[role=toolbar]'); if (!b) return null; const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(innerHeight - r.bottom), Math.round(r.width), Math.round(r.height)]; })(), boutons: [...document.querySelectorAll('[role=toolbar] button')].map((b) => [b.textContent || b.getAttribute('aria-label'), Math.round(b.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().height), b.getAttribute('aria-pressed')]), fenetre: (() => { const f = document.querySelector('aside'); if (!f) return null; const r = f.getBoundingClientRect(); return [getComputedStyle(f).display, getComputedStyle(f).opacity, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), f.textContent]; })(), menu: (() => { const m = document.querySelector('[role=menu]'); if (!m) return null; const r = m.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), [...m.querySelectorAll('[role]')].map((l) => l.getAttribute('role') + ':' + l.textContent)]; })() })", returnByValue: true })).result?.result?.value;
    const photo = await envoyer('Page.captureScreenshot', { format: 'webp', quality: 82 });
    console.log(`=====DEBUT-IMAGE ${image} etat=${etat} console=${JSON.stringify(messages)}=====`); console.log(photo.result.data.replace(/(.{120})/g, '$1\n')); console.log('=====FIN-IMAGE=====');
    canal.close();
  } finally { try { process.kill(-nav.pid, 'SIGKILL'); } catch {} await pause(300); }
}
(async () => {
  const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '4321' }, stdio: 'inherit' });
  const site = 'http://127.0.0.1:4321';
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch(site + '/api/v1/health')).ok) break; } catch {} await pause(200); }
    const B = (n) => `[role="toolbar"] button:nth-of-type(${n})`;
    await visiter(site, { heure: 0, image: 'nuit-accueil' });
    await visiter(site, { heure: 0, clics: [B(1)], image: 'nuit-astres' });
    await visiter(site, { heure: 0, clics: [B(4)], image: 'nuit-menu' });
    await visiter(site, { heure: 12, clics: [B(3), B(4)], image: 'jour-infos-menu' });
    await visiter(site, { heure: 0, tel: true, chemin: '/galerie', image: 'tel-galerie' });
  } finally { serveur.kill(); }
})();
