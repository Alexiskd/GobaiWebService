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

  /** Listing des orbites (EF-103) : API Horizons du JPL, ouverte et sans clé. */
  readonly horizons = process.env.HORIZONS_URL ?? 'https://ssd.jpl.nasa.gov/api/horizons.api';

  /** Listing des paramètres physiques (EF-103) : rayons UAI 2015 tenus par l'USGS Astrogeology. */
  readonly usgs = process.env.USGS_URL
    ?? 'https://raw.githubusercontent.com/thareUSGS/GDAL_scripts/master/OGC_IAU2000_WKT_v2/naifcodes_radii_m_wAsteroids_IAU2015.csv'; // table CSV, en mètres

  /** Dossier des paquets de tuiles hébergés dans le projet (EF-313) : un fichier par source. */
  readonly dossierPaquets = process.env.PAQUETS ?? join(process.cwd(), 'backend', 'paquets');

  /** Dossier du cache disque des listings d'astres, rempli au démarrage (8.2). */
  readonly dossierCache = process.env.CACHE_ASTRES ?? join(process.cwd(), 'backend', 'cache');

  /** Adresse de BP, la base Render du projet (8.2), donnée par Render ; sans elle, le relief des autres astres n'est gardé qu'en mémoire. */
  readonly base = process.env.DATABASE_URL?.trim() || null;
}
