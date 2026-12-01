/**
 * Shaders de la couche de pollution lumineuse, en TSL (migration WebGPU) : une coque à peine au-dessus du sol de la
 * Terre, sous les nuages, qui montre la mosaïque mondiale des lumières (atlas 2025 en couleurs naturelles, déjà
 * chargée par les tuiles de la Terre) seulement sur la face de nuit, en lumière ajoutée ; et l'ombre de la face de
 * nuit posée sur le globe CesiumJS. Mêmes formules que pollution-lumineuse.math.js (testées là-bas) et que les
 * anciens shaders GLSL. La profondeur logarithmique est gérée par le moteur.
 */

// Importe les nœuds TSL utilisés.
import { Discard, Fn, If, asin, atan, clamp, dot, exp, float, log, max, normalize, positionLocal, pow, select, smoothstep, tan, vec2, vec3 } from 'three/tsl';
// Importe le pont des uniforms partagés (objets { value }) vers TSL.
import { sharedTexture, sharedUniform } from '../../Engine/shared/lib/three/tslUniforms.js';

/** Latitude maximale du Web Mercator (rad), comme dans la mosaïque. */
// Déclare et exporte la limite.
export const MERCATOR_LAT_MAX = 1.48442;

/**
 * Nœuds des uniforms de la couche, à partir de ses objets `{ value }` (partagés avec les tuiles de la Terre).
 * @param {object} u uniforms de la couche (LightPollutionLayer.uniforms)
 */
// Déclare et exporte pollutionNodes (début).
export function pollutionNodes(u) {
  // Chaque uniform relu avant chaque rendu.
  return {
    // Interrupteurs et réglages (nombres).
    lgOn: sharedUniform(u.lgOn), lightsOn: sharedUniform(u.lightsOn), lightView: sharedUniform(u.lightView),
    ltLinear: sharedUniform(u.ltLinear), shade: sharedUniform(u.shade), intensity: sharedUniform(u.intensity),
    // Direction du Soleil (repère des tuiles).
    sunDir: sharedUniform(u.sunDir),
  // Fin des nœuds.
  };
// Fin de pollutionNodes.
}

/**
 * Couleur des lumières de la nuit (lumière ajoutée) ; pixel jeté si les lumières sont coupées ou de jour.
 * @param {object} n nœuds (pollutionNodes)
 * @param {{ value: import('three').Texture }} lgMap uniform partagé de la mosaïque des lumières
 */
// Déclare et exporte pollutionColor (début).
export const pollutionColor = (n, lgMap) => Fn(() => {
  // Lumières coupées (interrupteur ou mosaïque absente) : rien.
  If(n.lightsOn.lessThan(0.5).or(n.lgOn.lessThan(0.5)), () => { Discard(); });
  // Direction du point sur la coque (sphère de rayon ≈ 1, centrée sur la Terre).
  const d = normalize(positionLocal).toVar();
  // Longitude (−z = est) et latitude bornée au Web Mercator.
  const lon = atan(d.z.negate(), d.x), lat = clamp(asin(clamp(d.y, -1, 1)), -MERCATOR_LAT_MAX, MERCATOR_LAT_MAX);
  // Coordonnées dans la mosaïque Web Mercator.
  const uv = vec2(lon.div(6.2831853).add(0.5), log(tan(lat.mul(0.5).add(0.78539816))).div(6.2831853).add(0.5));
  // Cosinus de l'angle au Soleil.
  const c = dot(d, normalize(n.sunDir));
  // Part de nuit (vue de nuit : partout) : 1 − smoothstep(−0,12 ; 0,05 ; c). Bornes dans l'ordre croissant :
  // smoothstep(0.05, −0.12, c) (bornes inversées) n'est pas défini en WGSL ni en Metal, et donnait 0 sur iPhone
  // (aucune lumière de nuit affichée).
  const night = select(n.lightView.greaterThan(0.5), float(1), float(1).sub(smoothstep(-0.12, 0.05, c)));
  // Intensité : nuit × ombre × fondu du zoom.
  const k = night.mul(select(n.lightView.greaterThan(0.5), float(1), n.shade)).mul(n.intensity).toVar();
  // Trop faible : rien.
  If(k.lessThan(0.002), () => { Discard(); });
  // Couleur de la mosaïque, ramenée en sRGB si elle est lue en lumière linéaire.
  const raw = sharedTexture(lgMap, uv).rgb;
  // Couleur lue.
  const col = select(n.ltLinear.greaterThan(0.5), pow(raw, vec3(1 / 2.2)), raw);
  // Lumière ajoutée.
  return col.mul(k);
// Fin de pollutionColor.
})();

/**
 * Ombre de la face de nuit : couleur (lueur orangée du terminateur) et opacité ; pixel jeté là où il fait jour.
 * @param {object} n nœuds (pollutionNodes)
 * @returns {{ color, alpha }} nœuds de la couleur et de l'opacité
 */
// Déclare et exporte shadowColor (début).
export function shadowColor(n) {
  // Intensité : ombre × fondu du zoom (vue de nuit : pleine).
  const k = select(n.lightView.greaterThan(0.5), float(1), n.shade).mul(n.intensity);
  // Cosinus de l'angle au Soleil.
  const c = dot(normalize(positionLocal), normalize(n.sunDir));
  // Lumière du jour (même courbe que dayLight) ; vue de nuit : aucune.
  const t = clamp(c.add(0.28).div(0.58), 0, 1);
  // Lissage et assombrissement près du terminateur.
  const l = select(n.lightView.greaterThan(0.5), float(0), t.mul(t).mul(t.mul(-2).add(3)).mul(clamp(c, 0, 1).mul(0.25).add(0.75)));
  // Opacité de l'ombre.
  const alpha = Fn(() => {
    // Trop faible : rien.
    If(k.lessThan(0.002), () => { Discard(); });
    // Opacité.
    const a = float(1).sub(l).mul(0.96).mul(k).toVar();
    // Trop faible : rien.
    If(a.lessThan(0.002), () => { Discard(); });
    // L'opacité.
    return a;
  // Fin de l'opacité.
  })();
  // Lueur orangée au terminateur (absente en vue de nuit).
  const g = exp(pow(c.add(0.04).div(0.06), 2).negate()).mul(0.05).mul(k).mul(float(1).sub(n.lightView));
  // Couleur et opacité.
  return { color: vec3(1, 0.48, 0.22).mul(max(g, 0)), alpha };
// Fin de shadowColor.
}
