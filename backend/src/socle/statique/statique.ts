import { sep } from 'node:path';                                            // séparateur de chemins du système
import type { NestExpressApplication } from '@nestjs/platform-express';     // application NestJS posée sur Express
import type { NextFunction, Request, Response } from 'express';             // types d'une requête Express
import { ConfigService } from '../config/config.service';                   // dossier du frontend
import { DirectService } from '../direct/direct.service';                   // plafond de visiteurs
import { estUneVue } from './pages';                                        // tri entre vues, fichiers et API
import { PagesService } from './pages.service';                             // pages lues au démarrage

/** Durée de cache des fichiers nommés par leur empreinte : un an, sans revalidation. */
const CACHE_EMPREINTE = 'public, max-age=31536000, immutable';

/** Durée de cache des autres fichiers (logo, icônes, manifeste) : une heure. */
const CACHE_COURT = 'public, max-age=3600';

/**
 * Sert le frontend compilé sur la même origine que l'API : un service, une adresse.
 * Les fichiers sont rendus tels quels ; toute autre adresse sans extension rend l'application.
 */
export function servirLeSite(app: NestExpressApplication): void {
  const config = app.get(ConfigService);                                    // réglages
  const pages = app.get(PagesService);                                      // pages prêtes en mémoire
  const direct = app.get(DirectService);                                    // visiteurs présents

  app.useStaticAssets(config.dossierFrontend, {   // fichiers du frontend rendus tels quels
    index: false,                                                           // « / » passe par le repli ci-dessous, pour inscrire la version
    redirect: false,                                                        // pas de redirection vers une adresse terminée par « / »
    setHeaders: (reponse: Response, chemin: string) => {   // durée de cache choisie fichier par fichier
      const empreinte = chemin.includes(`${sep}assets${sep}`);              // Vite range là les fichiers nommés par empreinte
      reponse.setHeader('Cache-Control', empreinte ? CACHE_EMPREINTE : CACHE_COURT); // cache long ou court selon le fichier
    },
  });

  app.use((requete: Request, reponse: Response, suite: NextFunction) => {   // repli : toute vue rend l'application
    const lecture = requete.method === 'GET' || requete.method === 'HEAD';  // seules les lectures rendent une page
    if (!lecture || !estUneVue(requete.path)) return suite();               // API et fichiers absents : NestJS répond
    if (direct.complet) {   // plafond de visiteurs atteint
      reponse.status(503).setHeader('Retry-After', '15');                   // plafond atteint : revenir dans quinze secondes
      reponse.setHeader('Cache-Control', 'no-store');                       // la page d'attente n'est jamais gardée
      return reponse.type('html').send(pages.attente);                      // page d'attente, qui se recharge seule
    }
    reponse.setHeader('Cache-Control', 'no-cache');                         // le navigateur redemande la page : chaque visite voit la version en ligne
    return reponse.type('html').send(pages.accueil);                        // l'application, version inscrite
  });
}
