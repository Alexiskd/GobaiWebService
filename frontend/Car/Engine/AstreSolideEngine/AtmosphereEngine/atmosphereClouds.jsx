// Motifs des nuages en TSL (migration WebGPU) : bruit de valeur et fBm, nuages de Vénus et couverture nuageuse de la
// Terre. Mêmes formules que les anciens GLSL. Chaque fonction est écrite une seule fois dans le shader (setLayout), en
// une version par nombre d'octaves (réglage de qualité de l'appareil).

// Importe les nœuds TSL utilisés.
import { Fn, Loop, abs, asin, clamp, cos, exp, floor, fract, mix, sin, smoothstep, vec3, float } from 'three/tsl';

/** Hachage d'un point 3D vers [0, 1[. GLSL : cHash. */
// Déclare et exporte cHash (nœud : p).
export const cHash = /*@__PURE__*/ Fn(([p]) => {
  // Coordonnées repliées.
  const q = fract(p.mul(0.3183099).add(0.1)).mul(17).toVar();
  // Mélange des trois coordonnées.
  return fract(q.x.mul(q.y).mul(q.z).mul(q.x.add(q.y).add(q.z)));
// Fin de cHash.
}).setLayout({ name: 'cHash', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });

/** Bruit de valeur lissé (interpolation trilinéaire de 8 hachages). GLSL : cNoise. */
// Déclare et exporte cNoise (nœud : x).
export const cNoise = /*@__PURE__*/ Fn(([x]) => {
  // Cellule et position dans la cellule.
  const i = floor(x).toVar(), f0 = fract(x);
  // Lissage de la position.
  const f = f0.mul(f0).mul(f0.mul(-2).add(3)).toVar();
  // Hachage d'un coin de la cellule.
  const h = (a, b, c) => cHash(i.add(vec3(a, b, c)));
  // Interpolation selon x, puis y, puis z.
  return mix(
    mix(mix(h(0, 0, 0), h(1, 0, 0), f.x), mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y),
    mix(mix(h(0, 0, 1), h(1, 0, 1), f.x), mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y),
    f.z,
  );
// Fin de cNoise.
}).setLayout({ name: 'cNoise', type: 'float', inputs: [{ name: 'x', type: 'vec3' }] });

// Fonctions déjà créées, par nombre d'octaves (une par shader et par réglage).
const CACHE = new Map();
/** Fonction mémorisée sous `key`, créée par `make` au premier besoin. */
// cached : la clé et la fabrique.
const cached = (key, make) => { if (!CACHE.has(key)) CACHE.set(key, make()); return CACHE.get(key); };

/**
 * fBm (somme d'octaves de bruit) normalisé à [0, 1]. GLSL : cFbm.
 * @param {number} octaves nombre d'octaves (QUALITY.octaves)
 * @param {number} norm somme des amplitudes (fbmNorm)
 */
// Déclare et exporte fbmOf (début).
export const fbmOf = (octaves, norm) => cached(`fbm${octaves}`, () => Fn(([p]) => {
  // Amplitude, somme et point courant.
  const a = float(0.5).toVar(), s = float(0).toVar(), q = vec3(p).toVar();
  // Chaque octave (début).
  Loop(octaves, () => {
    // Ajoute le bruit à son amplitude.
    s.addAssign(a.mul(cNoise(q)));
    // Fréquence doublée, décalée.
    q.assign(q.mul(2.03).add(vec3(1.7, 9.2, 3.1)));
    // Amplitude divisée par deux.
    a.mulAssign(0.5);
  // Fin de l'octave.
  });
  // Somme normalisée.
  return s.div(norm);
// Fin du fBm.
}).setLayout({ name: `cFbm${octaves}`, type: 'float', inputs: [{ name: 'p', type: 'vec3' }] }));

/**
 * Vénus : sommet des nuages d'acide sulfurique, couleurs proches de l'œil nu (blanc crème, beige doré, ocre près de
 * l'équateur, calottes plus claires). Renvoie la couleur des nuages au point `p` (sphère unité). GLSL : venusClouds.
 */
