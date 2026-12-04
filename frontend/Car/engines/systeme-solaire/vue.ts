import type { Couche } from '@contrat/cartes';                          // couche de carte servie

/** Ce que la scène montre, lu par l'interface : l'astre de référence, la distance de la caméra à son centre (EF-106) et les couches dessinées. */
export interface Vue {
  noms: { fr: string; en: string } | null;                               // nom de l'astre de référence ; null avant la première image
  distance: number;                                                      // distance au centre de cet astre, en km entiers
  couches: readonly Couche[];                                            // couches des globes dessinés à l'écran : elles demandent leur attribution (EF-303)
}

/** Aucune couche à l'écran : toujours le même tableau, pour que la vue ne change pas pour rien. */
export const SANS_COUCHE: readonly Couche[] = [];

/** Vue en cours. */
let vue: Vue = { noms: null, distance: 0, couches: SANS_COUCHE };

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
  if (nouvelle.noms === vue.noms && nouvelle.distance === vue.distance && nouvelle.couches === vue.couches) return;   // même astre, même distance, mêmes couches : aucun rendu inutile
  vue = nouvelle;                                                        // nouvel objet : React redessine
  for (const abonne of abonnes) abonne();                                // composants prévenus
}
