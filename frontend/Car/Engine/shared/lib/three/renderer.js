/**
 * Moteur de rendu de l'app (migration WebGPU, lot 6) : WebGPURenderer de three.js, qui dessine en WebGPU quand le
 * navigateur le permet et bascule tout seul en WebGL 2 sinon. Tous les moteurs three.js de l'app passent par ici
 * (scène, couche d'atmosphère au-dessus du globe, Plateau tournant, Itinéraire 3D).
 *
 * WebGPURenderer s'initialise de façon asynchrone : `renderer.ready` (promesse) puis `renderer.isReady` (vrai) disent
 * quand il peut dessiner. Les boucles de rendu attendent `isReady` au lieu d'appeler render() trop tôt (three.js
 * l'ignorerait avec un avertissement dans la console).
 *
 * `?rendu=webgl` dans l'adresse force le repli WebGL 2 (comparaison, appareil à problème).
 */

// Importe le moteur de rendu WebGPU de three.js.
import { WebGPURenderer } from 'three/webgpu';
// Importe le réglage du rendu comme three.js 0.128 (sortie linéaire ou sRGB).
import { legacyRenderer } from './legacyLook.js';

/** Vrai si l'adresse demande le repli WebGL 2 (`?rendu=webgl`). Fonction pure (adresse injectable, tests). */
// Déclare et exporte forceWebGLWanted : la chaîne de recherche de l'adresse.
export const forceWebGLWanted = (search = globalThis.location?.search || '') => /(?:^|[?&])rendu=webgl(?:&|$)/i.test(search);

/**
 * Crée un moteur de rendu de l'app.
 * @param {object} options options de WebGPURenderer : canvas, antialias, alpha, logarithmicDepthBuffer, powerPreference…
 * @param {{ srgb?: boolean }} [look] sortie sRGB (Plateau) ; linéaire par défaut, comme en three.js 0.128
 * @returns {WebGPURenderer} le moteur, avec `ready` (promesse) et `isReady`
 */
// Déclare et exporte createRenderer (début).
export function createRenderer(options = {}, { srgb = false } = {}) {
  // Moteur WebGPU (repli WebGL 2 automatique, forcé par l'adresse ou par l'appelant avec `forceWebGL`) ; alpha
  // explicite (vrai par défaut dans WebGPU).
  const renderer = new WebGPURenderer({ alpha: false, ...options, forceWebGL: Boolean(options.forceWebGL) || forceWebGLWanted() });
  // Couleurs comme en three.js 0.128.
  legacyRenderer(renderer, { srgb });
  // Pas encore prêt.
  renderer.isReady = false;
  // Initialisation (début).
  renderer.ready = renderer.init().then(
    // Prêt : les boucles peuvent dessiner.
    () => { renderer.isReady = true; return renderer; },
    // Échec (aucune carte graphique utilisable) : jamais prêt, rien n'est dessiné.
    () => { renderer.initFailed = true; return renderer; },
  // Fin de l'initialisation.
  );
  // Le moteur.
  return renderer;
// Fin de createRenderer.
}

/** Filtrage anisotrope maximal de la carte graphique (1 si inconnu). */
// Déclare et exporte maxAnisotropy : le moteur.
export const maxAnisotropy = (renderer) => renderer?.getMaxAnisotropy?.() ?? renderer?.capabilities?.getMaxAnisotropy?.() ?? 1;

/** Contexte WebGL 2 du moteur (repli WebGL, ou ancien WebGLRenderer), sinon null (WebGPU) : mesures GPU de PerfProbe. */
// Déclare et exporte glContextOf : le moteur.
export const glContextOf = (renderer) => (renderer?.backend ? (renderer.backend.isWebGLBackend ? renderer.backend.gl || null : null) : renderer?.getContext?.() || null);

/** Vrai si le moteur dessine en WebGPU (faux en repli WebGL 2). */
// Déclare et exporte isWebGPU : le moteur.
export const isWebGPU = (renderer) => Boolean(renderer?.backend?.isWebGPUBackend);

/**
 * Temps de carte graphique mesuré par three.js (option `trackTimestamp` du moteur) : en WebGPU par les requêtes
 * d'horodatage (« timestamp-query »), en repli WebGL 2 par l'extension de mesure quand le navigateur l'a (Chrome et
 * Edge sur ordinateur). Renvoie une promesse du temps cumulé, en millisecondes, des rendus faits depuis la mesure
 * précédente ; ou null si la mesure n'existe pas sur cet appareil, si le moteur n'est pas prêt ou si une mesure est
 * déjà en cours. Ne rejette jamais (aucune erreur en console).
 * @param {object} renderer moteur créé par createRenderer({ trackTimestamp: true })
 * @returns {Promise<number|null>|null}
 */
// Déclare et exporte resolveGpuMs (début).
export function resolveGpuMs(renderer) {
  // Réserve de requêtes du moteur (absente si la mesure n'est pas disponible).
  const pool = renderer?.backend?.timestampQueryPool?.render;
  // Pas prêt, pas de mesure, ou mesure en cours : rien.
  if (!renderer?.isReady || !pool || renderer.gpuTimeBusy) return null;
  // Mesure en cours.
  renderer.gpuTimeBusy = true;
  // Résultat (début).
  return renderer.resolveTimestampsAsync('render').then(
    // Temps valable, sinon null.
    (ms) => { renderer.gpuTimeBusy = false; return Number.isFinite(ms) && ms >= 0 ? ms : null; },
    // Échec : null.
    () => { renderer.gpuTimeBusy = false; return null; },
  // Fin du résultat.
  );
// Fin de resolveGpuMs.
}