// Déclare et exporte venusCloudsOf : octaves et normalisation (début).
export const venusCloudsOf = (octaves, norm) => cached(`venus${octaves}`, () => {
  // Le fBm de ce réglage.
  const fbm = fbmOf(octaves, norm);
  // La fonction (début).
  return Fn(([p]) => {
    // Latitude et sa valeur absolue.
    const lat = asin(clamp(p.y, -1, 1)), al = abs(lat);
    // Inclinaison des traînées vers les pôles.
    const ang = al.mul(2.1).add(sin(lat.mul(3)).mul(0.3)), c = cos(ang), s = sin(ang);
    // Point tourné autour de l'axe des pôles.
    const q = vec3(c.mul(p.x).add(s.mul(p.z)), p.y, s.negate().mul(p.x).add(c.mul(p.z))).toVar();
    // Déformation.
    const warp = fbm(q.mul(2.1).add(3.1)).toVar();
    // Point étiré le long des parallèles et déformé.
    const w = q.mul(vec3(1.5, 6.5, 1.5)).add(vec3(warp.mul(1.7), warp.mul(0.7), warp.mul(-1.1))).toVar();
    // Traînées et détails fins.
    const streak = fbm(w), fine = fbm(w.mul(3.3).add(7)).toVar();
    // Densité des nuages.
    const t = clamp(streak.mul(0.62).add(fine.mul(0.28)).add(warp.mul(0.22)).sub(0.06), 0, 1);
    // Plages ocre près de l'équateur.
    const warm = smoothstep(0.42, 0.7, fbm(q.mul(1.5).add(11))).mul(float(1).sub(smoothstep(0.3, 0.95, al)));
    // Beige doré → blanc crème.
    const col = mix(vec3(0.8, 0.71, 0.58), vec3(0.99, 0.97, 0.92), smoothstep(0.28, 0.72, t)).toVar();
    // Ocre orangé.
    col.assign(mix(col, vec3(0.9, 0.68, 0.44).mul(t.mul(0.34).add(0.78)), warm.mul(0.75)));
    // Calottes polaires plus claires.
    col.assign(mix(col, vec3(0.98, 0.96, 0.91), smoothstep(0.85, 1.2, al).mul(0.45).mul(fine.mul(0.4).add(0.6))));
    // La couleur.
    return col;
  // Fin de la fonction.
  }).setLayout({ name: `venusClouds${octaves}`, type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }] });
// Fin de venusCloudsOf.
});

/**
 * Terre : couverture nuageuse (0 = ciel dégagé, 1 = couvert), plus de nuages à l'équateur et vers 50° de latitude,
 * moins sous les tropiques. GLSL : earthClouds.
 */
// Déclare et exporte earthCloudsOf : octaves et normalisation (début).
export const earthCloudsOf = (octaves, norm) => cached(`earth${octaves}`, () => {
  // Le fBm de ce réglage.
  const fbm = fbmOf(octaves, norm);
  // La fonction (début).
  return Fn(([p]) => {
    // Latitude et sa valeur absolue.
    const lat = asin(clamp(p.y, -1, 1)).toVar(), al = abs(lat).toVar();
    // Déformation.
    const warp = fbm(p.mul(2.6).add(1.7)).toVar();
    // Point déformé.
    const q = p.mul(4.6).add(vec3(warp.mul(2.2), warp.mul(-1.4), warp.mul(1.8)));
    // Bruit des nuages.
    const n = fbm(q);
    // Carré d'un écart (x² au lieu de pow(x, 2.), indéfini en GLSL pour x < 0).
    const sq = (x) => x.mul(x);
    // Biais de latitude : équateur, 50°, tropiques.
    const bias = exp(sq(lat.div(0.14)).negate()).mul(0.09)
      .add(exp(sq(al.sub(0.92).div(0.26)).negate()).mul(0.11))
      .sub(exp(sq(al.sub(0.45).div(0.2)).negate()).mul(0.1));
    // Couverture.
    const cover = smoothstep(0.5, 0.74, n.add(bias));
    // Avec le détail fin.
    return cover.mul(fbm(p.mul(21).add(5)).mul(0.45).add(0.55));
  // Fin de la fonction.
  }).setLayout({ name: `earthClouds${octaves}`, type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
// Fin de earthCloudsOf.
});
