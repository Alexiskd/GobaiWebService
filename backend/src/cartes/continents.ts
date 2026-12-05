import type { Continents } from '../contrat/cartes';                    // forme servie

/**
 * Noms des continents de la Terre (EF-312), au centre de surface du plus grand polygone de chacun dans Natural Earth
 * (ne_110m_geography_regions_polys), arrondi au dixième de degré. « Océanie » nomme le continent que Natural Earth appelle
 * « continent australien ». Montrés de loin, ils s'effacent de 3 000 à 1 500 km d'altitude, avant les littoraux.
 */
const TERRE: Continents = {
  lieux: [   // un lieu par continent, dans l'ordre alphabétique français
    { noms: { fr: 'Afrique', en: 'Africa' }, longitude: 17.7, latitude: 7.4 },                    // Afrique
    { noms: { fr: 'Amérique du Nord', en: 'North America' }, longitude: -101.2, latitude: 49.2 }, // Amérique du Nord
    { noms: { fr: 'Amérique du Sud', en: 'South America' }, longitude: -60.3, latitude: -13.7 },  // Amérique du Sud
    { noms: { fr: 'Antarctique', en: 'Antarctica' }, longitude: 82.7, latitude: -84.7 },          // Antarctique
    { noms: { fr: 'Asie', en: 'Asia' }, longitude: 87, latitude: 41.5 },                           // Asie
    { noms: { fr: 'Europe', en: 'Europe' }, longitude: 26.8, latitude: 54.7 },                     // Europe
    { noms: { fr: 'Océanie', en: 'Oceania' }, longitude: 134.3, latitude: -25.5 },                // Océanie
  ],
  disparition: [3_000_000, 1_500_000],                                  // entiers au-dessus de 3 000 km, effacés sous 1 500 km
  nom: 'Natural Earth',                                                 // nom de la source
  credit: 'Made with Natural Earth.',                                   // mention demandée par Natural Earth
  lien: 'https://www.naturalearthdata.com',                             // page de la source
};

/** Noms des continents servis avec un astre : la Terre seule ; les régions des autres astres viendront au lot 5 (EF-408). */
export function continentsDe(id: string): Continents | null {
  return id === 'terre' ? TERRE : null;                                 // aucun nom ailleurs
}
