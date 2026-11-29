// Module du métro de Paris : réseau (OpenStreetMap) et temps réel (PRIM).
import { Module } from '@nestjs/common';
import { MetroController } from '../controllers/metro.controller';
import { MetroService } from '../services/locations/metro/metro.service';

@Module({
  controllers: [MetroController],
  providers: [MetroService],
  exports: [MetroService],
})
export class MetroModule {}
