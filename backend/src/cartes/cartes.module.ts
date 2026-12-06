import { Module } from '@nestjs/common';                          // décorateur de module NestJS
import { SocleModule } from '../socle/socle.module';              // fournit les réglages du serveur
import { ReliefService } from './altitudes/relief.service';       // tuiles de relief des astres de NASA Trek
import { CartesController } from './cartes.controller';           // routes des traits, du relief et des paquets
import { PaquetsService } from './paquets/paquets.service';       // paquets de tuiles hébergés dans le projet

/**
 * Domaine Cartes : les données de carte servies par le serveur lui-même, traits de la Terre, relief des autres astres solides et
 * premiers niveaux des fonds de carte embarqués dans le projet (EF-313), les autres tuiles d'imagerie restant chez leurs sources (chapitre 8).
 */
@Module({
  imports: [SocleModule],                                         // ConfigService
  controllers: [CartesController],                                // routes servies sous /api/v1
  providers: [ReliefService, PaquetsService],                     // relief, préchargé au démarrage ; paquets, ouverts à leur première demande
})
export class CartesModule {}   // classe vide : tout est dit par le décorateur
