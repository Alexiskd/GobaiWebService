import type { Grille } from '../../contrat/cartes';                    // découpage des tuiles d'une source
import { couchesDe } from '../couches/couches';                         // sources des fonds de carte
import { ombreDe } from '../ombre';                                     // lumières de la nuit de la Terre
import { EMBARQUES } from './paquets';                                  // sources embarquées et leur dernier niveau

/** Astres dont les premiers niveaux sont embarqués (EF-313). */
const ASTRES = ['terre', 'lune', 'mars', 'mercure', 'venus'] as const;

/** Source embarquée, telle que le globe la demande : l'adresse de ses tuiles, leur grille, et si c'est une carte marine. */
export interface SourceEmbarquee {
  tuiles: string;                                 // adresse d'une tuile chez la source
  grille: Grille;                                 // découpage de ses tuiles
  marine: boolean;                                // carte marine : chaque image a son cadre en mètres et sa bande de garde
}

/** Sources embarquées des cinq astres, par identifiant : les fonds de carte, puis les lumières de la nuit de la Terre. */
export function sourcesEmbarquees(): Map<string, SourceEmbarquee> {
  const sources = new Map<string, SourceEmbarquee>();                   // une entrée par source embarquée
  for (const astre of ASTRES) for (const couche of couchesDe(astre)) for (const { id, tuiles, grille, mer } of couche.sources) {   // chaque source des fonds de carte
    if (EMBARQUES[id] !== undefined) sources.set(id, { tuiles, grille, marine: mer !== null });   // gardée si elle est embarquée
  }
  const lumieres = ombreDe('terre')?.lumieres;                          // lumières de la nuit de la Terre
  if (lumieres && EMBARQUES['black-marble'] !== undefined) sources.set('black-marble', { tuiles: lumieres.tuiles, grille: 'web-mercator', marine: false });   // en Web Mercator
  return sources;                                                       // toutes les sources embarquées
}
