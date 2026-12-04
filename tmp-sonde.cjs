// Sonde temporaire : WebGL 2 et WebGPU dans Chrome sans écran, selon les options de lancement.
const { spawn } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const variantes = {
  actuelle: ['--disable-gpu'],
  swiftshader: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  swiftshaderWebgpu: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader'],
  sansOption: [],
};
const sonde = `(async () => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); let a = null; try { a = navigator.gpu ? await navigator.gpu.requestAdapter() : null; } catch (e) { a = 'erreur ' + e; } return JSON.stringify({ webgl2: !!gl, rendu: gl ? gl.getParameter(gl.RENDERER) : null, gpu: !!navigator.gpu, adaptateur: a && typeof a === 'object' ? { fonctions: [...a.features], info: a.info ? { vendor: a.info.vendor, architecture: a.info.architecture } : null } : a, coeurs: navigator.hardwareConcurrency, memoire: navigator.deviceMemory }); })()`;
(async () => {
  for (const [nom, extra] of Object.entries(variantes)) {
    const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'p-'));
    const n = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', ...extra, '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    try {
      const port = await new Promise((ok, ko) => { let j = ''; n.stderr.on('data', (m) => { j += m; const t = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(j); if (t) ok(t[1]); }); setTimeout(() => ko(new Error('délai')), 15000); });
      const o = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
      const ws = new WebSocket(o.webSocketDebuggerUrl);
      await new Promise((ok) => ws.addEventListener('open', ok));
      const r = await new Promise((ok) => { ws.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id === 1) ok(m); }); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: sonde, awaitPromise: true, returnByValue: true } })); });
      console.log(`=====SONDE ${nom}===== ${r.result?.result?.value ?? JSON.stringify(r)}`);
      ws.close();
    } catch (e) { console.log(`=====SONDE ${nom}===== échec ${e}`); }
    n.kill('SIGKILL');
  }
})();
