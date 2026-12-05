import { Module } from '@nestjs/common';                          // décorateur de module NestJS
import { CartesController } from './cartes.controller';           // route des traits

/** Domaine Cartes : les données de carte servies par le serveur lui-même, les tuiles restant chez leurs sources (chapitre 8). */
@Module({ controllers: [CartesController] })                      // routes servies sous /api/v1
export class CartesModule {}   // classe vide : tout est dit par le décorateur
