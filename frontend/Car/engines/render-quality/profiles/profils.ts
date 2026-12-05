/** Gamme d'un appareil (ENF-11) : elle fixe le niveau de départ du rendu (9.7). */
export type Gamme = 'haute' | 'moyenne' | 'basse';

/** Profil de rendu (9.7) ; « Auto » suit la gamme de l'appareil. */
export type Profil = 'haut' | 'moyen' | 'bas';

/** Ce que le navigateur dit de l'appareil. */
export interface Appareil {
  tactile: boolean;          // pointeur grossier : un téléphone ou une tablette
  coeurs: number;            // cœurs du processeur
  memoire?: number;          // mémoire vive en Go, quand le navigateur la donne (Chrome)
}

/** Budgets d'un profil : ce que la scène peut dépenser. */
export interface Budgets {
  resolution: number;        // pixels dessinés au plus par pixel CSS
  lissage: boolean;          // lissage des bords (multiéchantillonnage)
  tuiles: number;            // erreur tolérée sur les tuiles des globes, en pixels : plus elle est grande, moins il en faut
  dessin: number;            // temps de dessin des tuiles accordé entre deux images, en ms : carte marine, traits et rues
  atmosphere: number;        // pas du calcul des atmosphères le long de chaque rayon de vue : plus il y en a, plus le voile est juste
}

/**
 * Gamme estimée de l'appareil : un ordinateur est en haute gamme ;
 * un téléphone se juge à sa mémoire quand le navigateur la donne, sinon à ses cœurs.
 */
export function gammeDe({ tactile, coeurs, memoire }: Appareil): Gamme {
  if (!tactile) return 'haute';                                          // souris ou pavé tactile : un ordinateur
  if (memoire !== undefined) return memoire <= 2 ? 'basse' : memoire <= 4 ? 'moyenne' : 'haute'; // Chrome sur Android
  return coeurs <= 4 ? 'basse' : coeurs < 6 ? 'moyenne' : 'haute';       // Safari : l'iPhone 15 annonce six cœurs
}

/** Profil de départ de chaque gamme. */
export const profilDeLaGamme: Record<Gamme, Profil> = { haute: 'haut', moyenne: 'moyen', basse: 'bas' };

/** Budgets de chaque profil. */
export const budgetsDuProfil: Record<Profil, Budgets> = {
  haut: { resolution: 2, lissage: true, tuiles: 2, dessin: 8, atmosphere: 12 },          // écrans denses servis au double ; tuiles nettes, comme sur ordinateur (6.3)
  moyen: { resolution: 1.5, lissage: true, tuiles: 3, dessin: 6, atmosphere: 8 },        // une fois et demie ; tuiles un peu moins fines
  bas: { resolution: 1, lissage: false, tuiles: 4, dessin: 4, atmosphere: 5 },           // un pixel par pixel CSS, sans lissage ; deux fois moins de détail que le profil haut
};
