import type { Ombre } from '../contrat/cartes';                         // forme servie
import { paquetDe } from './paquets/paquets';                           // premiers niveaux embarqués dans le projet (EF-313)

/**
 * Ombre de la Terre (EF-310, EF-311) : CesiumJS dessine le jour et la nuit, et sur la face de nuit les lumières des villes ;
 * des nuages fixes couvrent le globe. Tous trois s'effacent ensemble de 13 600 à 3 600 km d'altitude, le fondu de l'éclairage
 * de CesiumJS (de π à π/2 fois le rayon depuis le centre) : de près, la carte reste lisible de jour comme de nuit.
 */
const TERRE: Ombre = {
  disparition: [13_600_000, 3_600_000],                                 // ombre entière au-dessus de 13 600 km, effacée sous 3 600 km
  lumieres: {   // lumières de la nuit (V4)
    nom: 'NASA Black Marble 2016 – GIBS',                               // nom de la source
    tuiles: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',   // la Terre de nuit vue par VIIRS, ouverte et sans clé
    niveaux: [0, 8],                                                    // le niveau 8, le dernier servi, suffit : l'ombre s'efface avant
    paquet: paquetDe('black-marble'),                                   // premiers niveaux servis par le site (EF-313)
    credit: "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS).",   // remerciement demandé par GIBS
    lien: 'https://nasa-gibs.github.io/gibs-api-docs/',                 // page du service
  },
  nuages: {   // nuages fixes : pas de nuages en temps réel (chapitre 13)
    nom: 'Natural Earth III – Clouds',                                  // nom de la source : la carte « Fair weather », peu de nuages sur les terres
    image: '/textures/nuages.webp',                                     // image du monde entier, importée dans le projet (8.1) : 2 048 × 1 024 pixels, en gris
    credit: 'Natural Earth III clouds by Tom Patterson, www.shadedrelief.com (public domain), from the NASA Blue Marble cloud map',   // la source ne demande rien : elle est citée
    lien: 'https://www.shadedrelief.com/natural3/pages/clouds.html',    // page de la source
  },
};

/**
 * Ombre servie avec un astre : celle de la Terre seule (5.3). Le globe des autres astres solides garde la nuit de sa sphère three.js,
 * entière et noire à toute altitude (EF-409).
 */
export function ombreDe(id: string): Ombre | null {
  return id === 'terre' ? TERRE : null;                                 // ni fondu, ni lumières, ni nuages ailleurs
}
