import { calquesDe, couchesDe } from '../../cartes/couches/couches';   // couches de carte et calques de chaque astre
import { continentsDe } from '../../cartes/continents';       // noms des continents de chaque astre
import { ombreDe } from '../../cartes/ombre';                 // ombre de chaque astre
import { reliefDe } from '../../cartes/relief';               // relief de chaque astre
import type { Astre } from '../../contrat/astres';            // forme servie
import { atmospheres } from '../catalogue/atmospheres';      // atmosphères des planètes solides
import { modeles } from '../catalogue/modeles';              // modèles 3D des petits satellites de Mars
import { catalogue } from '../catalogue/catalogue';          // astres connus, dans l'ordre du listing
import { ecritsEnDur } from '../catalogue/ecrits-en-dur';    // Soleil, Terre, Vénus et Lune
import { rotations } from '../catalogue/rotations';          // rotation des astres dessinés avec leurs cartes
import type { OrbiteLue } from '../sources/horizons';        // listing des orbites
import type { Physique } from '../sources/usgs';             // listing des paramètres physiques
import { trajet } from './kepler';                           // positions sur une révolution
import { rotation } from './rotation';                       // orientation sur lui-même

/** Nombre de positions par trajet : une révolution en 128 points. */
export const POINTS = 128;

/** Garde un paramètre gravitationnel strictement positif ; sinon il est inconnu. */
function positif(gm: number): number | null {
  return gm > 0 ? gm : null;                                       // une différence nulle ou négative ne dit rien
}

/**
 * Assemble le listing servi à l'instant donné (EF-101).
 * Un astre y entre quand sa taille, son orbite et son parent sont connus ; sinon il attend la prochaine lecture.
 */
export function assembler(orbites: ReadonlyMap<number, OrbiteLue>, physiques: ReadonlyMap<number, Physique>, maintenant: number): Astre[] {
  const gms = new Map<string, number | null>();                   // GM des astres déjà listés, par identifiant
  const astres: Astre[] = [];                                     // listing, dans l'ordre du catalogue
  for (const { id, naif, noms, famille, parent } of catalogue) {  // les parents viennent avant leurs satellites
    const enDur = ecritsEnDur[id];                                // astre écrit en dur, ou undefined
    const lue = orbites.get(naif);                                // orbite du listing Horizons
    const physique = enDur ?? physiques.get(naif);                // taille écrite en dur ou lue chez l'USGS
    const orbite = enDur ? enDur.orbite?.(maintenant) : lue?.orbite;  // éléments de l'orbite, sauf pour le Soleil
    if (!physique || (parent !== null && (!orbite || !gms.has(parent)))) continue; // incomplet : hors du listing
    const gmParent = parent === null ? null : (gms.get(parent) ?? null);          // GM de l'astre central
    const gm = enDur ? enDur.gm : (lue?.gm ?? (gmParent === null ? null : positif((lue?.kgm ?? 0) - gmParent))); // GM propre
    gms.set(id, gm);                                              // servira à ses satellites
    astres.push({                                                 // astre complet, ajouté au listing
      id, noms, famille, parent,                                  // identité, depuis le catalogue
      rayons: physique.rayons,                                    // taille
      sens: physique.sens,                                        // sens de rotation
      gm,                                                         // masse, quand elle est connue
      perivolume: orbite && gm !== null && gmParent !== null ? Math.round(orbite.a * (gm / gmParent) ** 0.4) : null, // sphère d'influence de Laplace
      trajet: orbite ? trajet(orbite, maintenant, POINTS) : null, // positions sur une révolution
      rotation: rotations[id] ? rotation(rotations[id], maintenant) : null,   // pôle et méridien à l'instant, pour les astres dessinés avec leurs cartes
      couches: couchesDe(id),                                     // couches de carte, la première étant le fond par défaut
      calques: calquesDe(id),                                     // traits posés sur le fond, montrés selon l'altitude
      relief: reliefDe(id),                                       // altitudes posées sur le globe au zoom
      ombre: ombreDe(id),                                         // jour et nuit, lumières de la nuit et nuages
      continents: continentsDe(id),                               // noms des continents, à leur centre
      atmosphere: atmospheres[id] ?? null,                        // atmosphère dessinée sur le globe
      modele: modeles[id] ?? null,                                // modèle 3D dessiné à la place de la sphère
    });
  }
  return astres;                                                  // listing complet
}
