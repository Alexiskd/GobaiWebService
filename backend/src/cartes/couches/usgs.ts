import type { Couche, Source } from '../../contrat/cartes';                 // formes servies
import { imagerie, NEUTRE } from './trek';                                // couche d'imagerie et réglage neutre

/** Une mosaïque des cartes planétaires de l'USGS, servie par son WMS en longitude et latitude. */
interface MosaiqueUsgs {
  id: string;                     // identifiant stable de la source
  nom: string;                    // nom affiché de la source
  carte: string;                  // nom de la carte de l'astre chez l'USGS : « mimas »
  couche: string;                 // couche WMS de la mosaïque
  dernier: number;                // dernier niveau demandé, au plus près de la finesse de la mosaïque
  equipes: string;                // mission et équipes à citer
}

/**
 * Source d'une mosaïque d'un satellite de Saturne chez l'USGS : chaque tuile de la grille géographique est une image de 256 pixels
 * du WMS, son cadre en degrés rempli par CesiumJS. Ouvert, sans clé, et lisible depuis le site (CORS).
 */
function usgs({ id, nom, carte, couche, dernier, equipes }: MosaiqueUsgs): Source {
  return {   // source servie
    id,                                                         // identifiant stable
    nom,                                                        // nom de la source
    grille: 'geographique',                                     // longitude et latitude à pas égaux
    tuiles: `https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/saturn/${carte}_simp_cyl.map&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${couche}&STYLES=&SRS=EPSG:4326&BBOX={westDegrees},{southDegrees},{eastDegrees},{northDegrees}&WIDTH=256&HEIGHT=256&FORMAT=image/jpeg`,   // WMS de l'USGS, cadre de la tuile en degrés
    bord: null,                                                 // aucune image du bord
    debit: null,                                                // une tuile par image
    blanc: false,                                               // le blanc est une surface claire
    niveaux: [0, dernier],                                      // au-delà, CesiumJS agrandit le dernier niveau
    emprise: null,                                              // l'astre entier
    marges: [0, 0],                                             // sans contour, sans bande
    couleurs: NEUTRE,                                           // telle qu'elle est publiée
    teinte: null,                                               // ses propres couleurs
    poles: null,                                                // jusqu'aux pôles
    mer: null,                                                  // une image
    paquet: null,                                               // toutes ses tuiles chez l'USGS
    credit: `${equipes} · USGS Astrogeology Science Center`,    // équipes de la mission, puis le service
    lien: 'https://planetarymaps.usgs.gov/',                    // cartes planétaires de l'USGS
  };
}

/**
 * Fonds de carte des satellites de Saturne que NASA Trek ne publie pas (EF-407) : Mimas, Téthys, Dioné, Rhéa et Japet, dans les
 * mosaïques de Cassini (et de Voyager) que l'USGS sert, celles d'où viennent les mosaïques de Trek. Le dernier niveau suit leur finesse.
 */
export const couchesUsgs: Readonly<Record<string, readonly Couche[]>> = {
  mimas: imagerie(usgs({ id: 'cassini-iss-mimas', nom: 'Cassini ISS – Mosaïque globale', carte: 'mimas', couche: 'CASSINI_MIMAS_MOSAIC', dernier: 4, equipes: 'NASA/JPL/Space Science Institute – Cassini ISS' })),   // 250 m par pixel
  tethys: imagerie(usgs({ id: 'cassini-iss-tethys', nom: 'Cassini ISS – Mosaïque globale', carte: 'tethys', couche: 'CASSINI', dernier: 5, equipes: 'NASA/JPL/Space Science Institute – Cassini ISS' })),   // 250 m par pixel
  dione: imagerie(usgs({ id: 'cassini-voyager-dione', nom: 'Cassini ISS et Voyager – Mosaïque globale', carte: 'dione', couche: 'CASSINI_VOYAGER', dernier: 5, equipes: 'NASA/JPL/Space Science Institute – Cassini ISS et Voyager' })),   // 250 m par pixel
  rhea: imagerie(usgs({ id: 'cassini-voyager-rhea', nom: 'Cassini ISS et Voyager – Mosaïque globale', carte: 'rhea', couche: 'CASSINI_VOYAGER', dernier: 5, equipes: 'NASA/JPL/Space Science Institute – Cassini ISS et Voyager' })),   // 417 m par pixel
  japet: imagerie(usgs({ id: 'cassini-voyager-japet', nom: 'Cassini ISS et Voyager – Mosaïque globale', carte: 'iapetus', couche: 'CASSINI_VOYAGER', dernier: 4, equipes: 'NASA/JPL/Space Science Institute – Cassini ISS et Voyager' })),   // 783 m par pixel
};
