/** Durée du fondu de l'ombre quand le bouton Ombre change d'état, en millisecondes : celle du changement de thème (ENF-22). */
const FONDU = 600;

/** Part de l'ombre pendant un fondu : de la part de départ à la part voulue, en douceur ; sans durée, la part voulue tout de suite. */
export function partAuFondu(depart: number, voulue: number, ecoule: number, duree: number): number {
  const t = duree > 0 ? Math.min(1, Math.max(0, ecoule / duree)) : 1;   // part du fondu écoulée
  return depart + (voulue - depart) * t * t * (3 - 2 * t);              // départ et arrivée en douceur
}

let active = true;                          // ombre demandée : la Terre s'ouvre dans son ombre du moment (P1)
let depuis = -Infinity;                     // instant du dernier changement, en millisecondes depuis l'ouverture de la page
let depart = 1;                             // part de l'ombre à cet instant
let duree: number | null = null;            // durée du fondu, lue au premier changement
const abonnes = new Set<() => void>();      // composants à prévenir quand le bouton change

/** Vrai si l'ombre des astres est demandée : l'état du bouton Ombre (6.5). */
export function ombreActive(): boolean {
  return active;                                                        // lu par les composants à chaque rendu
}

/** Abonne un composant aux changements du bouton Ombre ; rend de quoi le désabonner. */
export function sAbonnerALOmbre(abonne: () => void): () => void {
  abonnes.add(abonne);                                                  // prévenu à chaque changement
  return () => {   // désabonnement
    abonnes.delete(abonne);                                             // le composant a quitté l'écran
  };
}

/** Part de l'ombre à un instant : 1 ombre entière, 0 astres éclairés partout ; entre les deux pendant le fondu. */
export function partDOmbre(instant: number): number {
  return partAuFondu(depart, active ? 1 : 0, instant - depuis, duree ?? FONDU);   // fondu en cours, ou part voulue
}

/** Vrai pendant le fondu qui suit un appui sur le bouton Ombre : la scène se dessine à pleine cadence. */
export function ombreEnFondu(instant: number): boolean {
  return instant - depuis < (duree ?? FONDU);                           // fondu pas encore fini
}

/** Active ou retire l'ombre des astres, en fondu, et prévient les composants (6.5). */
export function basculerOmbre(instant: number): void {
  duree ??= matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FONDU;   // si l'appareil demande moins d'animations, sans fondu
  depart = partDOmbre(instant);                                         // le fondu repart de la part atteinte
  active = !active;                                                     // l'autre état
  depuis = instant;                                                     // début du fondu
  for (const abonne of abonnes) abonne();                               // boutons et tuiles suivent
}
