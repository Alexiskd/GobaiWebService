// Nœuds TSL des nuages et de la coquille de diffusion des atmosphères (migration WebGPU). Mêmes calculs que les anciens
// shaders GLSL. La profondeur logarithmique est gérée par le moteur.
//  - nuages de Vénus : couleur calculée (atmosphereClouds.jsx), éclairée côté jour ;
//  - nuages de la Terre : couverture calculée, déplacée par le champ de vent, éclairée par le modèle de la Terre ;
//  - coquille : lumière diffusée par l'air (atmosphereScatter.jsx) et part transmise.

// Importe les nœuds TSL utilisés.
import { Discard, Fn, If, asin, atan, clamp, cross, dot, faceDirection, float, length, max, mix, modelNormalMatrix, modelViewMatrix, normalLocal, normalize, positionLocal, positionView, pow, select, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl';
// Importe les motifs des nuages de la Terre et de Vénus.
import { earthCloudsOf, venusCloudsOf } from './atmosphereClouds.jsx';
// Importe la diffusion.
import { atmoScatter } from './atmosphereScatter.jsx';
// Importe la vitesse de vent maximale codée dans la texture du vent.
import { WIND_MAX_MS } from '../weatherFlow.jsx';
// Importe le modèle d'éclairage de la Terre en TSL (le même que le sol).
import { skyLightT, sunTransmitT, twilightT } from '../surfaceLight.tsl.js';

/** Normale dans le repère caméra, retournée sur la face arrière (sphère vue de l'intérieur). */
// Déclare et exporte viewNormal.
export const viewNormal = () => normalize(modelNormalMatrix.mul(normalLocal)).mul(faceDirection);

/**
 * Nuages de Vénus : couleur et opacité (fondu du zoom) du pixel, en un seul nœud vec4.
 * @param {object} n nœuds : sunV, shade, fade
 * @param {{ octaves: number, norm: number }} q réglage du bruit
 */
// Déclare et exporte venusCloudNodes (début).
export function venusCloudNodes(n, q) {
  // Couleur et opacité du pixel (début).
  return Fn(() => {
    // Normale, retournée de l'intérieur.
    const N = viewNormal();
    // Couleur des nuages au point.
    const c = venusCloudsOf(q.octaves, q.norm)(normalize(positionLocal)).toVar();
    // Cosinus de l'angle au Soleil et part de jour.
    const d = dot(N, n.sunV).toVar(), day = smoothstep(-0.2, 0.3, d);
    // Côté jour et côté nuit.
    const lit = c.mul(max(d, 0).mul(0.7).add(0.42)), night = c.mul(vec3(0.04, 0.036, 0.03));
    // Sans ombre : la couleur pleine ; opacité = fondu du zoom.
    return vec4(mix(c, mix(night, lit, day), n.shade), n.fade);
  // Fin du pixel.
  })();
// Fin de venusCloudNodes.
}

/**
 * Nuages de la Terre : couverture déplacée par le vent (deux états mélangés), éclairée par le modèle de la Terre ;
 * couleur et opacité du pixel en un seul nœud vec4.
 * La couverture lue dans une carte (coverMap) n'est plus reprise : elle n'était jamais posée (coverOn restait à 0).
 * @param {object} n nœuds : sunV, shade, fade, opacity, lightView, flow (vec3 : s0, s1, poids), flowOn
 * @param {import('three').Texture} windMap texture du champ de vent
 * @param {{ octaves: number, norm: number }} q réglage du bruit
 */
// Déclare et exporte earthCloudNodes (début).
export function earthCloudNodes(n, windMap, q) {
  // Couverture au point.
  const clouds = earthCloudsOf(q.octaves, q.norm);
  // Point déplacé par le vent sur `s` secondes (début).
  const advect = Fn(([p, s]) => {
    // Vent au point (m/s), lu dans la texture (longitude, latitude).
    const w = texture(windMap, vec2(atan(p.z.negate(), p.x).div(6.2831853).add(0.5), asin(clamp(p.y, -1, 1)).div(3.14159265).add(0.5))).rg.mul(2).sub(1).mul(WIND_MAX_MS);
    // Direction de l'est et sa longueur.
    const e0 = vec3(p.z, 0, p.x.negate()), l = length(e0);
    // Est unitaire (protégé aux pôles) et nord.
    const e = e0.div(max(l, 1e-5)), nn = cross(p, e);
    // Point déplacé (aux pôles : inchangé).
    return select(l.lessThan(1e-5), p, normalize(p.sub(e.mul(w.x).add(nn.mul(w.y)).mul(s.div(6371000)))));
  // Fin du déplacement.
  });
  // Couleur et opacité du pixel (début).
  return Fn(() => {
    // Point sur la sphère.
    const p = normalize(positionLocal).toVar();
    // Couverture : mélange des deux états du vent, ou sans vent.
    const cv = select(n.flowOn.greaterThan(0.5), mix(clouds(advect(p, n.flow.x)), clouds(advect(p, n.flow.y)), n.flow.z), clouds(p)).mul(n.opacity).mul(n.fade).toVar();
    // Ciel dégagé : rien.
    If(cv.lessThan(0.004), () => { Discard(); });
    // Cosinus de l'angle au Soleil (un peu relevé : les nuages sont hauts).
    const dc = dot(viewNormal(), n.sunV).add(0.05).toVar();
    // Éclairement : Soleil transmis, ciel, crépuscule et plancher.
    const E = sunTransmitT(dc).mul(max(dc, 0).mul(0.85).add(smoothstep(-0.05, 0.35, dc).mul(0.15))).mul(smoothstep(-0.06, 0.16, dc))
      .add(skyLightT(dc)).add(twilightT(dc)).add(vec3(0.00045));
    // Vue de nuit : plancher seul.
    const E2 = mix(E, vec3(0.00045), n.lightView);
    // Blanc sans ombre, sinon l'éclairement ramené en sRGB ; opacité = couverture.
    return vec4(mix(vec3(1), pow(E2, vec3(0.4545)), n.shade), cv);
  // Fin du pixel.
  })();
// Fin de earthCloudNodes.
}

/**
 * Coquille de diffusion : couleur diffusée et opacité (selon le mode : scène three.js ou couche au-dessus du globe),
 * en un seul nœud vec4 : la diffusion (boucles) n'est calculée qu'une fois par pixel.
 * @param {object} n nœuds : sunV, planetR, aerial, lightView, overlay, fade et ceux de la diffusion
 * @param {{ scatterSteps: number, lightSteps: number }} q réglage de la diffusion
 */
// Déclare et exporte shellNodes (début).
export function shellNodes(n, q) {
  // Couleur et opacité du pixel (début).
  return Fn(() => {
    // Centre de l'astre dans le repère caméra.
    const center = modelViewMatrix.mul(vec4(0, 0, 0, 1)).xyz;
    // Diffusion : caméra (en rayons de l'astre, centre à l'origine), direction du rayon et du Soleil.
    const scatter = atmoScatter(n, q.scatterSteps, q.lightSteps)(center.negate().div(n.planetR), normalize(positionView), normalize(n.sunV)).toVar();
    // Couleur diffusée (nulle en vue de nuit), atténuée par le fondu du zoom.
    const color = scatter.rgb.mul(float(1).sub(n.lightView)).mul(n.fade);
    // Part transmise ramenée à 1 quand l'atmosphère s'efface.
    const tv = mix(float(1), scatter.a, n.fade).toVar();
    // Opacité : couche au-dessus du globe → 1 − transmise (ou 0) ; scène → transmise (ou 1).
    const alpha = select(n.overlay.greaterThan(0.5), select(n.aerial.greaterThan(0.5), float(1).sub(tv), float(0)), select(n.aerial.greaterThan(0.5), tv, float(1)));
    // Le pixel.
    return vec4(color, alpha);
  // Fin du pixel.
  })();
// Fin de shellNodes.
}
