/** Paramètres physiques d'un astre, tels que le listing USGS les donne (EF-103). */
export interface Physique {
  rayons: [number, number, number];   // demi-axes en km : deux équatoriaux, puis le polaire
  sens: 'direct' | 'retrograde';      // sens de rotation sur lui-même
}

/** Colonnes lues dans le listing : code NAIF, trois demi-axes en mètres, sens de rotation. */
const COLONNES = ['Naif_id', 'IAU2015_Semimajor', 'IAU2015_Axisb', 'IAU2015_Semiminor', 'rotation'];

/**
 * Lit le listing USGS : la table des rayons UAI 2015 de l'USGS Astrogeology, au format CSV.
 * Rend les paramètres par code NAIF ; une ligne illisible est ignorée, un listing sans ses colonnes rend une table vide.
 */
export function lireUsgs(csv: string): Map<number, Physique> {
  const physiques = new Map<number, Physique>();                  // paramètres par code NAIF
  const [entete = '', ...lignes] = csv.trim().split(/\r?\n/);     // première ligne : noms des colonnes
  const places = COLONNES.map((nom) => entete.split(',').indexOf(nom)); // place de chaque colonne utile
  if (places.includes(-1)) return physiques;                     // le format a changé : rien n'est lu
  const [naif, a, b, c, rotation] = places;                       // places nommées
  for (const ligne of lignes) {                                   // une ligne par astre
    const cellules = ligne.split(',');                            // valeurs de la ligne
    const code = Number(cellules[naif]);                          // code NAIF de l'astre
    const rayons = [a, b, c].map((place) => Number(cellules[place]) / 1000); // mètres vers kilomètres
    if (!Number.isInteger(code) || !rayons.every((rayon) => rayon > 0)) continue; // ligne incomplète : ignorée
    physiques.set(code, {                                         // astre lu
      rayons: rayons as [number, number, number],                 // trois demi-axes
      sens: cellules[rotation] === 'Retrograde' ? 'retrograde' : 'direct', // « Direct », ou cellule vide : sens direct
    });
  }
  return physiques;                                               // table complète
}
