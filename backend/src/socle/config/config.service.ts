import { join } from 'node:path';                // assemblage de chemins
import { Injectable } from '@nestjs/common';     // décorateur de service NestJS
import { lireEntier } from './lecture';          // lecture prudente des nombres

/**
 * Réglages du serveur, lus une fois dans les variables d'environnement.
 * Aucune clé n'est écrite dans le dépôt : elles vivent dans Render (ENF-41).
 */
@Injectable()
export class ConfigService {   // service partagé par tout le serveur
  /** Port d'écoute : Render le fournit dans PORT. */
  readonly port = lireEntier(process.env.PORT, 3001);

  /** Plafond de visiteurs simultanés ; au-delà, la page d'attente répond (chapitre 10). */
  readonly visiteursMax = lireEntier(process.env.VISITEURS_MAX, 300);

  /** Commit déployé, fourni par Render : il sert de version du site. */
  readonly commit = process.env.RENDER_GIT_COMMIT ?? '';

  /** Dossier du frontend compilé par Vite. */
  readonly dossierFrontend = process.env.FRONTEND_DIST ?? join(process.cwd(), 'frontend', 'dist');
}
