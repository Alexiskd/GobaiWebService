import { WebGPURenderer } from 'three/webgpu';                           // rendu three.js : WebGPU, ou WebGL 2 en repli

/** Rendu créé : le moteur three.js et l'API qu'il emploie. */
export interface Rendu {
  renderer: WebGPURenderer;                                               // moteur de rendu
  webgpu: boolean;                                                        // vrai en WebGPU, faux en WebGL 2
}

/** Carte graphique gardée par le site pendant toute la visite : un adaptateur oublié peut emporter avec lui l'accès à WebGPU. */
let adaptateur: GPUAdapter | null = null;

/** Ouvre la carte graphique en WebGPU, avec toutes ses fonctions (temps GPU compris) ; null si WebGPU est absent ou refusé. */
async function appareilWebgpu(): Promise<GPUDevice | null> {
  if (!('gpu' in navigator)) return null;                                 // navigateur sans WebGPU : WebGL 2
  try {   // chaque étape peut être refusée
    adaptateur = await navigator.gpu.requestAdapter();                    // la carte graphique, une seule fois
    return adaptateur ? await adaptateur.requestDevice({ requiredFeatures: [...adaptateur.features] as GPUFeatureName[] }) : null; // appareil logique, ou aucune carte
  } catch {   // refus du navigateur
    return null;                                                          // repli sur WebGL 2
  }
}

/**
 * Crée le rendu (ENF-12) : WebGPU quand il est disponible, WebGL 2 sinon. Le site ouvre lui-même la carte graphique
 * et la confie à three.js, qui n'a ainsi rien à écrire en console. « ?rendu=webgl » force le repli (7.1).
 * Rend null si l'appareil n'a ni l'un ni l'autre : l'interface reste, sans scène.
 */
export async function creerRendu(lissage: boolean): Promise<Rendu | null> {
  const force = new URLSearchParams(location.search).get('rendu') === 'webgl';   // repli demandé dans l'adresse
  const device = force ? null : await appareilWebgpu();                   // carte graphique en WebGPU, ou rien
  if (!device && !document.createElement('canvas').getContext('webgl2')) return null;   // ni WebGPU ni WebGL 2 : pas de scène
  const renderer = new WebGPURenderer({                                   // un seul moteur, deux API possibles
    ...(device ? { device } : { forceWebGL: true }),                      // la carte ouverte par le site, ou WebGL 2
    alpha: true,                                                          // toile transparente : le fond de la page passe dessous, avec son fondu de thème
    antialias: lissage,                                                   // lissage des bords, selon le profil de render-quality
    logarithmicDepthBuffer: true,                                         // profondeur précise de 1 km à 100 milliards de km
    trackTimestamp: device !== null,                                      // temps GPU réel, mesuré en WebGPU (ENF-04)
  });
  await renderer.init();                                                  // carte graphique prête avant la première image
  renderer.setClearColor(0x000000, 0);                                    // effacement transparent
  return { renderer, webgpu: device !== null };                           // rendu prêt
}
