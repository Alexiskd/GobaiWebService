// Vérification temporaire : listing des astres servi par le serveur compilé, avec les vraies sources.
const { spawn } = require('node:child_process');
const zlib = require('node:zlib');
const serveur = spawn(process.execPath, ['backend/dist/main.js'], { env: { ...process.env, PORT: '3999' }, stdio: ['ignore', 'inherit', 'inherit'] });
(async () => {
  for (let k = 0; k < 150; k += 1) { try { if ((await fetch('http://127.0.0.1:3999/api/v1/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  const t0 = Date.now();
  const texte = await (await fetch('http://127.0.0.1:3999/api/v1/astres')).text();
  const l = JSON.parse(texte);
  console.log(`=====LISTING ms=${Date.now() - t0} octets=${texte.length} gzip=${zlib.gzipSync(texte).length} astres=${l.astres.length}=====`);
  for (const a of l.astres) {
    const t = a.trajet;
    const p = t ? t.points.slice(0, 3).map((v) => v * t.echelle) : [0, 0, 0];
    console.log([a.id, a.famille, a.parent, a.rayons.join('/'), a.sens, a.gm, a.perivolume, t ? (t.periode / 864e5).toFixed(4) : '-', Math.round(Math.hypot(...p))].join(' | '));
  }
  const t1 = Date.now();
  await fetch('http://127.0.0.1:3999/api/v1/astres');
  console.log(`=====SECONDE ms=${Date.now() - t1}=====`);
  serveur.kill();
})();
