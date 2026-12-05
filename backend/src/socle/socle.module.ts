import { Module } from '@nestjs/common';                         // décorateur de module NestJS
import { ConfigService } from './config/config.service';         // réglages lus dans l'environnement
import { DirectController } from './direct/direct.controller';   // route du flux « direct »
import { DirectService } from './direct/direct.service';         // visiteurs présents et flux
import { SanteController } from './sante/sante.controller';      // route de santé
import { PagesService } from './statique/pages.service';         // pages du frontend et version du site

/** Socle du serveur : configuration, santé, flux « direct » et pages du frontend. */
@Module({
  controllers: [SanteController, DirectController],              // routes servies sous /api/v1
  providers: [ConfigService, PagesService, DirectService],       // services partagés par ces routes
  exports: [ConfigService],                                      // réglages lus aussi par les autres domaines
})
export class SocleModule {}   // classe vide : tout est dit par le décorateur
