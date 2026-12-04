import type { Couche } from '../contrat/cartes';   // forme d'une couche servie

/**
 * Sentinel-2 cloudless de 2016, par EOX : l'imagerie du monde entier (EF-302). Seule l'année 2016 est sous licence
 * CC BY 4.0 ; les années suivantes interdisent l'usage commercial. Pas de clé : le service d'EOX est ouvert.
 */
const SENTINEL_2: Couche = {
  id: 'sentinel-2-2016',                                                                       // identifiant stable
  nom: 'Sentinel-2 cloudless 2016',                                                            // nom de la source
  tuiles: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',  // couche « s2cloudless_3857 » du WMTS d'EOX, grille Web Mercator « g »
  niveaux: [0, 14],                                                                            // 10 m par pixel au niveau 14 : au-delà, EOX ne fait qu'agrandir ses tuiles
  credit: 'Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)', // texte exigé par EOX
  lien: 'https://s2maps.eu',                                                                   // page de la source, citée dans l'attribution
};

/** Couches de chaque astre, la première étant le fond par défaut (EF-204). Les autres astres solides reçoivent les leurs au lot 5. */
const COUCHES: Readonly<Record<string, readonly Couche[]>> = {
  terre: [SENTINEL_2],                                                                         // une seule couche pour commencer
};

/** Couches servies pour un astre, dans l'ordre ; aucune pour un astre sans carte. */
export function couchesDe(id: string): Couche[] {
  return [...(COUCHES[id] ?? [])];                                                             // copie : le listing servi ne touche jamais la table
}
