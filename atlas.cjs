// Contours de pays dans World Atlas : points par pays, avant et après simplification.
const fs = require('fs');
const topo = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
const anneau = (indices) => indices.flatMap((i, k) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return k ? a.slice(1) : a; });
const pays = topo.objects.countries.geometries;
function dp(points, tol) { if (points.length < 3) return points; let max = 0, idx = 0; const [a, b] = [points[0], points[points.length - 1]]; for (let i = 1; i < points.length - 1; i++) { const p = points[i]; const dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / (Math.hypot(dx, dy) || 1); if (d > max) { max = d; idx = i; } } if (max <= tol) return [a, b]; return [...dp(points.slice(0, idx + 1), tol).slice(0, -1), ...dp(points.slice(idx), tol)]; }
console.log(process.argv[2], 'pays', pays.length, 'arcs', arcs.length, 'taille', fs.statSync(process.argv[2]).size);
for (const id of ['250', '756', '528', '442', '724', '040', '840', '392', '056', '276']) {
  const g = pays.find((p) => p.id === id); if (!g) { console.log(id, 'absent'); continue; }
  const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  const anneaux = polys.map((p) => p.map(anneau));
  const n = anneaux.flat().reduce((s, a) => s + a.length, 0);
  const bornes = anneaux.map((p) => { const xs = p[0].map((q) => q[0]), ys = p[0].map((q) => q[1]); return [Math.min(...xs).toFixed(2), Math.min(...ys).toFixed(2), Math.max(...xs).toFixed(2), Math.max(...ys).toFixed(2)]; });
  const s1 = anneaux.flat().reduce((s, a) => s + dp(a, 0.005).length, 0), s2 = anneaux.flat().reduce((s, a) => s + dp(a, 0.01).length, 0), s3 = anneaux.flat().reduce((s, a) => s + dp(a, 0.02).length, 0);
  console.log(id, g.properties?.name, 'polygones', polys.length, 'points', n, 'après 0,005°', s1, '0,01°', s2, '0,02°', s3, 'bornes', JSON.stringify(bornes.slice(0, 8)));
}
