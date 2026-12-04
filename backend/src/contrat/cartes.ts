/**
 * Contrat des cartes : les couches servies avec chaque astre (EF-301, EF-302).
 * Le navigateur charge les tuiles directement chez la source, sans clé (chapitre 8).
 */

/** Une couche de tuiles d'imagerie, en projection Web Mercator. */
export interface Couche {
  id: string;                     // identifiant stable : « sentinel-2-2016 »
  nom: string;                    // nom de la source, le même dans toutes les langues
  tuiles: string;                 // adresse d'une tuile, avec {z}, {x} et {y}
  niveaux: [number, number];      // premier et dernier niveaux de zoom servis par la source
  credit: string;                 // attribution demandée par la licence, telle que la source l'écrit
  lien: string;                   // page de la source
}
