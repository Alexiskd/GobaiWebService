import { createHash } from 'node:crypto';   // empreinte de la page
import { extname } from 'node:path';        // extension d'un chemin

/** Balise de index.html où le serveur inscrit la version ; elle est vide dans le fichier compilé. */
const BALISE_VERSION = '<meta name="gobai-version" content=""';

/**
 * Vrai si le chemin demandé est une vue de l'application : ni l'API, ni un fichier.
 * Chaque vue a une adresse (cahier des charges, 4.1) : toutes rendent la même page.
 */
export function estUneVue(chemin: string): boolean {
  if (chemin === '/api' || chemin.startsWith('/api/')) return false;   // l'API répond elle-même, erreurs comprises
  return extname(chemin) === '';                                       // un fichier absent (logo.png, sitemap.xml) reste une erreur 404
}

/** Version du site : le commit déployé par Render, sinon l'empreinte de la page compilée. */
export function calculerVersion(commit: string, html: string): string {
  if (commit) return commit.slice(0, 12);                                      // douze caractères suffisent à distinguer deux déploiements
  return createHash('sha256').update(html).digest('hex').slice(0, 12);         // hors de Render : la version suit le contenu de la page
}

/** Inscrit la version dans la page : le frontend la compare à celle du flux « direct » (ENF-23). */
export function inscrireVersion(html: string, version: string): string {
  return html.replace(BALISE_VERSION, `<meta name="gobai-version" content="${version}"`);   // sans la balise, la page reste telle quelle
}
