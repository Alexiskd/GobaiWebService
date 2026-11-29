/**
 * Profils de tuiles du globe CesiumJS, astre par astre (plan de refonte, étape 4). Un moteur réglé par une table :
 * chaque astre solide a sa finesse de tuiles (erreur d'écran tolérée, en pixels) et sa mémoire de tuiles, sur
 * ordinateur et sur chaque gamme de téléphone (PerfEngine/deviceTier.jsx), et dit si le fond des océans est en relief.
 *
 * La finesse suit la donnée : un astre dont les images et le relief s'arrêtent tôt (Vénus : niveau 5) n'a pas besoin
 * d'une finesse d'ordinateur, CesiumJS agrandirait des tuiles déjà au bout de leur définition. Les niveaux les plus fins
 * des images et du relief restent ceux des sources (imageryOptions, solidRelief) : CesiumJS ne demande rien au-delà.
 */

/**
 * Profils. sse : erreur d'écran au repos (ordinateur, puis téléphone par gamme) ; cache : tuiles gardées en mémoire ;
 * oceanFloor : fond des océans en relief (Terre : bathymétrie des tuiles AWS, GEBCO / ETOPO).
 *
 * Qualité relevée (nov. 2026) : erreur d'écran plus basse partout (tuiles plus fines chargées plus tôt) et mémoire
 * plus grande (moins de tuiles rechargées). Astres solides autres que la Terre (Lune, Mars, Mercure, Vénus, satellites
 * à carte) : sous un pixel et demi sur ordinateur. Vénus suit désormais les autres astres : ses tuiles Venus Trek se
 * voient de près, l'atmosphère s'effaçant au zoom (AtmosphereEngine, atmosphereZoomFade).
 */
// Déclare et exporte les profils (début).
export const TILE_PROFILES = Object.freeze({
  earth: { sse: { desktop: 1.5, high: 2.5, mid: 3.5, low: 5 }, cache: { desktop: 600, high: 220, mid: 130, low: 70 }, oceanFloor: true },
  moon: { sse: { desktop: 1.25, high: 2, mid: 3, low: 4 }, cache: { desktop: 500, high: 200, mid: 120, low: 70 }, oceanFloor: false },
  mars: { sse: { desktop: 1.25, high: 2, mid: 3, low: 4 }, cache: { desktop: 400, high: 160, mid: 100, low: 60 }, oceanFloor: false },
  mercury: { sse: { desktop: 1.25, high: 2, mid: 3, low: 4 }, cache: { desktop: 300, high: 140, mid: 90, low: 60 }, oceanFloor: false },
  venus: { sse: { desktop: 1.25, high: 2, mid: 3, low: 4 }, cache: { desktop: 300, high: 140, mid: 90, low: 60 }, oceanFloor: false },
  // Autres astres solides (satellites naturels à carte : Io, Europe, Titan…).
  solid: { sse: { desktop: 1.25, high: 2, mid: 3, low: 4 }, cache: { desktop: 250, high: 120, mid: 80, low: 50 }, oceanFloor: false },
// Fin des profils.
});

/** Profil d'un astre (profil générique des astres solides pour un astre sans profil propre). */
// Déclare et exporte tileProfile : l'identifiant de l'astre.
export const tileProfile = (bodyId) => TILE_PROFILES[bodyId] ?? TILE_PROFILES.solid;

/** Clé de l'appareil dans un profil : « desktop », ou la gamme du téléphone. */
// deviceKey : écran tactile et gamme.
const deviceKey = (touch, tier) => (touch ? (['high', 'mid', 'low'].includes(tier) ? tier : 'high') : 'desktop');

/** Erreur d'écran tolérée (pixels) : celle du profil au repos, + 1,5 en mouvement (moins de tuiles pendant le geste). */
// Déclare et exporte profileScreenError (début).
export function profileScreenError({ bodyId = 'earth', moving = false, touch = false, tier = 'high' } = {}) {
  // Repos selon l'astre et l'appareil, plus le surcoût du mouvement.
  return tileProfile(bodyId).sse[deviceKey(touch, tier)] + (moving ? 1.5 : 0);
// Fin de profileScreenError.
}

/** Mémoire des tuiles et préchargement (voisines sur ordinateur seulement, ancêtres partout). */
// Déclare et exporte profileCacheOptions (début).
export function profileCacheOptions({ bodyId = 'earth', touch = false, tier = 'high' } = {}) {
  // Réglages du globe.
  return { tileCacheSize: tileProfile(bodyId).cache[deviceKey(touch, tier)], preloadSiblings: !touch, preloadAncestors: true };
// Fin de profileCacheOptions.
}

/**
 * Échelle des tracés et des noms dessinés dans les tuiles des rues, pour qu'ils gardent à l'écran la taille prévue
 * (pixels CSS) : CesiumJS affiche un texel de tuile sur environ 0,75 × sse pixels rendus, et rend
 * devicePixelRatio × resolutionScale pixels par pixel CSS. Un texel agrandi (téléphone : sse 3, densité réduite)
 * épaissit d'autant les routes et les noms : on les dessine plus fins dans la tuile. Bornée entre 0,35 et 1, par
 * pas de 0,05 (les tuiles déjà dessinées restent valables).
 */
export function roadDisplayScale({ sse = 2, deviceRatio = 1, resolutionScale = 1 } = {}) {
  // Pixels rendus par pixel CSS (au moins 0,25).
  const rendered = Math.max(0.25, (deviceRatio > 0 ? deviceRatio : 1) * (resolutionScale > 0 ? resolutionScale : 1));
  // Pixels CSS par texel de tuile.
  const cssPerTexel = (0.75 * Math.max(1, sse)) / rendered;
  // Inverse, borné et arrondi au pas de 0,05.
  return Math.round(Math.max(0.35, Math.min(1, 1 / cssPerTexel)) * 20) / 20;
}
