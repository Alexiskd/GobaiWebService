import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { traitsServis } = require('./backend/dist/cartes/traits.js');
const { preparer, cadrageDeTuile, tracerPays } = await import('./frontend/Car/engines/astre-solide/calques/traits.ts');
const brut = JSON.parse(traitsServis().brute.toString());
const reseau = preparer(brut);
const cote = 264;
function couverture(anneaux, px, py) {
  let w = 0;
  for (const a of anneaux) for (let i = 0; i < a.length; i++) {
    const [x0, y0] = a[i]; const [x1, y1] = a[(i + 1) % a.length];
    const gauche = (x1 - x0) * (py - y0) - (px - x0) * (y1 - y0);
    if (y0 <= py && y1 > py && gauche > 0) w++;
    else if (y1 <= py && y0 > py && gauche < 0) w--;
  }
  return w !== 0;
}
for (const niveau of [4, 5, 6]) {
  const n = 2 ** niveau;
  const yf = Math.floor((1 - Math.asinh(Math.tan(-17 * Math.PI / 180)) / Math.PI) / 2 * n);
  for (const y of [yf - 2, yf - 1, yf, yf + 1, yf + 2]) {
    const ligne = [];
    for (const x of [n - 3, n - 2, n - 1, 0, 1, 2]) {
      const anneaux = []; let courant = null; const rangs = [];
      tracerPays({ moveTo(a, b) { courant = [[a, b]]; anneaux.push(courant); }, lineTo(a, b) { courant.push([a, b]); }, closePath() {} }, reseau, cadrageDeTuile(x, y, niveau, 256, 4));
      let c = 0; const N = 24;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (couverture(anneaux, (i + 0.5) * cote / N, (j + 0.5) * cote / N)) c++;
      ligne.push(`${x}:${Math.round(100 * c / N / N)}%/${anneaux.length}`);
      if (c / N / N > 0.5) {
        const grands = anneaux.map((a, k) => { const xs = a.map((p) => p[0]); const ys = a.map((p) => p[1]); return [k, a.length, Math.round(Math.min(...xs)), Math.round(Math.max(...xs)), Math.round(Math.min(...ys)), Math.round(Math.max(...ys))]; }).filter((g) => g[3] - g[2] > 300 || g[5] - g[4] > 300);
        console.log('  grands anneaux', niveau, x, y, JSON.stringify(grands.slice(0, 6)));
      }
    }
    console.log('niveau', niveau, 'rangée', y, ligne.join('  '));
  }
}
const sauts = [];
reseau.pays.forEach((polygone, rang) => polygone.forEach((anneau, k) => { for (let i = 2; i < anneau.length; i += 2) if (Math.abs(anneau[i] - anneau[i - 2]) > 180) { sauts.push([rang, k, anneau.length / 2, +anneau[i - 2].toFixed(2), +anneau[i - 1].toFixed(2), +anneau[i].toFixed(2), +anneau[i + 1].toFixed(2)]); break; } }));
console.log('anneaux avec un saut de longitude', sauts.length, JSON.stringify(sauts.slice(0, 20)));
