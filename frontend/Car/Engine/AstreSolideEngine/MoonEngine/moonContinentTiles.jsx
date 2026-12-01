/**
 * Noms des continents de la Lune, écrits à plat sur son globe par le même moteur que ceux de la Terre
 * (LabelTileSource, MapEngine/earth/labelTiles.jsx) : des tuiles transparentes où chaque nom est posé dans les
 * limites de son continent, à la plus grande taille qui y tient, au même endroit et à la même taille à tous les
 * niveaux. Les limites viennent de la même grille que les bords tracés (moonCountries.continentAt) : un nom ne
 * dépasse donc jamais du bord de son continent.
 */
// Moteur des noms à plat (le même que pour la Terre).
import { LabelTileSource } from '../MapEngine/earth/labelTiles.jsx';
// Masque d'une région connue par une fonction d'appartenance.
import { RegionMask } from '../MapEngine/earth/landMask.jsx';
// Continents de la Lune et continent d'un point.
import { MOON_CONTINENTS, continentAt } from './moonCountries.jsx';

/** Dernier niveau de tuile où les continents de la Lune sont écrits (plus près, les pays prennent le relais). */
export const MOON_CONTINENT_MAX_ZOOM = 3;

/** Continents de la Lune au format du moteur : nom, et point visé par le nom (choisi à la main dans le continent). */
export const moonContinentNames = () => MOON_CONTINENTS.map((c) => ({ id: c.id, text: c.name, native: null, lon: c.label[0], lat: c.label[1], anchor: true }));

/** Masque de chaque continent de la Lune : les points que la grille des continents lui attribue. */
export function moonContinentMasks() {
  const out = {};
  for (const c of MOON_CONTINENTS) out[c.id] = new RegionMask((lon, lat) => continentAt(lon, lat) === c.id);
  return out;
// Fin de moonContinentMasks.
}

/**
 * Source de tuiles des noms de continents de la Lune (options du moteur en plus, pour les tests : makeCanvas). Elle
 * va un niveau plus loin que les noms : ses tuiles du dernier niveau sont vides, et c'est elles que le globe agrandit
 * quand on s'approche encore (sinon les noms du niveau 3 resteraient étirés sur le sol).
 */
export function createMoonContinentTiles(options = {}) {
  return new LabelTileSource({ continents: moonContinentNames(), land: moonContinentMasks(), continentMaxZoom: MOON_CONTINENT_MAX_ZOOM, maxZoom: MOON_CONTINENT_MAX_ZOOM + 1, ...options });
// Fin de createMoonContinentTiles.
}
