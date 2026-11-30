/**
 * Modèle d'éclairage général des astres en TSL (migration WebGPU) : mêmes formules que GENERIC_LIGHT_GLSL de
 * surfaceLight.jsx, écrites en nœuds TSL pour les matériaux de WebGPURenderer (qui fonctionnent aussi en WebGL 2).
 * Les versions GLSL restent tant que le shader des tuiles n'est pas converti, puis disparaissent.
 * Lot 2 : modèle de la Terre (masse d'air, transmission, lumière du ciel, crépuscule), pour les nuages de la Terre.
 */

// Importe les nœuds TSL utilisés.
import { Fn, If as IfT, acos, clamp as clampT, degrees, dot as dotT, exp as expT, float as floatT, max as maxT, min, min as minT, mix, normalize as normalizeT, pow as powT, smoothstep, vec3 as vec3T, vec3 as v3 } from 'three/tsl';
// Importe les constantes physiques de la Terre (épaisseur optique, lumière du ciel, rugosité de la mer), calculées en JavaScript.
import { EARTH_TAU, SKY_LIGHT, glintRoughness } from './surfaceLight.jsx';

/**
 * Part de jour d'un point selon d = cos(angle au Soleil) : terminateur doux avec atmosphère, net sans atmosphère.
 * GLSL : mix(smoothstep(-.12,.22,d),smoothstep(-.02,.04,d),airless).
 */
// Déclare et exporte dayWeight (nœuds : d, airless).
export const dayWeight = /*@__PURE__*/ Fn(([d, airless]) => mix(smoothstep(-0.12, 0.22, d), smoothstep(-0.02, 0.04, d), airless));

/**
 * Couleur éclairée : diffusion simple avec atmosphère, Lommel-Seeliger sans atmosphère (régolithe).
 * GLSL : mix(col*(.38+.72*m0),col*min(1.4,.04+2.*m0/(m0+mu+.001)),airless).
 */
// Déclare et exporte litColor (nœuds : col, m0, mu, airless).
export const litColor = /*@__PURE__*/ Fn(([col, m0, mu, airless]) => mix(
  // Avec atmosphère.
  col.mul(m0.mul(0.72).add(0.38)),
  // Sans atmosphère.
  col.mul(min(1.4, m0.mul(2).div(m0.add(mu).add(0.001)).add(0.04))),
  // Selon l'astre.
  airless,
// Fin de litColor.
));

// ---------------------------------------------------------------------------------------------------------------
// Modèle de la Terre (lot 2 de la migration WebGPU) : mêmes formules que EARTH_LIGHT_GLSL de surfaceLight.jsx.
// ---------------------------------------------------------------------------------------------------------------


/** Masse d'air traversée selon d = cos(distance au zénith) (Kasten et Young 1989). GLSL : airMass. */
// Déclare et exporte airMassT (nœud : d).
export const airMassT = /*@__PURE__*/ Fn(([d]) => {
  // Cosinus borné à [0, 1].
  const c = clampT(d, 0, 1);
  // 1 / (c + 0,50572 · (96,07995 − z)^−1,6364), z en degrés.
  return floatT(1).div(c.add(powT(floatT(96.07995).sub(degrees(acos(c))), -1.6364).mul(0.50572)));
// Fin de airMassT.
}).setLayout({ name: 'airMass', type: 'float', inputs: [{ name: 'd', type: 'float' }] });

/** Part de la lumière du Soleil qui traverse l'air (rouge, vert, bleu). GLSL : sunTransmit. */
// Déclare et exporte sunTransmitT (nœud : d).
export const sunTransmitT = /*@__PURE__*/ Fn(([d]) => expT(vec3T(...EARTH_TAU).negate().mul(airMassT(d).sub(1))))
  // Fonction du shader (écrite une seule fois).
  .setLayout({ name: 'sunTransmit', type: 'vec3', inputs: [{ name: 'd', type: 'float' }] });

