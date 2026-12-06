import type { Paquet } from '../../contrat/cartes';                     // forme servie

/** Route des tuiles des paquets, sous /api/v1. */
const ROUTE = '/api/v1/cartes/paquets';

/**
 * Dernier niveau embarqué de chaque source des cinq astres de EF-313 (V10) : la vue d'ouverture de l'astre, sur ordinateur comme
 * sur téléphone, et le premier cran de zoom. Niveaux 0 à 3 en grille géographique, 0 à 4 en Web Mercator, de même finesse ; mesurés
 * le 6 déc. 2026 à 96 Mo pour les cinq astres, quand le niveau suivant les multiplierait par quatre. Au-delà, les tuiles viennent
 * de leur source.
 */
export const EMBARQUES: Readonly<Record<string, number>> = {
  'sentinel-2-2016': 4,                                                 // Terre : photo du monde entier
  'etopo-2022': 4,                                                      // Terre : carte marine vue de l'espace
  'black-marble': 4,                                                    // Terre : lumières de la nuit
  'kaguya-tc': 3,                                                       // Lune
  'lroc-wac': 3,                                                        // Lune, sous Kaguya
  'viking-mdim21-couleurs': 3,                                          // Mars
  'messenger-mdis-couleurs': 3,                                         // Mercure
  'magellan-sar-75m': 3,                                                // Vénus
  'magellan-sar-2km': 3,                                                // Vénus, sous le radar à 75 m
  'magellan-sar-couleurs': 3,                                           // Vénus, sous les deux radars
};

/** Paquet d'une source, servi par le site ; null pour une source dont aucun niveau n'est embarqué. */
export function paquetDe(source: string): Paquet | null {
  const dernier = EMBARQUES[source];                                    // dernier niveau embarqué, s'il y en a un
  return dernier === undefined ? null : { tuiles: `${ROUTE}/${source}/{z}/{x}/{y}`, dernier };   // adresse sur le site, et jusqu'où
}

/** Côté d'une tuile, en pixels. */
const TAILLE = 256;

/** Bande de garde des images de la carte marine, en pixels : la même que celle du globe, qui les ombre en regardant leurs voisins. */
const GARDE_MER = 4;

/** Circonférence de la projection Web Mercator (EPSG:3857), en mètres. */
const TOUR = 2 * Math.PI * 6_378_137;

/**
 * Adresse d'une tuile chez sa source, comme le globe la demande : {z}, {x} et {y} remplis ; pour une carte marine, son cadre en
 * mètres Web Mercator, élargi de la bande de garde sauf au bord du monde, et son côté en pixels.
 */
export function adresseChezLaSource(gabarit: string, marine: boolean, z: number, x: number, y: number): string {
  if (!marine) return gabarit.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));   // une tuile numérotée
  const dernier = 2 ** z - 1;                                           // dernière colonne, et dernière rangée, de tuiles
  const garde = x === 0 || y === 0 || x === dernier || y === dernier ? 0 : GARDE_MER;   // au bord du monde, l'image n'en déborde pas
  const cote = TOUR / 2 ** z;                                           // côté d'une tuile, en mètres
  const marge = (cote * garde) / TAILLE;                                // bande de garde, en mètres
  return gabarit   // cadre de la tuile, élargi
    .replace('{ouest}', String(x * cote - TOUR / 2 - marge))            // bord ouest
    .replace('{sud}', String(TOUR / 2 - (y + 1) * cote - marge))        // bord sud
    .replace('{est}', String((x + 1) * cote - TOUR / 2 + marge))        // bord est
    .replace('{nord}', String(TOUR / 2 - y * cote + marge))             // bord nord
    .replaceAll('{cote}', String(TAILLE + 2 * garde));                  // largeur et hauteur de l'image
}
