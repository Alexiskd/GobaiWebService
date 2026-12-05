import 'reflect-metadata';                                              // métadonnées de types lues par NestJS
import { NestFactory } from '@nestjs/core';                             // fabrique de l'application NestJS
import type { NestExpressApplication } from '@nestjs/platform-express'; // application NestJS posée sur Express
import { AppModule } from './app.module';                               // module racine du serveur
import { ConfigService } from './socle/config/config.service';          // réglages lus dans l'environnement
import { servirLeSite } from './socle/statique/statique';               // fichiers du frontend et page d'attente

/** Démarre le serveur unique : l'API sous /api/v1 et le frontend compilé sur la même origine. */
async function demarrer(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'] }); // journal réduit aux erreurs
  app.setGlobalPrefix('api/v1');                                        // toute l'API vit sous /api/v1
  servirLeSite(app);                                                    // tout le reste rend le frontend
  await app.listen(app.get(ConfigService).port, '0.0.0.0');             // écoute sur le port donné par Render
}

void demarrer();                                                        // lance le serveur au chargement du fichier
