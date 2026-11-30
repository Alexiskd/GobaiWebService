// Éclairage des surfaces planétaires, partagé par les shaders des tuiles (tiles/tileShaders.jsx), de la sphère de fond
// (sphereShade.jsx) et des nuages de la Terre (atmosphereShaders.jsx), écrits en TSL dans surfaceLight.tsl.js. Modèles :
//
//  - Modèle général (géantes gazeuses, Titan, Vénus, astres sans air) : `dayWeight` et `litColor`, inchangés depuis
//    leur écriture dans les shaders des tuiles et de la sphère de fond ; ils sont seulement mis en commun ici.
//
//  - Modèle de la Terre (`earthIrradiance`), calculé en lumière linéaire puis ramené à l'écran (puissance 1/2,2) :
//      • lumière directe du Soleil : loi de Lambert sur la pente du terrain, atténuée par l'air traversé
//        (exp(−τ·(m − 1)), τ = épaisseur optique verticale de atmosphereData.jsx, m = masse d'air de Kasten et Young),
//        d'où le sol et les nuages qui rougissent et s'assombrissent près du terminateur ;
//      • lumière du ciel : bleutée, ≈ 10 % de la lumière directe en plein jour, elle s'éteint au crépuscule ;
//      • reflet du Soleil sur la mer (`oceanGlint`) : microfacettes GGX, rugosité de la surface agitée par un vent de
//        7 m/s (Cox et Munk 1954), réflexion de Fresnel de l'eau (2 % de face).
//    Le voile bleu du limbe n'est pas simulé sur le sol : c'est la coquille de diffusion de l'atmosphère
//    (atmosphereScatter.jsx) qui le calcule.
//
// Ces formules sont des approximations physiques (diffusion simple, ciel uniforme, vent fixe) : elles rendent la
// lumière vraisemblable, elles ne sont pas une mesure. Les fonctions JavaScript du même nom suivent les mêmes
// formules et servent aux tests.

// Importe l'épaisseur optique verticale de l'atmosphère, depuis atmosphereData.
import { verticalOpticalDepth } from './AtmosphereEngine/atmosphereData.jsx';

/** Épaisseur optique verticale de l'atmosphère terrestre (rouge, vert, bleu), ≈ (0,074 ; 0,136 ; 0,293). */
// Déclare et exporte l'épaisseur optique de la Terre.
export const EARTH_TAU = verticalOpticalDepth('earth');
/** Lumière du ciel en plein jour, en part de la lumière directe (rouge, vert, bleu) : bleutée, ≈ 10 %. */
// Déclare et exporte la lumière du ciel en plein jour.
export const SKY_LIGHT = [0.075, 0.095, 0.13];
/** Vitesse du vent qui ride la mer pour le reflet du Soleil, en m/s (vent moyen au-dessus des océans). */
// Déclare et exporte le vent du reflet : 7 m/s.
export const GLINT_WIND_MS = 7;

/** Masse d'air traversée par la lumière du Soleil, selon d = cosinus de sa distance au zénith (Kasten et Young 1989). */
// Déclare et exporte airMass : le cosinus de la distance zénithale.
export function airMass(d) {
  // Cosinus borné entre 0 et 1.
  const c = Math.min(1, Math.max(0, d));
  // Distance zénithale en degrés.
  const z = (Math.acos(c) * 180) / Math.PI;
  // 1 au zénith, ≈ 38 à l'horizon.
  return 1 / (c + 0.50572 * (96.07995 - z) ** -1.6364);
// Fin de airMass.
}

/** Part de la lumière du Soleil qui traverse l'air jusqu'au sol (rouge, vert, bleu), ramenée à 1 au zénith. */
// Déclare et exporte sunTransmit : le cosinus de la distance zénithale.
export function sunTransmit(d) {
  // Masse d'air en plus de celle du zénith.
  const m = airMass(d) - 1;
  // Atténuation de chaque couleur.
  return EARTH_TAU.map((t) => Math.exp(-t * m));
// Fin de sunTransmit.
}

/** Coefficient de rugosité GGX de la mer pour un vent donné (pente quadratique moyenne de Cox et Munk). */
// Déclare et exporte glintRoughness : la vitesse du vent en m/s.
export const glintRoughness = (windMs = GLINT_WIND_MS) => Math.sqrt(0.003 + 0.00512 * windMs);

// Les shaders en TSL (migration WebGPU) sont dans surfaceLight.tsl.js : les anciennes chaînes GLSL (GENERIC_LIGHT_GLSL,
// EARTH_LIGHT_GLSL, JUPITER_LIGHT_GLSL) ont été retirées avec le dernier shader qui les utilisait (tuiles, lot 5).
