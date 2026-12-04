import type { Famille } from '../../contrat/astres';   // familles du catalogue (EF-201)

/** Une entrée du catalogue : ce que le serveur sait d'un astre avant de lire les listings. */
export interface Entree {
  id: string;                         // identifiant du listing
  naif: number;                       // code NAIF : clé commune aux listings Horizons et USGS
  noms: { fr: string; en: string };   // noms affichés
  famille: Famille;                   // famille de l'astre
  parent: string | null;              // astre central, placé plus haut dans le catalogue
}

/** Écrit une entrée sur une seule ligne. */
function entree(id: string, naif: number, fr: string, en: string, famille: Famille, parent: string | null): Entree {
  return { id, naif, noms: { fr, en }, famille, parent };       // même forme pour tout le catalogue
}

/**
 * Catalogue des astres (annexe B), dans l'ordre du listing : chaque parent précède ses satellites.
 * Les planètes naines sont les cinq reconnues par l'UAI ; seules celles que les deux listings décrivent sont servies (V5).
 */
export const catalogue: readonly Entree[] = [
  entree('soleil', 10, 'Soleil', 'Sun', 'etoile', null),                          // centre du repère
  entree('mercure', 199, 'Mercure', 'Mercury', 'planete-solide', 'soleil'),       // planètes solides
  entree('venus', 299, 'Vénus', 'Venus', 'planete-solide', 'soleil'),             // éléments écrits en dur
  entree('terre', 399, 'Terre', 'Earth', 'planete-solide', 'soleil'),             // éléments écrits en dur
  entree('mars', 499, 'Mars', 'Mars', 'planete-solide', 'soleil'),                // dernière planète solide
  entree('jupiter', 599, 'Jupiter', 'Jupiter', 'planete-geante', 'soleil'),       // planètes géantes
  entree('saturne', 699, 'Saturne', 'Saturn', 'planete-geante', 'soleil'),        // anneaux au lot 6
  entree('uranus', 799, 'Uranus', 'Uranus', 'planete-geante', 'soleil'),          // rotation rétrograde
  entree('neptune', 899, 'Neptune', 'Neptune', 'planete-geante', 'soleil'),       // dernière planète géante
  entree('ceres', 2_000_001, 'Cérès', 'Ceres', 'planete-naine', 'soleil'),        // petit corps n° 1
  entree('pluton', 999, 'Pluton', 'Pluto', 'planete-naine', 'soleil'),            // seule naine avec satellite listé
  entree('eris', 2_136_199, 'Éris', 'Eris', 'planete-naine', 'soleil'),           // petit corps n° 136199
  entree('haumea', 2_136_108, 'Hauméa', 'Haumea', 'planete-naine', 'soleil'),     // petit corps n° 136108
  entree('makemake', 2_136_472, 'Makémaké', 'Makemake', 'planete-naine', 'soleil'), // petit corps n° 136472
  entree('lune', 301, 'Lune', 'Moon', 'satellite', 'terre'),                      // éléments écrits en dur
  entree('phobos', 401, 'Phobos', 'Phobos', 'satellite', 'mars'),                 // modèle 3D de la NASA au lot 5
  entree('deimos', 402, 'Deimos', 'Deimos', 'satellite', 'mars'),                 // modèle 3D de la NASA au lot 5
  entree('io', 501, 'Io', 'Io', 'satellite', 'jupiter'),                          // quatre satellites de Jupiter
  entree('europe', 502, 'Europe', 'Europa', 'satellite', 'jupiter'),              // satellite sphérique
  entree('ganymede', 503, 'Ganymède', 'Ganymede', 'satellite', 'jupiter'),        // satellite sphérique
  entree('callisto', 504, 'Callisto', 'Callisto', 'satellite', 'jupiter'),        // satellite sphérique
  entree('titan', 606, 'Titan', 'Titan', 'satellite', 'saturne'),                 // sept satellites de Saturne
  entree('mimas', 601, 'Mimas', 'Mimas', 'satellite', 'saturne'),                 // satellite sphérique
  entree('encelade', 602, 'Encelade', 'Enceladus', 'satellite', 'saturne'),       // satellite sphérique
  entree('tethys', 603, 'Téthys', 'Tethys', 'satellite', 'saturne'),              // satellite sphérique
  entree('dione', 604, 'Dioné', 'Dione', 'satellite', 'saturne'),                 // satellite sphérique
  entree('rhea', 605, 'Rhéa', 'Rhea', 'satellite', 'saturne'),                    // satellite sphérique
  entree('japet', 608, 'Japet', 'Iapetus', 'satellite', 'saturne'),               // satellite sphérique
  entree('ariel', 701, 'Ariel', 'Ariel', 'satellite', 'uranus'),                  // cinq satellites d'Uranus
  entree('umbriel', 702, 'Umbriel', 'Umbriel', 'satellite', 'uranus'),            // satellite sphérique
  entree('titania', 703, 'Titania', 'Titania', 'satellite', 'uranus'),            // satellite sphérique
  entree('oberon', 704, 'Obéron', 'Oberon', 'satellite', 'uranus'),               // satellite sphérique
  entree('miranda', 705, 'Miranda', 'Miranda', 'satellite', 'uranus'),            // satellite sphérique
  entree('triton', 801, 'Triton', 'Triton', 'satellite', 'neptune'),              // satellite de Neptune
  entree('charon', 901, 'Charon', 'Charon', 'satellite', 'pluton'),               // satellite de Pluton
];
