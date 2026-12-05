/**
 * Contrat du socle : les formes échangées entre le serveur et le frontend.
 * Écrit une seule fois ici ; les adaptateurs de frontend/Car/Computing le lisent par l'alias @contrat.
 */

/** Noms des évènements du flux « direct » (GET /api/v1/direct). */
export type EvenementDirect =
  | 'version'      // version du site en ligne, envoyée à la connexion
  | 'battement';   // signe de vie périodique, qui garde la connexion ouverte

/** Réponse de GET /api/v1/health. */
export interface EtatDeSante {
  etat: 'ok';        // le serveur répond
  version: string;   // version du site en ligne
}