/** Lumière du ciel, bleutée, qui monte avec le Soleil. GLSL : skyLight. */
// Déclare et exporte skyLightT (nœud : d).
export const skyLightT = /*@__PURE__*/ Fn(([d]) => {
  // Part de 0 à 1.
  const t = clampT(d.add(0.1).div(0.5), 0, 1);
  // Lumière du ciel × t².
  return vec3T(...SKY_LIGHT).mul(t.mul(t));
// Fin de skyLightT.
}).setLayout({ name: 'skyLight', type: 'vec3', inputs: [{ name: 'd', type: 'float' }] });

/** Lueur du crépuscule autour du terminateur. GLSL : twilight. */
// Déclare et exporte twilightT (nœud : d).
export const twilightT = /*@__PURE__*/ Fn(([d]) => vec3T(0.004, 0.018, 0.05).mul(expT(d.mul(d).negate().div(0.012))))
  // Fonction du shader.
  .setLayout({ name: 'twilight', type: 'vec3', inputs: [{ name: 'd', type: 'float' }] });

// ---------------------------------------------------------------------------------------------------------------
// Lot 5 de la migration WebGPU : reste du modèle de la Terre (éclairement total, reflet sur la mer, colorimétrie) et
// modèle de Jupiter, pour le shader des tuiles. Mêmes formules que EARTH_LIGHT_GLSL et JUPITER_LIGHT_GLSL.
// ---------------------------------------------------------------------------------------------------------------


/** α² de la rugosité GGX de la mer (vent moyen). */
// Déclare la constante.
const GLINT_A2 = glintRoughness() ** 2;
/** Poids de la luminance (Rec. 601). */
// Déclare le nœud.
const LUMA = () => v3(0.299, 0.587, 0.114);

/** Éclairement total : Soleil transmis selon l'orientation du sol (dt), ciel et crépuscule. GLSL : earthIrradiance. */
// Déclare et exporte earthIrradianceT (nœuds : d, dt).
export const earthIrradianceT = /*@__PURE__*/ Fn(([d, dt]) => sunTransmitT(d).mul(maxT(dt, 0)).mul(smoothstep(-0.06, 0.16, d)).add(skyLightT(d)).add(twilightT(d)))
  // Fonction du shader.
  .setLayout({ name: 'earthIrradiance', type: 'vec3', inputs: [{ name: 'd', type: 'float' }, { name: 'dt', type: 'float' }] });

/** Reflet du Soleil sur la mer (GGX, Fresnel de Schlick, masquage de Smith). GLSL : oceanGlint. */
// Déclare et exporte oceanGlintT (nœuds : N, V, L, d, mu) (début).
export const oceanGlintT = /*@__PURE__*/ Fn(([N, V, L, d, mu]) => {
  // Résultat : rien par défaut.
  const out = v3(0).toVar();
  // Soleil et caméra au-dessus de l'horizon (début).
  IfT(d.greaterThan(0).and(mu.greaterThan(0)), () => {
    // Demi-vecteur.
    const H = normalizeT(L.add(V)).toVar();
    // Distribution GGX.
    const nh = maxT(dotT(N, H), 0), q = nh.mul(nh).mul(GLINT_A2 - 1).add(1), D = floatT(GLINT_A2).div(q.mul(q).mul(3.14159265));
    // Fresnel de Schlick.
    const F = powT(floatT(1).sub(maxT(dotT(V, H), 0)), 5).mul(0.98).add(0.02);
    // Masquage de Smith.
    const k = 0.5 * Math.sqrt(GLINT_A2), G = mu.div(mu.mul(1 - k).add(k)).mul(d.div(d.mul(1 - k).add(k)));
    // Reflet.
    out.assign(sunTransmitT(d).mul(D.mul(F).mul(G).mul(3.14159265).div(maxT(mu, 0.05).mul(4))));
  // Fin du cas éclairé.
  });
  // Le reflet.
  return out;
// Fin de oceanGlintT.
}).setLayout({ name: 'oceanGlint', type: 'vec3', inputs: [{ name: 'N', type: 'vec3' }, { name: 'V', type: 'vec3' }, { name: 'L', type: 'vec3' }, { name: 'd', type: 'float' }, { name: 'mu', type: 'float' }] });

