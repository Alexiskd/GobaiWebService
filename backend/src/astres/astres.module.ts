import { Module } from '@nestjs/common';                     // décorateur de module NestJS
import { SocleModule } from '../socle/socle.module';         // fournit les réglages du serveur
import { AstresController } from './astres.controller';      // route du listing
import { AstresService } from './astres.service';            // lecture des listings et calcul képlérien

/** Domaine Astres : listings des orbites et des paramètres physiques, cache disque, calcul képlérien (7.2). */
@Module({
  imports: [SocleModule],                                    // ConfigService
  controllers: [AstresController],                           // routes servies sous /api/v1
  providers: [AstresService],                                // lecture des listings, une seule fois au démarrage
})
export class AstresModule {}   // classe vide : tout est dit par le décorateur
