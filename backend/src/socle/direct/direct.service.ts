import { Injectable, type MessageEvent } from '@nestjs/common';   // service NestJS et forme d'un évènement du flux
import { Observable } from 'rxjs';                                // flux d'évènements vers le navigateur
import type { EvenementDirect } from '../../contrat/socle';       // noms d'évènements partagés avec le frontend
import { ConfigService } from '../config/config.service';         // plafond de visiteurs
import { Presence } from './presence';                            // compteur de visiteurs

/** Délai entre deux signes de vie : assez court pour qu'aucun relais ne coupe la connexion. */
const BATTEMENT_MS = 25_000;

/**
 * Flux « direct » : une seule connexion par page ouverte.
 * Elle compte le visiteur et lui annonce la version en ligne, sans requêtes répétées (ENF-05).
 */
@Injectable()
export class DirectService {   // un seul compteur pour tout le serveur
  private readonly presence: Presence;                            // visiteurs présents

  constructor(config: ConfigService) {   // réglages injectés par NestJS
    this.presence = new Presence(config.visiteursMax);            // plafond lu dans l'environnement
  }

  /** Vrai quand le plafond de visiteurs est atteint. */
  get complet(): boolean {
    return this.presence.complet;                                 // la décision reste dans Presence
  }

  /** Ouvre le flux d'un visiteur : sa présence dure autant que sa connexion. */
  flux(version: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((abonne) => {   // exécuté à chaque connexion d'une page
      const annonce: EvenementDirect = 'version';                 // nom de l'évènement de version
      const signe: EvenementDirect = 'battement';                 // nom du signe de vie
      this.presence.entrer();                                     // le visiteur est compté dès la connexion
      abonne.next({ type: annonce, data: version });              // première chose envoyée : la version en ligne
      const battement = setInterval(() => abonne.next({ type: signe, data: '' }), BATTEMENT_MS); // garde la connexion ouverte
      return () => {   // exécuté quand la page se ferme ou perd sa connexion
        clearInterval(battement);                                 // plus de signe de vie après le départ
        this.presence.sortir();                                   // la place du visiteur se libère
      };
    });
  }
}