/** Colorimétrie de la Terre (terres désaturées, déserts chauds, glace blanche, mer bleu profond). GLSL : earthGrade. */
// Déclare et exporte earthGradeT (nœuds : c, wm) (début).
export const earthGradeT = /*@__PURE__*/ Fn(([c, wm]) => {
  // Luminance.
  const l = dotT(c, LUMA()).toVar();
  // Terres désaturées.
  const land = mix(v3(l), c, 0.62).toVar();
  // Déserts : teinte chaude.
  const warm = smoothstep(0.03, 0.18, c.r.sub(c.b)).mul(smoothstep(0.12, 0.35, l));
  // Appliquée.
  land.assign(mix(land, land.mul(v3(1.16, 1, 0.78)).add(v3(0.02, 0.008, 0)), warm.mul(0.6)));
  // Glace : claire et peu colorée.
  const ice = smoothstep(0.55, 0.8, l).mul(floatT(1).sub(smoothstep(0.08, 0.2, maxT(c.r, maxT(c.g, c.b)).sub(minT(c.r, minT(c.g, c.b))))));
  // Appliquée, puis terres un peu assombries.
  land.assign(mix(land, v3(l.mul(1.08).add(0.04)).mul(v3(0.97, 0.99, 1)), ice)); land.mulAssign(0.88);
  // Mer bleu profond, plus claire sur les hauts-fonds.
  const ocean = mix(v3(0.015, 0.065, 0.17), v3(0.04, 0.22, 0.38), smoothstep(0.12, 0.45, l)).toVar();
  // Un peu de la couleur d'origine.
  ocean.assign(mix(ocean, ocean.mul(c.mul(0.9).add(0.7)), 0.35));
  // Mélange selon le masque de l'eau.
  return mix(land, ocean, wm);
// Fin de earthGradeT.
}).setLayout({ name: 'earthGrade', type: 'vec3', inputs: [{ name: 'c', type: 'vec3' }, { name: 'wm', type: 'float' }] });

/** Colorimétrie de Jupiter (saturation +18 %, teinte plus chaude, contraste +12 %). GLSL : jupiterGrade. */
// Déclare et exporte jupiterGradeT (nœud : c) (début).
export const jupiterGradeT = /*@__PURE__*/ Fn(([c]) => {
  // Luminance.
  const l = dotT(c, LUMA());
  // Saturée et réchauffée.
  const s = mix(v3(l), c, 1.18).mul(v3(1.04, 1, 0.93));
  // Contraste autour du gris moyen.
  return clampT(s.sub(0.5).mul(1.12).add(0.48), 0, 1);
// Fin de jupiterGradeT.
}).setLayout({ name: 'jupiterGrade', type: 'vec3', inputs: [{ name: 'c', type: 'vec3' }] });

/** Lumière de Jupiter (terminateur doux, assombrissement du bord, brume au limbe). GLSL : jupiterLight. */
// Déclare et exporte jupiterLightT (nœuds : g, d, mu) (début).
export const jupiterLightT = /*@__PURE__*/ Fn(([g, d, mu]) => {
  // Couleur en lumière linéaire.
  const cl = powT(g, v3(2.2));
  // Éclairement et assombrissement du bord.
  const ill = powT(clampT(d.add(0.1).div(1.1), 0, 1), 0.8).toVar(), ld = floatT(1).sub(floatT(1).sub(mu).mul(0.62));
  // Lumière, brume au limbe et plancher.
  const o = cl.mul(ill).mul(ld).mul(1.15).add(v3(0.62, 0.68, 0.78).mul(powT(floatT(1).sub(mu), 2.5)).mul(0.1).mul(ill)).add(v3(0.002, 0.0015, 0.001));
  // Ramenée en sRGB.
  return powT(o, v3(0.4545));
// Fin de jupiterLightT.
}).setLayout({ name: 'jupiterLight', type: 'vec3', inputs: [{ name: 'g', type: 'vec3' }, { name: 'd', type: 'float' }, { name: 'mu', type: 'float' }] });
