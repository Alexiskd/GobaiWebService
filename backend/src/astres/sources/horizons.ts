import type { Orbite } from '../calcul/kepler';                // éléments képlériens
import { instantDu, jourJulien } from '../calcul/temps';      // conversions vers et depuis le jour julien

/** Ce que le listing Horizons donne d'un astre (EF-103). */
export interface OrbiteLue {
  orbite: Orbite;          // éléments osculateurs autour du parent
  kgm: number;             // GM képlérien : somme des paramètres gravitationnels du parent et de l'astre, km³/s²
  gm: number | null;       // paramètre gravitationnel de la fiche d'un petit corps, quand elle le donne
}

/** Premier code NAIF des petits corps : 2 000 000 plus leur numéro. */
const PETITS_CORPS = 2_000_000;

/** Désignation Horizons d'un astre : son code NAIF, ou « numéro; » pour un petit corps. */
export function commande(naif: number): string {
  return naif > PETITS_CORPS ? `${naif - PETITS_CORPS};` : String(naif);   // le point-virgule désigne un petit corps
}

/** Adresse de la requête des éléments osculateurs d'un astre autour de son parent, à l'instant donné. */
export function requete(source: string, naif: number, parent: number, instant: number): string {
  const parametres = new URLSearchParams({                        // paramètres de l'API Horizons, entre apostrophes
    format: 'json',                                               // texte de Horizons dans un objet JSON
    COMMAND: `'${commande(naif)}'`,                               // astre demandé
    OBJ_DATA: naif > PETITS_CORPS ? "'YES'" : "'NO'",             // fiche d'un petit corps : elle porte sa masse
    MAKE_EPHEM: "'YES'",                                          // calcule les éléments
    EPHEM_TYPE: "'ELEMENTS'",                                     // éléments osculateurs
    CENTER: `'500@${parent}'`,                                    // centre du parent
    TLIST: `'${jourJulien(instant).toFixed(6)}'`,                 // un seul instant, en jour julien
    TLIST_TYPE: "'JD'",                                           // instant donné en jour julien
    REF_PLANE: "'ECLIPTIC'",                                      // plan de l'écliptique
    REF_SYSTEM: "'ICRF'",                                         // axes de l'ICRF, équinoxe J2000
    OUT_UNITS: "'KM-S'",                                          // kilomètres et secondes
    CSV_FORMAT: "'YES'",                                          // valeurs séparées par des virgules
    ELM_LABELS: "'YES'",                                          // ligne des noms de colonnes
  });
  return `${source}?${parametres}`;                               // adresse complète
}

/** Colonnes du tableau d'éléments, nommées par Horizons. */
const COLONNES = ['JDTDB', 'EC', 'IN', 'OM', 'W', 'MA', 'N', 'A'];

/** Lit la réponse JSON de Horizons ; rend null si elle ne contient pas d'éléments utilisables. */
export function lireHorizons(reponse: string): OrbiteLue | null {
  let texte: unknown;                                             // texte de Horizons
  try {                                                           // la réponse peut ne pas être du JSON
    texte = (JSON.parse(reponse) as { result?: unknown }).result; // le texte est dans « result »
  } catch {                                                       // réponse illisible
    return null;                                                  // rien d'utilisable
  }
  if (typeof texte !== 'string') return null;                     // erreur de Horizons, sans texte
  const lignes = texte.split('\n');                               // lecture ligne à ligne
  const debut = lignes.indexOf('$$SOE');                          // marque du début des valeurs
  const noms = lignes.slice(0, Math.max(debut, 0)).findLast((ligne) => ligne.includes('JDTDB')); // ligne des noms de colonnes
  if (debut < 0 || noms === undefined) return null;               // pas de tableau : astre inconnu ou requête refusée
  const cellules = lignes[debut + 1].split(',').map((cellule) => cellule.trim()); // ligne des valeurs
  const places = noms.split(',').map((nom) => nom.trim());        // noms dans l'ordre des valeurs
  const [jour, e, i, noeud, periastre, anomalie, mouvement, a] = COLONNES.map((nom) => Number(cellules[places.indexOf(nom)])); // valeurs utiles
  const kgm = Number(/Keplerian GM\s*:\s*(\S+)/.exec(texte)?.[1]);   // somme des GM du parent et de l'astre
  const fiche = /\bGM=\s*([\d.]+(?:E[-+]?\d+)?)/.exec(texte);        // GM de la fiche d'un petit corps
  const valeurs = [jour, e, i, noeud, periastre, anomalie, mouvement, a, kgm]; // tout doit être un nombre
  if (!valeurs.every(Number.isFinite) || e < 0 || e >= 1 || a <= 0 || mouvement <= 0) return null; // orbite fermée seulement
  return {                                                        // orbite lue
    orbite: { epoque: instantDu(jour), a, e, i, noeud, periastre, anomalie, mouvement }, // éléments datés en UTC
    kgm,                                                          // GM képlérien
    gm: fiche ? Number(fiche[1]) : null,                          // « GM= n.a. » ou absent : inconnu
  };
}
