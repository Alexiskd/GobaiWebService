/** État du chargement (EF-1501) : la part faite, de 0 à 1, et sa fin. */
export interface Chargement {
  part: number;                                                          // part faite
  fini: boolean;                                                         // vrai à la première image complète de la scène, ou si la scène ne peut pas démarrer
}

/**
 * Étapes réelles du démarrage, et la part atteinte à la fin de chacune : la barre avance au rythme du chargement,
 * sans jamais l'attendre ni le ralentir (EF-1503).
 */
export const ETAPES = {
  interface: 0.25,                                                       // ce module s'exécute : l'interface est chargée
  moteur: 0.5,                                                           // moteur 3D et three.js arrivés
  astres: 0.75,                                                          // listing des astres reçu
  carte: 0.9,                                                            // carte graphique prête
} as const;                                                              // parts figées

/** Chargement en cours. */
let etat: Chargement = { part: ETAPES.interface, fini: false };

/** Composants prévenus de chaque avancée. */
const abonnes = new Set<() => void>();

/** Remplace l'état et prévient les composants. */
function changer(nouveau: Chargement): void {
  etat = nouveau;                                                        // nouvel objet : React redessine
  for (const abonne of abonnes) abonne();                                // composants prévenus
}

/** Chargement en cours, pour useSyncExternalStore. */
export function chargementEnCours(): Chargement {
  return etat;                                                           // même objet tant que rien ne change
}

/** Prévient à chaque avancée ; rend la fonction qui désabonne. */
export function sAbonnerAuChargement(abonne: () => void): () => void {
  abonnes.add(abonne);                                                   // ajouté à la liste
  return () => {   // désabonnement
    abonnes.delete(abonne);                                              // retiré de la liste
  };
}

/** Une étape est finie : la barre avance jusqu'à sa part, jamais en arrière. */
export function avancer(part: number): void {
  if (etat.fini || part <= etat.part) return;                            // déjà plus loin
  changer({ part, fini: false });                                        // nouvelle part
}

/** Le chargement est fini : l'écran s'efface aussitôt. */
export function terminer(): void {
  if (!etat.fini) changer({ part: 1, fini: true });                      // une seule fois
}
