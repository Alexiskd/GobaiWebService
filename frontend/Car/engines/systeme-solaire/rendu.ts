import { WebGPURenderer } from 'three/webgpu';                           // rendu three.js : WebGPU, ou WebGL 2 en repli

/** Navigateur qui expose WebGPU. */
type NavigateurWebGpu = Navigator & { gpu?: { requestAdapter(): Promise<object | null> } };

/** Rendu créé : le moteur three.js et l'API qu'il emploie. */
export interface Rendu {
  renderer: WebGPURenderer;                                               // moteur de rendu
  webgpu: boolean;                                                        // vrai en WebGPU, faux en WebGL 2
}

/** Dit si WebGPU est utilisable : l'API existe et une carte graphique répond. */
async function webgpuDisponible(): Promise<boolean> {
  const gpu = (navigator as NavigateurWebGpu).gpu;                        // absente des navigateurs sans WebGPU
  if (!gpu) return false;                                                 // pas d'API : WebGL 2
  try {   // la demande peut échouer
    return (await gpu.requestAdapter()) !== null;                         // null : aucune carte graphique utilisable
  } catch {   // refus du navigateur
    return false;                                                         // repli sur WebGL 2
  }
}

/**
 * Crée le rendu (ENF-12) : WebGPU quand il est disponible, WebGL 2 sinon, choisi ici pour que three.js n'écrive rien en console.
 * « ?rendu=webgl » force le repli (7.1). Rend null si l'appareil n'a ni l'un ni l'autre : l'interface reste, sans scène.
 */
export async function creerRendu(lissage: boolean): Promise<Rendu | null> {
  const force = new URLSearchParams(location.search).get('rendu') === 'webgl';   // repli demandé dans l'adresse
  const webgpu = !force && (await webgpuDisponible());                    // WebGPU retenu
  if (!webgpu && !document.createElement('canvas').getContext('webgl2')) return null;   // ni WebGPU ni WebGL 2 : pas de scène
  const renderer = new WebGPURenderer({                                   // un seul moteur, deux API possibles
    forceWebGL: !webgpu,                                                  // WebGL 2 sans passer par l'échec de WebGPU
    alpha: true,                                                          // toile transparente : le fond de la page passe dessous, avec son fondu de thème
    antialias: lissage,                                                   // lissage des bords, selon le profil de render-quality
    logarithmicDepthBuffer: true,                                         // profondeur précise de 1 km à 100 milliards de km
    trackTimestamp: webgpu,                                               // temps GPU réel, mesuré en WebGPU (ENF-04)
  });
  await renderer.init();                                                  // carte graphique prête avant la première image
  renderer.setClearColor(0x000000, 0);                                    // effacement transparent
  return { renderer, webgpu };                                            // rendu prêt
}
