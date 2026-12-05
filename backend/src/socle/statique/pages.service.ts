import { readFileSync } from 'node:fs';                          // lecture des pages compilées
import { join } from 'node:path';                               // assemblage de chemins
import { Injectable } from '@nestjs/common';                    // décorateur de service NestJS
import { ConfigService } from '../config/config.service';       // dossier du frontend et commit déployé
import { calculerVersion, inscrireVersion } from './pages';     // version du site et son inscription

/** Pages du frontend, lues une seule fois au démarrage : aucune lecture de disque par visiteur. */
@Injectable()
export class PagesService {   // les pages sont lues une seule fois
  /** Version du site en ligne. */
  readonly version: string;

  /** Page de l'application, version inscrite. */
  readonly accueil: string;

  /** Page d'attente, servie quand le plafond de visiteurs est atteint. */
  readonly attente: string;

  constructor(config: ConfigService) {   // lecture au démarrage du serveur
    const page = readFileSync(join(config.dossierFrontend, 'index.html'), 'utf8');        // page compilée par Vite
    this.version = calculerVersion(config.commit, page);                                  // commit de Render, sinon empreinte
    this.accueil = inscrireVersion(page, this.version);                                   // la page connaît sa version
    this.attente = readFileSync(join(config.dossierFrontend, 'attente.html'), 'utf8');    // seconde page compilée par Vite
  }
}
