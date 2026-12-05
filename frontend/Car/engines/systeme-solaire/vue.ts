import type { Astre } from '@contrat/astres';                            // astre servi, avec ses couches, calques, relief, ombre et continents

/** Ce que la scène montre, lu par l'interface : l'astre de référence, la distance de la caméra à son centre (EF-106), et l'astre dont le globe ou le modèle est dessiné. */
export interface Vue {
  noms: { fr: string; en: string } | null;                               // nom de l'astre de référence ; null avant la première image
  distance: number;                                                      // distance au centre de cet astre, en km entiers
  globe: Astre | null;                                                   // astre dont le globe, ou le modèle 3D, est dessiné à l'écran : ses données demandent leur attribution (EF-303) ; null : aucun
}

/** Vue en cours. */
let vue: Vue = { noms: null, distance: 0, globe: null };

/** Composants prévenus d'un changement de vue. */
const abonnes = new Set<() => void>();

/** Vue en cours, pour useSyncExternalStore. */
export function vueEnCours(): Vue {
  return vue;                                                            // même objet tant que rien ne change
}

/** Prévient à chaque changement de vue ; rend la fonction qui désabonne. */
export function sAbonnerALaVue(abonne: () => void): () => void {
  abonnes.add(abonne);                                                   // ajouté à la liste
  return () => {   // désabonnement
    abonnes.delete(abonne);                                              // retiré de la liste
  };
}

/** Publie une nouvelle vue ; rien ne se passe si elle ne change pas. */
export function publierLaVue(nouvelle: Vue): void {
  if (nouvelle.noms === vue.noms && nouvelle.distance === vue.distance && nouvelle.globe === vue.globe) return;   // même astre, même distance, même globe : aucun rendu inutile
  vue = nouvelle;                                                        // nouvel objet : React redessine
  for (const abonne of abonnes) abonne();                                // composants prévenus
}
