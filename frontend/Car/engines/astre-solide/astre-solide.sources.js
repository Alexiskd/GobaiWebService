/**
 * Sources d'imagerie du globe CesiumJS de la Terre : ouvertes, sans clé ni licence payante. Table de données lue par
 * le globe (astre-solide.viewer.js), dans l'ordre d'empilement (la première en dessous). Fonctions pures.
 */

// Emprise de la France métropolitaine et de la Corse [ouest, sud, est, nord] (degrés), celle de la table du serveur.
export const FRANCE_BBOX = [-5.5, 41.2, 9.8, 51.3];
// Emprise de Sentinel-2 cloudless [ouest, sud, est, nord] (degrés) : tout le globe sauf l'Antarctique (sous −70°).
export const SENTINEL2_BBOX = [-180, -70, 180, 85];
// Emprise de NASA GIBS réduite à ce que Sentinel-2 ne couvre pas : l'Antarctique, de −85,05° (fin du Web Mercator) à −70°.
// Avant : GIBS couvrait tout le globe, sous Sentinel-2 (opaque) qui le cachait entièrement ; CesiumJS téléchargeait
// et mélangeait donc une couche invisible sur chaque tuile. Image identique, une couche de moins partout ailleurs.
export const GIBS_BBOX = [-180, -85.0511, 180, -70];

// Déclare et exporte les couches d'imagerie, de la plus basse à la plus haute (début).
export const CESIUM_IMAGERY = Object.freeze([
  // NASA GIBS Blue Marble : seulement là où Sentinel-2 manque (l'Antarctique, au sud de −70°).
  Object.freeze({
    // Identifiant et mention.
    id: 'gibs', credit: 'NASA EOSDIS GIBS — Blue Marble',
    // Tuiles Web Mercator (ligne avant colonne), niveaux 0 à 8.
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
    // Niveau le plus fin et emprise (l'Antarctique seul).
    maximumLevel: 8, bbox: GIBS_BBOX,
  // Fin de GIBS.
  }),
  // Sentinel-2 cloudless 2016 d'EOX (CC BY 4.0) : le monde au nord de −70°, niveaux 0 à 14.
  Object.freeze({
    // Identifiant et mention.
    id: 'sentinel2', credit: 'Sentinel-2 cloudless — s2maps.eu par EOX IT Services GmbH (données Copernicus Sentinel modifiées 2016), CC BY 4.0',
    // Tuiles Web Mercator (ligne avant colonne).
    url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
    // Niveau le plus fin et emprise (au sud de −70°, les tuiles sont vides).
    maximumLevel: 14, bbox: SENTINEL2_BBOX,
  // Fin de Sentinel-2.
  }),
  // Orthophotos IGN (Licence Ouverte 2.0) : la France, affichées de près seulement (niveau de terrain 10 et plus).
  Object.freeze({
    // Identifiant et mention.
    id: 'ign', credit: 'Orthophotos © IGN — Géoplateforme (Licence Ouverte 2.0)',
    // Requête WMTS de la Géoplateforme, jeu de tuiles PM (Web Mercator).
    url: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    // Niveau le plus fin, emprise, et niveau de terrain à partir duquel la couche s'affiche.
    maximumLevel: 19, bbox: FRANCE_BBOX, minimumTerrainLevel: 10,
  // Fin de l'IGN.
  }),
// Fin des couches.
]);

/** Mentions de toutes les couches, sans doublon, séparées par un point médian. */
// Déclare et exporte imageryCredits : la table des couches.
export const imageryCredits = (layers = CESIUM_IMAGERY) => [...new Set(layers.map((l) => l.credit))].join(' · ');

/**
 * Couches qui couvrent un point à un niveau de terrain donné, de la plus basse à la plus haute (emprise et niveau
 * minimal de chaque couche). Sert à vérifier qu'une tuile ne mélange que les couches utiles. Fonction pure.
 */
// Déclare et exporte layersAt : longitude, latitude (degrés), niveau de terrain et table des couches (début).
export function layersAt(lon, lat, level, layers = CESIUM_IMAGERY) {
  // Couches gardées : point dans l'emprise (ou sans emprise) et niveau atteint.
  return layers.filter((l) => {
    // Emprise de la couche (le globe entier sans emprise).
    const [w, s, e, n] = l.bbox ?? [-180, -90, 180, 90];
    // Dans l'emprise, et au niveau minimal ou au-delà.
    return lon >= w && lon <= e && lat >= s && lat <= n && level >= (l.minimumTerrainLevel ?? 0);
  // Fin du filtre, identifiants seuls.
  }).map((l) => l.id);
// Fin de layersAt.
}
