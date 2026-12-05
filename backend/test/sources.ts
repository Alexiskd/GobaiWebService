import { createServer } from 'node:http';                     // fausses sources, servies en local
import type { AddressInfo } from 'node:net';                  // port choisi par le système
import { catalogue } from '../src/astres/catalogue/catalogue';   // astres que le serveur demandera

/** GM du Soleil, en km³/s², tel que Horizons le compte. */
const GM_SOLEIL = 132_712_440_041.279_42;

/** Astres absents du vrai listing USGS : Éris, Hauméa et Makémaké n'y ont pas de taille. */
export const SANS_TAILLE = ['eris', 'haumea', 'makemake'];

/** Fausses sources démarrées : leur adresse et de quoi les arrêter. */
export interface Sources {
  url: string;                    // adresse locale, sans barre finale
  arreter(): Promise<void>;       // ferme le serveur
}

/** Réponse Horizons d'une orbite presque circulaire, au jour julien demandé : chaque parent pèse 1 000, chaque astre 1. */
function horizons(centre: string, jour: string): string {
  const soleil = centre === '500@10';                         // orbite autour du Soleil
  const colonnes = 'JDTDB, Calendar Date (TDB), EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR,';   // mêmes noms que Horizons
  const valeurs = `${jour}, A.D. 2026-Dec-05 00:00:00.0000, 0.01, 0, 1, 2, 3, 0, ${360 / 86_400}, 10, 0, ${soleil ? 1e8 : 1e5}, 0, 86400,`; // un tour par jour
  const kgm = soleil ? GM_SOLEIL + 1000 : 1001;               // GM du parent plus celui de l'astre
  return JSON.stringify({ result: [`Keplerian GM    : ${kgm} km^3/s^2`, colonnes, '*****', '$$SOE', valeurs, '$$EOE'].join('\n') }); // enveloppe JSON
}

/** Listing USGS : une sphère de 1 000 km pour chaque astre du catalogue, sauf ceux que le vrai listing ignore ; CesiumJS dessine mal un astre d'un kilomètre. */
function usgs(): string {
  const lignes = catalogue.filter(({ id }) => !SANS_TAILLE.includes(id)).map(({ naif, noms }) => `${naif},${noms.en},1000000,1000000,1000000,1000000,Direct,,`); // une ligne par astre, en mètres
  return ['Naif_id,Body,IAU2015_Mean,IAU2015_Semimajor,IAU2015_Axisb,IAU2015_Semiminor,rotation,origin_long_name,origin_lon_pos', ...lignes].join('\n'); // en-tête du vrai listing
}

/** Démarre de fausses sources Horizons (/horizons.api) et USGS (/usgs.csv), pour que les tests ne dépendent pas du réseau. */
export function lancerSources(): Promise<Sources> {
  const serveur = createServer((requete, reponse) => {        // une réponse par requête
    const adresse = new URL(requete.url ?? '/', 'http://local');   // chemin et paramètres
    const sans = (nom: string) => (adresse.searchParams.get(nom) ?? '').replaceAll("'", '');   // valeur sans apostrophes
    if (adresse.pathname === '/horizons.api') reponse.end(horizons(sans('CENTER'), sans('TLIST')));   // éléments demandés
    else if (adresse.pathname === '/usgs.csv') reponse.end(usgs());   // table des tailles
    else reponse.writeHead(404).end();                        // toute autre adresse
  });
  return new Promise((resoudre) => {   // résolue quand le serveur écoute
    serveur.listen(0, '127.0.0.1', () => {   // port libre choisi par le système
      const { port } = serveur.address() as AddressInfo;      // port obtenu
      resoudre({ url: `http://127.0.0.1:${port}`, arreter: () => new Promise((fin) => serveur.close(() => fin())) }); // adresse et arrêt
    });
  });
}
