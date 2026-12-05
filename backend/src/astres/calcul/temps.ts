/**
 * Échelles de temps des calculs d'orbite.
 * Les instants du serveur sont en UTC ; les éléments d'orbite sont datés en temps terrestre (TT, ou TDB à 2 ms près).
 */

/** Écart TT − UTC en millisecondes : 32,184 s plus les 37 secondes intercalaires en vigueur depuis 2017. */
export const TT_MOINS_UTC = 69_184;

/** Jour julien du 1er janvier 1970 à 0 h. */
const JJ_1970 = 2_440_587.5;

/** Millisecondes dans un jour. */
const JOUR = 86_400_000;

/** Jour julien (TT) d'un instant UTC donné en millisecondes. */
export function jourJulien(instant: number): number {
  return (instant + TT_MOINS_UTC) / JOUR + JJ_1970;       // décalage TT, puis changement d'origine
}

/** Instant UTC, en millisecondes, d'un jour julien TT ou TDB. */
export function instantDu(jour: number): number {
  return (jour - JJ_1970) * JOUR - TT_MOINS_UTC;          // changement d'origine, puis retour en UTC
}

/** Siècles juliens écoulés depuis l'époque J2000.0 (1er janvier 2000 à 12 h TT). */
export function siecles(instant: number): number {
  return (jourJulien(instant) - 2_451_545) / 36_525;      // un siècle julien compte 36 525 jours
}
