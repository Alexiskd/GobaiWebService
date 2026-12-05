import type { Calque, Couche, Relief } from '@contrat/cartes';          // couche de carte, calque et relief servis

/** Ce que la scène montre, lu par l'interface : l'astre de référence, la distance de la caméra à son centre (EF-106), les couches, les calques et le relief dessinés. */
export interface Vue {
  noms: { fr: string; en: string } | null;                               // nom de l'astre de référence ; null avant la première image
  distance: number;                                                      // distance au centre de cet astre, en km entiers
  couches: readonly Couche[];                                            // couches des globes dessinés à l'écran : elles demandent leur attribution (EF-303)
  calques: readonly Calque[];                                            // calques de ces globes, cités de même
  relief: Relief | null;                                                 // relief du globe dessiné, cité de même (EF-307) ; null : aucun
}

/** Aucune couche à l'écran : toujours le même tableau, pour que la vue ne change pas pour rien. */
export const SANS_COUCHE: readonly Couche[] = [];

/** Aucun calque à l'écran : toujours le même tableau, pour la même raison. */
export const SANS_CALQUE: readonly Calque[] = [];

/** Vue en cours. */
let vue: Vue = { noms: null, distance: 0, couches: SANS_COUCHE, calques: SANS_CALQUE, relief: null };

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
  if (nouvelle.noms === vue.noms && nouvelle.distance === vue.distance && nouvelle.couches === vue.couches && nouvelle.calques === vue.calques && nouvelle.relief === vue.relief) return;   // même astre, même distance, mêmes couches, calques et relief : aucun rendu inutile
  vue = nouvelle;                                                        // nouvel objet : React redessine
  for (const abonne of abonnes) abonne();                                // composants prévenus
}
