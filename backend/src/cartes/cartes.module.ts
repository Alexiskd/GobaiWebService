import { Module } from '@nestjs/common';                          // décorateur de module NestJS
import { SocleModule } from '../socle/socle.module';              // fournit les réglages du serveur
import { ReliefService } from './altitudes/relief.service';       // tuiles de relief des astres de NASA Trek
import { CartesController } from './cartes.controller';           // routes des traits et du relief

/**
 * Domaine Cartes : les données de carte servies par le serveur lui-même, traits de la Terre et relief des autres astres solides,
 * les tuiles d'imagerie restant chez leurs sources (chapitre 8).
 */
@Module({
  imports: [SocleModule],                                         // ConfigService
  controllers: [CartesController],                                // routes servies sous /api/v1
  providers: [ReliefService],                                     // relief, préchargé au démarrage
})
export class CartesModule {}   // classe vide : tout est dit par le décorateur
