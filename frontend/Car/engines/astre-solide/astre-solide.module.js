/**
 * Engine astre-solide : les astres solides (la Terre, la Lune, Mars, Mercure, les satellites à carte) sont dessinés
 * par un globe CesiumJS, le reste du système solaire reste en three.js. Un seul globe à la fois : celui de l'astre
 * solide ciblé (la Terre si la cible n'est pas un astre solide à carte), recréé quand cet astre change.
 *
 * Deux régimes, le même pour chaque astre :
 *  - superposition (`overlayFrame`, `drawOverlay`) : three.js a la main ; à chaque image, la caméra du globe suit
 *    celle de three.js, l'astre de three.js est caché, et le globe le dessine par-dessus la scène ;
 *  - de près (`enter` … `leave`) : sous 3,14 rayons de l'astre ciblé (20 000 km pour la Terre), le globe prend la
 *    main ; la scène three.js est mise en attente (`engine.cesiumHold`) et redessine seulement l'espace derrière le
 *    globe (`drawBackdrop`). Au-delà de 4,71 rayons, retour à three.js.
 *
 * Le moteur three.js fournit : `solidGlobeTarget()` (astre visé), `solidBodyView(id)` (vue de la caméra et direction
 * du Soleil dans le repère des tuiles de l'astre), `solidImagery(id)` (fond de carte de l'app pour l'astre),
 * `renderCesiumBackdrop(...)` (espace derrière le globe) et `goToSite(...)` (retour à three.js).
 */

// Importe les règles du passage.
import { RETURN_KM, altitudeKm, zoomFade, lonLatOf, rearm, scaledKm, shouldEnter, shouldExit, reliefRamp } from './astre-solide.handoff.js';
// Importe la création du globe.
import { cesiumResolutionScale, createSolidViewer, globeFrameRate, restResolutionScale } from './astre-solide.viewer.js';
// Importe la durée visée d'une image de l'app (profil de l'appareil, économie d'énergie).
import { targetFrameMs } from '../../Engine/AstreSolideEngine/PerfEngine/powerSaver.jsx';
// Importe le fournisseur d'images qui lit le fond de carte de l'app.
import { tileSourceImageryProvider } from './astre-solide.imagery.js';
// Importe la caméra du globe pilotée par les commandes de three.js (navball, zoom, verrous).
import { CesiumCamera } from './astre-solide.camera.js';
// Importe l'effacement de l'ancre du lien de vue.
import { setViewHash } from './astre-solide.view-link.js';
// Importe le relief en volume de la Terre (AWS Terrain Tiles) et celui des autres astres solides (tuiles Terrarium du serveur).
import { createBodyTerrainProvider, createTerrainProvider } from './astre-solide.terrain.js';
// Importe les mesures du globe pour render-quality.
import { GlobeMetrics } from './astre-solide.metrics.js';
// Importe le chargeur partagé du relief (ses compteurs : tuiles lues dans le Worker ou sur le fil principal).
import { terrainLoader } from './astre-solide.terrain-loader.js';
// Importe le tangage de la vue 3/4, les réglages de l'ombre, la vue three.js traduite et le passage des repères.
// Importe les paramètres de l'astre redessinés sur le globe (rues, frontières, noms, lieux et pays de la Lune).
import { GlobeOverlays } from './astre-solide.overlays.js';
// Calque 3D du métro de Paris (tunnels, stations, rames qui roulent) : Terre seulement.
import { MetroLayer } from '../metro/metro.layer.js';
// Ombre, lumières de la nuit et nuages de la Terre, dessinés par CesiumJS.
import { EarthSky, earthShade } from './astre-solide.terre.js';
import { RouteLayer } from '../metro/route.layer.js';
// Importe les profils de tuiles par astre (fond des océans en relief).
import { layerFadeAlpha, layerGrade, roadDisplayScale, terrainLevelDistance, tileProfile } from './astre-solide.tiles.js';
import { centeredCameraLonLat, cesiumShade, fadeProgress, globeCacheOptions, globeScreenError, isFixedView, pitchForTilt, skyVisible, threeViewToCesium, tilesLocalToEcef } from './astre-solide.camera-math.js';

// Règle CSS : globe de près, les repères HTML de la scène three.js (noms, carte de ville, position) sont masqués.
const HIDE_LABELS_CSS = '[data-astre-solide="on"] > .l, [data-astre-solide="on"] > .city-card { display: none !important; }';

// hideLabelsRule : ajoute la règle une seule fois à la page (début).
function hideLabelsRule() {
  // Déjà présente : rien.
  if (document.querySelector('style[data-astre-solide]')) return;
  // Nouvelle feuille de style.
  const style = document.createElement('style');
  // Sa marque et sa règle.
  style.dataset.astreSolide = ''; style.textContent = HIDE_LABELS_CSS;
  // Ajoutée à l'en-tête.
  document.head.appendChild(style);
// Fin de hideLabelsRule.
}

// Déclare et exporte la classe AstreSolideGlobe (début).
export class AstreSolideGlobe {
  /** @param {object} engine le moteur three.js (SolarEngine) */
  // Constructeur : le moteur.
  constructor(engine) {
    // Garde le moteur.
    this.engine = engine;
    // Astre du globe ({ id, name, radiusKm, airless }) : pas encore choisi.
    this.body = null;
    // De près ou non, passage armé, superposition en cours.
    this.active = false; this.armed = true; this.overlayOn = false;
    // Globe, bibliothèque, ellipsoïde et caméra : pas encore créés.
    this.viewer = null; this.Cesium = null; this.ellipsoid = null; this.camera = null;
    // Conteneur du globe : pas encore créé.
    this.container = null;
    // Création en cours, échec définitif (CesiumJS indisponible), clé du fond de carte posé.
    this.pending = null; this.failed = false; this.imageryKey = null;
  // Fin du constructeur.
  }

  /** Identifiant de l'astre du globe, ou null. */
  // bodyId : l'identifiant de l'astre.
  get bodyId() { return this.body?.id ?? null; }

  // ------------------------------------------------------------ astre visé

  /**
   * Astre visé par le globe (moteur : solidGlobeTarget). S'il change, le globe de l'ancien astre est détruit (un
   * globe CesiumJS a un seul ellipsoïde) ; celui du nouvel astre est créé à la prochaine image.
   */
  // setTarget : l'astre { id, name, radiusKm, airless } (début).
  setTarget(body) {
    // Même astre, ou aucun : rien.
    if (!body || body.id === this.bodyId) return;
    // De près sur l'ancien astre : retour à three.js d'abord.
    if (this.active) this.leave();
    // Superposition coupée, globe détruit.
    this.hideOverlay(); this.destroyViewer();
    // Nouvel astre, passage réarmé.
    this.body = body; this.armed = true;
  // Fin de setTarget.
  }

  /**
   * Crée le globe de l'astre visé une seule fois (CesiumJS n'est téléchargé qu'à la première). Renvoie vrai quand il
   * est prêt, faux en cas d'échec (three.js garde alors l'astre) ou si l'astre visé a changé entre-temps.
   */
  // ensureViewer, asynchrone : le globe (début).
  async ensureViewer() {
    // Déjà prêt : vrai.
    if (this.viewer) return true;
    // Échec précédent ou pas d'astre : faux, sans réessayer.
    if (this.failed || !this.body) return false;
    // Création déjà en cours : on l'attend.
    if (this.pending) return this.pending;
    // Astre de cette création.
    const body = this.body;
    // Création (début).
    this.pending = (async () => {
      // Nouveau conteneur.
      const div = document.createElement('div');
      // Plein cadre, au-dessus du canevas, masqué pour l'instant. Il laisse passer les gestes : la souris, le doigt et
      // la molette arrivent au canevas three.js, dont les commandes pilotent la caméra du globe (même déplacement).
      div.style.cssText = 'position:absolute;inset:0;display:none;pointer-events:none;';
      // Son nom et son astre.
      div.dataset.engine = 'astre-solide'; div.dataset.body = body.id;
      // Posé juste après le canevas three.js, à la même place.
      this.engine.canvas.after(div);
      // Essai (début).
      try {
        // Globe, bibliothèque et ellipsoïde de l'astre.
        const made = await createSolidViewer(div, body);
        // L'astre visé a changé pendant la création : ce globe ne sert plus.
        if (this.body !== body || this.engine.stopped) { made.viewer.destroy(); div.remove(); return false; }
        // Gardés.
        ({ viewer: this.viewer, Cesium: this.Cesium, ellipsoid: this.ellipsoid } = made); this.container = div;
        // Le globe doit porter l'ellipsoïde de l'astre (sinon ses tuiles ne se poseraient pas au bon endroit) :
        // sinon, il est détruit et la création est considérée comme un échec (three.js garde l'astre).
        if (this.viewer.scene.globe.ellipsoid !== this.ellipsoid) {
          this.viewer.destroy(); div.remove();
          this.viewer = null; this.container = null; this.Cesium = null; this.ellipsoid = null;
          this.failed = true; this.armed = false;
          return false;
        }
      // Échec (CesiumJS indisponible) : three.js garde les astres, plus d'essai.
      } catch { this.failed = true; this.armed = false; div.remove(); return false; }
      // Caméra pilotée par les commandes de three.js, réglée sur le rayon de l'astre.
      this.camera = new CesiumCamera({ viewer: this.viewer, Cesium: this.Cesium, engine: this.engine, body });
      // Mesures du globe pour render-quality (aucun affichage) : fenêtre ouverte maintenant.
      this.metrics = new GlobeMetrics(performance.now());
      // Début de chaque image du globe : instant gardé pour mesurer son temps de dessin.
      this.viewer.scene.preRender.addEventListener(() => { this.renderStart = performance.now(); });
      // Fin de chaque image du globe (écouteur posé avant celui du fond three.js : le fond n'est pas compté).
      this.viewer.scene.postRender.addEventListener(() => this.onGlobeRendered());
      // File de tuiles de CesiumJS : sa taille à chaque changement.
      this.viewer.scene.globe.tileLoadProgressEvent.addEventListener((n) => this.metrics?.onQueue(n));
      // Relief posé dès la création (avant la première image) : pas de changement de fournisseur pendant le zoom.
      this.syncTerrain();
      // Paramètres de l'astre de la scène three.js, redessinés sur le globe (voir astre-solide.overlays.js).
      this.overlays = new GlobeOverlays({ Cesium: this.Cesium, viewer: this.viewer, engine: this.engine, body, ellipsoid: this.ellipsoid });
      // Métro, RER et Transilien : lignes de l'itinéraire en transports seulement, rames en 3D (metro.layer.js).
      this.metro = body.id === 'earth' ? new MetroLayer({ Cesium: this.Cesium, viewer: this.viewer, ellipsoid: this.ellipsoid, load: () => import('../../Computing/api/position.jsx').then((m) => m.fetchMetroNetwork()) }) : null;
      // Terre : ombre, lumières de la nuit et nuages sur le globe (seule l'atmosphère reste dans three.js).
      this.earthSky = body.id === 'earth' ? new EarthSky({ Cesium: this.Cesium, viewer: this.viewer, ellipsoid: this.ellipsoid, touch: Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches) }) : null;
      // Tracé de l'itinéraire de la barre d'itinéraire (Terre seulement).
      this.route = body.id === 'earth' ? new RouteLayer({ Cesium: this.Cesium, viewer: this.viewer, ellipsoid: this.ellipsoid }) : null;
      // À chaque mouvement : verrou du nord, HUD, et retour à la scène three.js si la caméra s'éloigne.
      this.viewer.camera.changed.addEventListener(() => this.onCameraChange());
      // Sensibilité du changement de caméra : 1 % (assez pour suivre le zoom).
      this.viewer.camera.percentageChanged = 0.01;
      // Écran tactile (téléphone, tablette) : tuiles un peu moins fines au repos.
      this.touch = Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches);
      // Gamme de l'appareil (profil de rendu du moteur three.js) : moins de tuiles sur un téléphone modeste.
      this.tier = this.engine?.basePower?.tier || 'high';
      // Mémoire des tuiles déjà vues et préchargement des voisines, selon l'appareil (voir globeCacheOptions).
      Object.assign(this.viewer.scene.globe, globeCacheOptions({ touch: this.touch, tier: this.tier, bodyId: body.id }));
      // Finesse des tuiles au repos.
      this.setMoving(false);
      // En mouvement : tuiles plus grossières (moins de tuiles chargées et dessinées) ; à l'arrêt : finesse normale.
      this.viewer.camera.moveStart.addEventListener(() => this.setMoving(true));
      // À l'arrêt : finesse normale.
      this.viewer.camera.moveEnd.addEventListener(() => this.setMoving(false));
      // Après chaque image du globe de près : la scène three.js redessine l'espace derrière, vue de la même caméra.
      this.viewer.scene.postRender.addEventListener(() => this.drawBackdrop());
      // Avant chaque image du globe de près : heure de l'app, fondu de l'ombre, Soleil et rotation automatique.
      this.viewer.scene.preUpdate.addEventListener(() => this.tick());
      // Fond de carte à poser au prochain réglage, ombre à régler.
      this.imageryKey = null; this.shadeApplied = undefined;
      // Prêt.
      return true;
    // Fin de la création.
    })();
    // Attend la fin de la création, puis l'oublie.
    try { return await this.pending; } finally { this.pending = null; }
  // Fin de ensureViewer.
  }

  /**
   * Une image du globe vient d'être dessinée : son temps est compté. De près, la scène three.js est en attente
   * (cesiumHold) et ne publie plus rien : c'est alors le globe qui donne ses images et ses mesures à render-quality,
   * deux fois par seconde au plus.
   */
  // onGlobeRendered : fin d'une image du globe (début).
  onGlobeRendered() {
    // Sphère de position : replacée à chaque image dessinée par le globe (de près comme en superposition).
    this.camera?.placeUserMarker();
    // Instant de fin.
    const now = performance.now();
    // Temps de dessin de l'image (0 si son début est inconnu).
    this.metrics?.onRender(this.renderStart != null ? now - this.renderStart : 0);
    // Pas de près, ou pas de service de qualité : la boucle three.js s'en charge.
    const rq = this.engine.renderQuality;
    // Rien à publier ici.
    if (!this.active || !rq) { this.lastGlobeFrame = now; return; }
    // Image du globe comptée comme image de l'application (intervalle depuis la précédente).
    rq.recordFrame(now, this.lastGlobeFrame != null ? now - this.lastGlobeFrame : 0);
    // Gardée pour l'intervalle suivant.
    this.lastGlobeFrame = now;
    // Mesure du globe publiée deux fois par seconde au plus.
    if (now - (this.lastGlobePublish ?? 0) >= 500) { this.lastGlobePublish = now; rq.recordGlobe(this.qualityMetrics(now)); }
  // Fin de onGlobeRendered.
  }

  /** Relevé figé du globe depuis le relevé précédent (voir GlobeMetrics.snapshot) ; null sans globe. */
  // qualityMetrics : la mesure (début).
  qualityMetrics(now = performance.now()) {
    // Sans globe : rien.
    if (!this.viewer || !this.metrics) return null;
    // Relevé : état du globe et compteurs du relief.
    return this.metrics.snapshot(now, { shown: Boolean(this.overlayOn || this.active), active: Boolean(this.active) }, terrainLoader.stats());
  // Fin de qualityMetrics.
  }

  // destroyViewer : détruit le globe de l'astre en cours (début).
  destroyViewer() {
    // Paramètres de l'astre libérés avant le globe.
    this.overlays?.destroy(); this.overlays = null; this.metro?.destroy(); this.metro = null; this.route?.destroy(); this.route = null; this.earthSky?.destroy(); this.earthSky = null; this.everLoaded = false;
    // Globe détruit, s'il existe.
    if (this.viewer && !this.viewer.isDestroyed()) this.viewer.destroy();
    // Conteneur retiré.
    this.container?.remove();
    // Plus de globe.
    this.viewer = null; this.container = null; this.camera = null; this.ellipsoid = null; this.imageryKey = null; this.terrain = null; this.bodyTerrain = null; this.terrainKey = undefined;
    // Mesures du globe oubliées.
    this.metrics = null; this.renderStart = null; this.lastGlobeFrame = null;
  // Fin de destroyViewer.
  }

  // ------------------------------------------------------------ passage de près

  /** À chaque image three.js : passe la main au globe quand la caméra s'approche de l'astre ciblé. */
  // update : l'astre ciblé ou non, la distance de la caméra au centre, la distance visée par le zoom et le rayon
  // (unités de la scène), sa direction.
  update({ focused, dist, distGoal = dist, radius, camLocal }) {
    // Sans astre : rien.
    if (!this.body) return;
    // De près : ni ombre ni pollution lumineuse (fondu terminé).
    if (this.active) { this.zoomFade = 0; return; }
    // Altitude de la caméra, en km de l'astre (gardée pour le relief au zoom, voir syncTerrain).
    const altKm = this.altKm = altitudeKm(dist, radius, this.body.radiusKm);
    // Fondu du zoom : l'ombre et la pollution lumineuse baissent en approchant de l'astre ciblé.
    this.zoomFade = focused ? zoomFade(altKm, this.body.radiusKm) : 1;
    // En création : rien de plus.
    if (this.pending) return;
    // Réarme le passage si la caméra est assez haute.
    this.armed = rearm(this.armed, altKm, this.body.radiusKm);
    // Globe sans tuiles encore dessinées : pas de passage (l'écran resterait vide le temps qu'elles arrivent).
    if (!this.everLoaded) return;
    // Pas de passage : rien.
    if (!shouldEnter({ focused, altKm, armed: this.armed, radiusKm: this.body.radiusKm })) return;
    // Passe la main au globe au même endroit ; le zoom three.js en cours continue dans le globe (même altitude visée).
    this.enter({ ...lonLatOf(camLocal), altKm, goalKm: altitudeKm(distGoal, radius, this.body.radiusKm) });
  // Fin de update.
  }

  /** La cible change : une autre cible que l'astre du globe ramène à la scène three.js. */
  // onFocus : vrai si la nouvelle cible est l'astre du globe.
  onFocus(isBody) { if (this.active && !isBody) this.leave(); }

  // enter, asynchrone : le globe prend la main au-dessus de l'astre (début).
  async enter({ lon, lat, altKm, goalKm }) {
    // Globe pas encore prêt : création (ou attente de celle en cours).
    if (!this.viewer && !(await this.ensureViewer())) return;
    // Moteur détruit entre-temps : rien.
    if (this.engine.stopped) return;
    // Rayon de l'astre (m).
    const radiusM = this.body.radiusKm * 1000;
    // L'astre était déjà dessiné par le globe : sa caméra est au même endroit, on la garde (passage sans saut) ;
    // sinon, caméra du globe au même endroit, vue vers le sol.
    if (!this.overlayOn) {
      // Tangage de la vue (3/4 ou de dessus), et caméra reculée sur son axe de visée : le point regardé reste au centre.
      // Regard vertical si la caméra est fixe à cette altitude (Terre, 10 km ou moins, nord verrouillé).
      const pitch = this.Cesium.Math.toRadians(pitchForTilt(this.engine.tiltOn && !isFixedView(this.body.id, altKm * 1000, this.engine.northLock), altKm * 1000, radiusM));
      const at = centeredCameraLonLat({ lon, lat, altitudeM: altKm * 1000, headingRad: 0, pitchRad: pitch, radiusM });
      this.viewer.camera.setView({ destination: this.Cesium.Cartesian3.fromDegrees(at.lon, at.lat, altKm * 1000, this.ellipsoid), orientation: { heading: 0, pitch, roll: 0 } });
    }
    // Plans proche et lointain d'origine de CesiumJS (la superposition les règle autour de l'astre).
    this.viewer.camera.frustum.near = 1; this.viewer.camera.frustum.far = 5e8;
    // La superposition est finie : le globe a la main.
    this.overlayOn = false; this.engine.cesiumOverlayOn = false; this.overlaySizeKey = null;
    // Globe affiché, repères HTML de la scène three.js masqués.
    this.container.style.display = 'block'; this.container.style.opacity = '1'; this.fadeStart = -Infinity; hideLabelsRule(); this.setLabelsHidden(true);
    // Rendu du globe relancé.
    this.viewer.useDefaultRenderLoop = true;
    // Une image tout de suite.
    this.viewer.scene.requestRender();
    // De près.
    this.active = true;
    // Scène three.js en attente.
    this.engine.cesiumHold = true;
    // De près : la rotation automatique est coupée (elle reprendra au recul si c'est la proximité qui la coupe).
    this.engine.setNearBody?.(true);
    // Horloge de la boucle du globe repartie de maintenant, ombre, Soleil et fond de carte réglés tout de suite.
    this.lastTick = performance.now(); this.shadeApplied = undefined; this.applyShade(); this.syncSun(); this.syncImagery();
    // Espace de la scène three.js dessiné tout de suite derrière le globe (sans attendre la première image du globe).
    this.drawBackdrop();
    // Zoom three.js en cours (altitude visée plus basse) : il continue dans le globe, au même rythme.
    if (goalKm > 0 && goalKm < altKm) this.camera.setAltitudeGoal(goalKm * 1000);
    // HUD : distance, échelle et boussole du globe.
    this.camera.publishHud();
  // Fin de enter.
  }

  // onCameraChange : la caméra du globe a bougé (début).
  onCameraChange() {
    // Pas de près : rien.
    if (!this.active) return;
    // Verrou du nord actif : le nord reste en haut.
    if (this.engine.northLock) this.camera.keepNorth();
    // HUD à jour.
    this.camera.publishHud();
    // Couches d'imagerie à niveau minimal (photos IGN) : opacité selon l'altitude.
    this.syncLayerFade();
    // Retour à la scène three.js si la caméra s'est éloignée.
    this.watchExit();
  // Fin de onCameraChange.
  }

  // watchExit : la caméra du globe a bougé (début).
  watchExit() {
    // Pas de près : rien.
    if (!this.active) return;
    // Position de la caméra du globe.
    const c = this.viewer.camera.positionCartographic;
    // Pas assez haute : rien.
    if (!shouldExit(c.height / 1000, this.body.radiusKm)) return;
    // Retour à la scène three.js au même endroit.
    this.leave({ lon: this.Cesium.Math.toDegrees(c.longitude), lat: this.Cesium.Math.toDegrees(c.latitude) });
  // Fin de watchExit.
  }

  /** Rend la main à la scène three.js (au-dessus du lieu donné, s'il y en a un). */
  // leave : le lieu du retour (début).
  leave(place = null) {
    // Pas de près : rien.
    if (!this.active) return;
    // Plus de près, passage désarmé jusqu'à ce que la caméra three.js remonte.
    this.active = false; this.armed = false;
    // L'ombre du bouton « Ombre » reviendra à la prochaine image de la superposition.
    this.shadeApplied = undefined;
    // Retour à three.js : plus de lien de vue (ancre effacée, bouton du HUD masqué).
    if (globalThis.location?.hash?.startsWith('#vue=')) setViewHash('');
    // Bouton du HUD masqué.
    this.engine.hud?.set({ viewLink: '' });
    // Globe masqué (la superposition le réaffiche à la prochaine image three.js), sa boucle arrêtée, repères HTML de
    // la scène three.js rendus.
    this.container.style.display = 'none'; this.viewer.useDefaultRenderLoop = false; this.setLabelsHidden(false);
    // Scène three.js relancée.
    this.engine.cesiumHold = false;
    // Au recul : la rotation automatique reprend si la proximité l'avait coupée.
    this.engine.setNearBody?.(false);
    // L'horloge three.js repart de maintenant, sans saut de temps.
    this.engine.lastNow = performance.now();
    // Avec un lieu : la caméra three.js se place au-dessus, à l'altitude de retour de l'astre, sans animation de zoom.
    if (place) { this.engine.goToSite(this.body.id, place, scaledKm(RETURN_KM, this.body.radiusKm)); this.engine.dist = this.engine.distGoal; }
    // Note l'activité.
    this.engine.markActive?.();
  // Fin de leave.
  }

  // ------------------------------------------------------------ superposition

  /**
   * Superposition, à chaque image de three.js tant que le globe n'a pas la main : l'astre est dessiné par CesiumJS
   * par-dessus la scène three.js, vu de la même caméra. `view` : vue de la caméra three.js dans le repère des tuiles
   * de l'astre (engine.solidBodyView). Renvoie vrai si le globe dessine l'astre à cette image (celui de three.js est
   * alors caché), faux sinon (globe pas encore prêt, astre hors de l'écran ou sous un pixel).
   */
  // overlayFrame : la vue de la caméra three.js (début).
  overlayFrame(view) {
    // Le globe a la main (vue de près) ou pas d'astre : rien ici.
    if (this.active || !this.body) return false;
    // Globe pas encore créé : création lancée (une fois), l'astre de three.js reste affiché en attendant.
    if (!this.viewer) { if (!this.pending && !this.failed) this.ensureViewer(); return false; }
    // Sans vue : superposition coupée.
    if (!view) return this.hideOverlay();
    // Vue traduite pour la caméra du globe, au rayon de l'astre.
    const v = threeViewToCesium(view, { ...view, radiusM: this.body.radiusKm * 1000 });
    // Astre hors de l'écran : superposition coupée (rien à dessiner).
    if (!v.inView) return this.hideOverlay();
    // Bibliothèque et caméra du globe.
    const { Cesium } = this, cam = this.viewer.camera;
    // Même position, même regard, même haut que la caméra three.js.
    // Vecteurs réutilisés d'une image à l'autre (aucune allocation par image, moins de pauses du ramasse-miettes).
    const k = this.viewScratch || (this.viewScratch = { pos: new Cesium.Cartesian3(), dir: new Cesium.Cartesian3(), up: new Cesium.Cartesian3() });
    cam.setView({ destination: Cesium.Cartesian3.fromElements(v.position.x, v.position.y, v.position.z, k.pos), orientation: { direction: Cesium.Cartesian3.fromElements(v.direction.x, v.direction.y, v.direction.z, k.dir), up: Cesium.Cartesian3.fromElements(v.up.x, v.up.y, v.up.z, k.up) } });
    // Même ouverture et mêmes proportions ; plans qui encadrent l'astre.
    cam.frustum.fov = v.fov; cam.frustum.aspectRatio = v.aspect; cam.frustum.near = v.near; cam.frustum.far = v.far;
    // Soleil de la scène three.js.
    this.syncSun(view.sunDir);
    // Globe affiché, s'il ne l'était pas.
    if (!this.overlayOn) { this.container.style.opacity = '0'; this.container.style.display = 'block'; this.overlayOn = true; this.engine.cesiumOverlayOn = true; this.shownAt = performance.now(); this.fadeStart = null; }
    // Vrai : le globe dessine l'astre.
    return true;
  // Fin de overlayFrame.
  }

  /** Dessine le globe par-dessus l'image three.js qui vient d'être faite (heure, ombre et fond de carte à jour). */
  // drawOverlay : une image du globe (début).
  drawOverlay() {
    // Superposition coupée ou globe de près : rien.
    if (!this.overlayOn || this.active) return;
    // Horloge du globe à l'heure de l'app.
    this.viewer.clock.currentTime = this.Cesium.JulianDate.fromDate(new Date(this.engine.simMs ?? Date.now()), this.viewer.clock.currentTime);
    // Ombre du globe (bouton « Ombre »), fond de carte de l'app et définition de la scène three.js.
    this.applyShade(); this.syncImagery(); this.syncResolution();
    // Paramètres de l'astre en superposition (calques WebGL de three.js, cachés sous le globe).
    this.overlays?.sync(false);
    // Tracé de l'itinéraire : retracé si le relief change ou se charge sous un tunnel.
    this.route?.update();
    // Taille du globe suivie sans relire la mise en page : viewer.resize() lit clientWidth/clientHeight, ce qui forçait
    // un calcul de mise en page à chaque image ; il n'est plus appelé que lorsque la scène change de taille.
    const sizeKey = `${this.engine.W}x${this.engine.H}`;
    if (sizeKey !== this.overlaySizeKey) { this.overlaySizeKey = sizeKey; this.viewer.resize(); this.viewer.scene.requestRender(); }
    // Image forcée seulement pendant l'apparition (tuiles en route, fondu) ; ensuite, rendu à la demande : CesiumJS ne
    // redessine que si sa caméra a bougé (la vue suit celle de three.js), si des tuiles arrivent ou si un réglage a
    // changé (ombre, Soleil, fond, relief, calques : chacun demande son image). Vue immobile : aucune image du globe,
    // son canevas garde la précédente — la carte graphique se repose (avant : une image complète à chaque image).
    if (!this.everLoaded || this.fadeStart == null || this.fadeIn < 1) this.viewer.scene.requestRender();
    // Dessinée tout de suite (sautée par CesiumJS s'il n'y a rien de nouveau).
    this.viewer.render();
    // Fondu d'apparition : il démarre quand les tuiles visibles sont arrivées (ou au plus tard après FADE_WAIT_MS),
    // pour ne jamais montrer le sol uni d'attente ; opacité du globe à jour.
    const now = performance.now();
    // Tuiles visibles arrivées au moins une fois : le globe peut remplacer l'astre de three.js.
    if (this.viewer.scene.globe.tilesLoaded) this.everLoaded = true;
    if (this.fadeStart == null && (this.everLoaded || now - (this.shownAt ?? now) > AstreSolideGlobe.FADE_WAIT_MS)) this.fadeStart = now;
    // Opacité écrite seulement si elle change (aucune écriture de style par image une fois le fondu fini).
    const opacity = String(this.fadeIn);
    if (this.container.style.opacity !== opacity) this.container.style.opacity = opacity;
  // Fin de drawOverlay.
  }

  // hideOverlay : coupe la superposition et renvoie faux (début).
  hideOverlay() {
    // Si elle était active : globe masqué, astre de three.js rendu.
    if (this.overlayOn) { if (this.container) this.container.style.display = 'none'; this.overlayOn = false; this.engine.cesiumOverlayOn = false; this.fadeStart = null; this.overlaySizeKey = null; }
    // Faux : three.js dessine l'astre.
    return false;
  // Fin de hideOverlay.
  }

  // ------------------------------------------------------------ lumière, ombre, imagerie

  /**
   * Soleil du globe : même direction que dans la scène three.js. `sunDir` : direction de l'astre vers le Soleil dans
   * le repère des tuiles de l'astre (sinon demandée au moteur). La lumière voyage du Soleil vers l'astre.
   */
  // syncSun : la direction du Soleil (début).
  syncSun(sunDir = this.engine.solidBodyView?.(this.body.id)?.sunDir) {
    // Sans direction ou sans lumière : rien.
    if (!sunDir || !this.viewer?.scene.light) return;
    // Direction vers le Soleil, dans le repère de l'astre de CesiumJS.
    const d = tilesLocalToEcef(sunDir, 1);
    // Inchangée (à 1e-6 près) : rien, aucune image à redemander.
    const last = this.sunDirApplied;
    if (last && Math.abs(last.x + d.x) < 1e-6 && Math.abs(last.y + d.y) < 1e-6 && Math.abs(last.z + d.z) < 1e-6) return;
    // La lumière voyage dans l'autre sens.
    this.viewer.scene.light.direction = this.sunDirApplied = new this.Cesium.Cartesian3(-d.x, -d.y, -d.z);
    // Une image : l'ombre jour/nuit a bougé (le rendu à la demande ne le voit pas tout seul).
    this.viewer.scene.requestRender();
  // Fin de syncSun.
  }

  /**
   * Relief en volume de l'astre du globe (la Terre : AWS Terrain Tiles ; la Lune, Mars, Mercure, Vénus : tuiles
   * Terrarium servies par le serveur, même découpage géographique que le globe) : suit le réglage « Relief » de
   * l'app (allumé, éteint, exagération). Le fournisseur d'altitudes n'est posé ou retiré que quand le réglage
   * change (créé une fois par astre : ses tuiles restent en mémoire).
   */
  // syncTerrain : pose ou retire le relief du globe (début).
  syncTerrain() {
    // Sans globe : rien.
    if (!this.viewer) return;
    // Réglage « Relief » de l'app pour l'astre courant (null si l'astre n'a pas de relief Terrarium).
    const r = this.engine.solidRelief?.(this.body.id) ?? null;
    // Relief possible pour cet astre : la Terre a son fournisseur AWS ; les autres ont besoin d'une source à modèle.
    const possible = r && (this.body.id === 'earth' || r.terrain?.template);
    // Clé du réglage : astre, « off » ou l'exagération.
    const key = `${this.body.id}:${possible && r.on ? `on:${r.exaggeration}` : 'off'}`;
    // Inchangé : seule l'exagération au zoom est mise à jour.
    if (key === this.terrainKey) { this.applyReliefZoom(possible && r.on, r); return; }
    // Relief allumé ou éteint avant et maintenant.
    const wasOn = Boolean(this.terrainKey?.includes(':on:')), on = key.includes(':on:');
    // Noté.
    this.terrainKey = key;
    // Fournisseur changé seulement si le relief s'allume ou s'éteint (créé une fois : ses tuiles restent en mémoire).
    if (on !== wasOn) {
      // Fournisseur : aucun relief, le fournisseur de la Terre, ou celui de l'astre (tuiles Terrarium du serveur).
      const provider = !on
        ? new this.Cesium.EllipsoidTerrainProvider({ ellipsoid: this.ellipsoid })
        : this.body.id === 'earth'
          ? (this.terrain || (this.terrain = createTerrainProvider(this.Cesium, this.ellipsoid, undefined, { signed: tileProfile('earth').oceanFloor })))
          : (this.bodyTerrain || (this.bodyTerrain = createBodyTerrainProvider(this.Cesium, this.ellipsoid, r.terrain)));
      // Posé.
      this.viewer.terrainProvider = provider;
    // Fin du changement.
    }
    // Exagération au zoom.
    this.applyReliefZoom(on, r);
    // Une image.
    this.viewer.scene.requestRender();
  // Fin de syncTerrain.
  }

  /**
   * Relief au zoom : aucun de loin, fondu en approchant, complet de près (voir reliefRamp). Le fournisseur de relief
   * reste posé (le changer viderait toutes les tuiles du globe, qui disparaîtrait le temps de les recharger) : seule
   * l'exagération des altitudes varie (CesiumJS 1.116 et plus), sans rechargement des tuiles.
   */
  // applyReliefZoom : relief allumé ou non, et le réglage (début).
  applyReliefZoom(on, r) {
    // Sans réglage d'exagération dans cette version de CesiumJS : rien.
    if (!('verticalExaggeration' in this.viewer.scene)) return;
    // Altitude de la caméra (km) : celle du globe de près, celle de three.js sinon.
    const altKm = this.active ? (this.camera?.altitudeM ?? 0) / 1000 : this.altKm;
    // Exagération voulue : celle du réglage × la part du relief à cette altitude (presque 0 de loin, jamais 0 pile).
    const exag = on ? Math.max(1e-3, r.exaggeration * reliefRamp(altKm, this.body.radiusKm)) : 1;
    // Posée seulement si elle change (une image de plus pour la montrer).
    if (this.viewer.scene.verticalExaggeration !== exag) { this.viewer.scene.verticalExaggeration = exag; this.viewer.scene.requestRender(); }
  // Fin de applyReliefZoom.
  }

  /**
   * Fond de carte d'un astre autre que la Terre : celui choisi dans l'app (moteur : solidImagery), lu par CesiumJS
   * avec le même découpage. Reposé seulement quand il change (un autre fond choisi dans le menu). Relief : voir
   * syncTerrain.
   */
  // syncImagery : pose le fond de carte de l'app sur le globe, et le relief (début).
  syncImagery() {
    // Relief en volume (Terre) d'après le réglage de l'app.
    this.syncTerrain();
    // La Terre garde ses couches ouvertes ; sans globe : rien.
    if (!this.viewer || this.body.id === 'earth') return;
    // Astre courant (garde contre un changement d'astre pendant un chargement).
    const bodyId = this.body.id;
    // Fond de carte de l'app pour cet astre (ou null).
    const img = this.engine.solidImagery?.(bodyId) ?? null;
    // Même fond qu'avant : rien.
    if ((img?.key ?? null) === this.imageryKey) return;
    // Noté (jeton : une couche plus récente annule celle-ci).
    this.imageryKey = img?.key ?? null;
    // Anciennes couches retirées et libérées (jamais de retour en arrière vers un ancien astre).
    this.viewer.imageryLayers.removeAll(true);
    // Sans fond : le globe reste à sa couleur de base (une image pour l'afficher).
    if (!img) { this.viewer.scene.requestRender(); return; }
    // Fournisseur qui lit la source de tuiles de l'app, sur l'ellipsoïde de l'astre (même grille 2^(z+1) × 2^z).
    const provider = tileSourceImageryProvider(this.Cesium, { source: img.source, projectionId: img.projectionId, ellipsoid: this.ellipsoid, credit: img.credit });
    // Échec d'une tuile : rien dans la console (consigne : console vide) ; CesiumJS garde l'image du niveau au-dessus.
    // Ajouté au globe, bien visible.
    const layer = new this.Cesium.ImageryLayer(provider);
    layer.show = true; layer.alpha = 1.0;
    this.viewer.imageryLayers.add(layer);
    // Une image.
    this.viewer.scene.requestRender();
  // Fin de syncImagery.
  }

  /**
   * Avant chaque image du globe de près (la scène three.js est en attente, sa boucle ne tourne pas) : l'heure de l'app
   * avance comme dans three.js (heure réelle à vitesse 1, sinon temps accéléré) ; le fondu du bouton « Ombre » avance ;
   * le Soleil et le fond de carte suivent ; la rotation automatique tourne la caméra à la même vitesse que three.js.
   */
  // tick : une image de la boucle du globe (début).
  tick() {
    // Pas de près : rien.
    if (!this.active) return;
    // Le moteur, l'instant présent et le temps écoulé (borné à 100 ms).
    const e = this.engine, now = performance.now(), dt = Math.min(100, Math.max(0, now - (this.lastTick ?? now)));
    // Note l'instant.
    this.lastTick = now;
    // Heure de l'app : réelle à vitesse 1, sinon accélérée, comme dans la boucle de three.js.
    e.simMs = e.speed === 1 || !Number.isFinite(e.simMs) ? Date.now() : e.simMs + dt * e.speed;
    // Horloge du globe à cette heure.
    this.viewer.clock.currentTime = this.Cesium.JulianDate.fromDate(new Date(e.simMs), this.viewer.clock.currentTime);
    // Fondu du bouton « Ombre » (avancé ici tant que la boucle de three.js est en attente).
    e.updateShadeFade?.(dt);
    // Ombre, Soleil, fond de carte et définition à jour.
    this.applyShade(); this.syncSun(); this.syncImagery(); this.syncResolution(); this.syncFrameRate();
    // Paramètres de l'astre de près : tous les calques (repères HTML de three.js masqués).
    this.overlays?.sync(true);
    // Métro de Paris : tunnels, stations et rames à l'heure de l'app.
    this.metro?.update(e.simMs);
    // Tracé de l'itinéraire : retracé si le relief change ou se charge sous un tunnel.
    this.route?.update();
    // Rotation automatique, hors glisser.
    if (e.autoRotate && !e.drag) this.camera.autoRotate(dt);
  // Fin de tick.
  }

  /** Cadence de la boucle du globe de près : celle de l'app sur téléphone (voir globeFrameRate), sans limite sur ordinateur. */
  // syncFrameRate : règle la cadence du globe (début).
  syncFrameRate() {
    // Le moteur three.js (profil de l'appareil et économie d'énergie).
    const e = this.engine;
    // Cadence voulue : selon l'écran tactile et la durée visée par l'app (profil absent : pas de limite).
    const rate = globeFrameRate(this.touch, e.power ? targetFrameMs(e.power, { saving: e.saving }) : 0);
    // Écrite seulement si elle change.
    if (this.viewer.targetFrameRate !== rate) this.viewer.targetFrameRate = rate;
  // Fin de syncFrameRate.
  }

  /**
   * Définition du globe : même densité de pixels que la scène three.js (engine.dpr, réglée par l'énergie et la
   * surchauffe), voir cesiumResolutionScale. Net sur écran Retina, sans dépasser la charge choisie par l'app.
   */
  // syncResolution : règle l'échelle de rendu du globe (début).
  syncResolution() {
    // Sans globe : rien.
    if (!this.viewer) return;
    // Échelle voulue : celle de l'app pendant le geste ; à l'arrêt, au moins 2 pixels rendus par pixel CSS (image nette).
    const rest = restResolutionScale(this.engine.dpr, globalThis.devicePixelRatio);
    const scale = this.moving ? cesiumResolutionScale(this.engine.dpr, globalThis.devicePixelRatio) : rest;
    // Tracés et noms des rues dessinés à la taille prévue à l'écran, d'après la finesse au repos et la densité.
    // (échelle à l'arrêt : les tuiles dessinées restent valables pendant le geste).
    const restSse = globeScreenError({ moving: false, touch: this.touch, tier: this.tier, bodyId: this.body?.id });
    const k = roadDisplayScale({ sse: restSse, deviceRatio: globalThis.devicePixelRatio, resolutionScale: rest });
    this.engine.tiledById?.earth?.tiles?.overlay?.source?.setDisplayScale?.(k);
    // Mêmes tailles pour les noms à plat.
    this.engine.labelTiles?.setDisplayScale?.(k);
    // Inchangée : rien.
    if (this.viewer.resolutionScale === scale) return;
    // Appliquée (le canevas du globe est redimensionné), puis une image.
    this.viewer.resolutionScale = scale; this.viewer.scene.requestRender();
  // Fin de syncResolution.
  }

  /**
   * Fondu des couches d'imagerie qui n'existent qu'à partir d'un niveau de terrain (photos aériennes IGN) : leur
   * opacité suit l'altitude de la caméra, de 0 là où leurs premières tuiles apparaissent à 1 un peu plus bas, pour
   * que le passage d'une image à l'autre ne se voie plus tuile par tuile (voir layerFadeAlpha).
   */
  // syncLayerFade : à chaque mouvement de la caméra du globe (début).
  syncLayerFade() {
    const viewer = this.viewer;
    // Seule la Terre a de telles couches.
    if (!viewer || this.body?.id !== 'earth' || !this.camera) return;
    const layers = viewer.imageryLayers;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers.get(i);
      if (!layer.fadeFromLevel) continue;
      // Altitude où les tuiles de ce niveau commencent à être dessinées, sur cet écran et à cette finesse.
      const startM = terrainLevelDistance(layer.fadeFromLevel, { radiusM: this.ellipsoid.maximumRadius, viewportH: viewer.canvas.clientHeight || 800, fovy: viewer.camera.frustum.fovy || Math.PI / 3, sse: viewer.scene.globe.maximumScreenSpaceError });
      const alpha = layerFadeAlpha(this.camera.altitudeM, startM);
      // Opacité changée d'au moins 1 %, ou arrivée à l'un des deux bouts : appliquée, et une image redemandée.
      if (Math.abs(layer.alpha - alpha) >= 0.01 || (alpha !== layer.alpha && (alpha === 0 || alpha === 1))) { layer.alpha = alpha; viewer.scene.requestRender(); }
      // Couleurs : accordées à l'image du dessous pendant le fondu, puis rendues peu à peu en s'approchant.
      const grade = layerGrade(this.camera.altitudeM, startM);
      if (Math.abs(layer.brightness - grade.brightness) >= 0.005 || Math.abs(layer.saturation - grade.saturation) >= 0.005) { layer.brightness = grade.brightness; layer.saturation = grade.saturation; viewer.scene.requestRender(); }
    }
  // Fin de syncLayerFade.
  }

  /** Finesse des tuiles du globe selon le mouvement de la caméra (voir globeScreenError). */
  // setMoving : vrai pendant que la caméra bouge (début).
  setMoving(moving) {
    // Geste en cours (lu par syncResolution : image nette à l'arrêt).
    this.moving = moving;
    // Sans globe : rien.
    if (!this.viewer) return;
    // Erreur d'écran tolérée.
    const sse = globeScreenError({ moving, touch: this.touch, tier: this.tier, bodyId: this.body?.id });
    // Inchangée : rien.
    if (this.viewer.scene.globe.maximumScreenSpaceError === sse) return;
    // Appliquée.
    this.viewer.scene.globe.maximumScreenSpaceError = sse;
    // À l'arrêt : une image pour charger les tuiles fines.
    if (!moving) this.viewer.scene.requestRender();
  // Fin de setMoving.
  }

  /**
   * Bouton « Ombre » : l'intensité d'ombre de l'app (engine.shadeNow, avec son fondu) appliquée au globe. En zoomant
   * sur l'astre, elle baisse en fondu (zoomFade) ; de près (globe de près), elle est coupée : sol entièrement éclairé.
   */
  // Durée caractéristique (ms) de la transition du fondu du zoom.
  static FADE_MS = 450;
  // Fondu d'apparition du globe par-dessus three.js : durée (ms), et attente maximale des tuiles avant de le lancer.
  static FADE_IN_MS = 400;
  static FADE_WAIT_MS = 1500;

  /**
   * Vrai quand le globe a déjà dessiné ses tuiles au moins une fois : seulement alors l'astre de three.js peut être
   * caché dessous (sinon, tuiles en retard au zoom : rien à l'écran, l'astre « disparaissait »).
   */
  get bodyReady() { return Boolean(this.everLoaded); }

  /** Opacité du globe dans son fondu d'apparition (0 à 1 ; 1 de près), voir fadeProgress. */
  // fadeIn : l'opacité.
  get fadeIn() { return fadeProgress(this.fadeStart, performance.now(), AstreSolideGlobe.FADE_IN_MS); }

  /**
   * Fondu du zoom adouci : il rejoint sa cible (fondu du zoom, 0 de près) en exponentielle, à chaque image, au lieu de
   * sauter. Tant qu'il n'a pas rejoint sa cible, une image du globe est redemandée (rendu à la demande). Renvoie le
   * fondu de cette image (aussi gardé dans `visualFade`, lu par la couche d'ombre et de lumières de la Terre).
   */
  // easeFade : avance le fondu (début).
  easeFade() {
    // Instant présent et temps écoulé depuis la dernière avance (borné à 100 ms).
    const now = performance.now(), dt = Math.min(100, Math.max(0, now - (this.fadeT ?? now)));
    // Noté.
    this.fadeT = now;
    // Cible : 0 de près, sinon le fondu du zoom.
    const goal = this.active ? 0 : (this.zoomFade ?? 1);
    // Valeur actuelle (la cible à la première image).
    const cur = this.visualFade ?? goal;
    // Avance exponentielle ; collée à la cible quand l'écart est imperceptible.
    const next = cur + (goal - cur) * (1 - Math.exp(-dt / AstreSolideGlobe.FADE_MS));
    // Gardé.
    this.visualFade = Math.abs(goal - next) < 0.002 ? goal : next;
    // Transition en cours : une autre image du globe.
    if (this.visualFade !== goal) this.viewer?.scene.requestRender();
    // Le fondu de cette image.
    return this.visualFade;
  // Fin de easeFade.
  }

  // applyShade : règle l'éclairage du globe (début).
  applyShade() {
    // Intensité : 0 quand on a zoomé sur l'astre (globe de près : sol entièrement éclairé, sans ombre jour/nuit) ;
    // sinon celle du bouton « Ombre » (ombre pleine si elle n'a jamais été réglée), baissée par le fondu du zoom.
    // Fondu du zoom adouci dans le temps (voir easeFade) : l'ombre et la pollution lumineuse disparaissent et
    // reviennent en transition, même quand le zoom saute un palier ou que le globe de près prend ou rend la main.
    const fade = this.easeFade();
    // Intensité : celle du bouton « Ombre » (ombre pleine si elle n'a jamais été réglée), baissée par ce fondu ; la Terre
    // comme les autres astres (son ombre est celle du globe CesiumJS).
    const v = (this.engine.shadeNow ?? 1) * fade;
    // Distance de la caméra au centre de l'astre (m).
    const p = this.viewer.camera.positionWC, d = Math.hypot(p.x, p.y, p.z);
    // Terre : lumières de la nuit (choix de Paramètres), nuages (interrupteur « Nuages et atmosphère de la Terre ») et
    // altitude de la caméra (fondu des nuages près du sol), à chaque image.
    if (this.earthSky) {
      // Lumières de la nuit allumées (choix gardé par les tuiles de la Terre de three.js).
      const lightsOn = (this.engine.tiledById?.earth?.tiles.uniforms.lightsOn.value ?? 1) > 0.5;
      // Nuages : affichés sauf si l'atmosphère de la Terre est coupée.
      const cloudsOn = this.engine.atmospheres?.earth?.visible !== false;
      // Réglages de l'image.
      this.earthSky.update({ shade: v, lightsOn, cloudsOn, altitudeKm: (d - this.ellipsoid.maximumRadius) / 1000 });
    }
    // Déjà appliquée, caméra à moins de 1 000 km de la distance du réglage (écart d'ombre < 0,0001) : rien.
    if (v === this.shadeApplied && Math.abs(d - (this.shadeDist ?? -Infinity)) < 1e6) return;
    // Notées.
    this.shadeApplied = v; this.shadeDist = d;
    // Réglages du globe.
    const g = this.viewer.scene.globe, s = cesiumShade(v, d);
    // Éclairage du Soleil et obscurité de la face nuit (relief).
    g.enableLighting = s.enableLighting; g.vertexShadowDarkness = s.vertexShadowDarkness;
    // Globe plat : fondu de l'ombrage jour/nuit réglé pour valoir l'intensité vue de la caméra.
    g.lightingFadeOutDistance = s.lightingFadeOutDistance; g.lightingFadeInDistance = s.lightingFadeInDistance;
    // Face de nuit des calques (lumières de la nuit) : même fondu que l'éclairage.
    g.nightFadeOutDistance = s.lightingFadeOutDistance; g.nightFadeInDistance = s.lightingFadeInDistance;
    // Terre : obscurité de la face de nuit fixée par EarthSky (plancher plus sombre que celui des autres astres).
    if (this.earthSky) g.vertexShadowDarkness = earthShade(v).vertexShadowDarkness;
    // Une image (le fond three.js, dont les autres astres, est redessiné avec la même ombre).
    this.viewer.scene.requestRender();
  // Fin de applyShade.
  }

  /**
   * Fond spatial : le globe a un fond transparent ; la scène three.js (étoiles, Soleil, planètes, satellites), sans
   * l'astre du globe, est redessinée dessous avec la position, le regard et l'ouverture de la caméra du globe.
   */
  // drawBackdrop : redessine l'espace de la scène three.js derrière le globe (début).
  drawBackdrop() {
    // Pas de près, ou moteur sans fond : rien.
    if (!this.active || !this.engine.renderCesiumBackdrop) return;
    // Caméra du globe.
    const cam = this.viewer.camera;
    // Rayon de l'astre (m).
    const radiusM = this.body.radiusKm * 1000;
    // Sol dans toute l'image (regard vers le sol, de près) : l'espace est caché par le globe, il n'est pas redessiné
    // (une image complète de la scène three.js de moins) ; seule l'atmosphère l'est.
    const space = skyVisible({ position: cam.positionWC, direction: cam.directionWC, up: cam.upWC, fovy: cam.frustum.fovy, aspect: cam.frustum.aspectRatio, radiusM });
    // Le moteur three.js dessine l'espace vu de cette caméra (repère de l'astre en mètres ; ouverture en radians).
    this.engine.renderCesiumBackdrop({ bodyId: this.body.id, radiusM, position: cam.positionWC, direction: cam.directionWC, up: cam.upWC, fovy: cam.frustum.fovy, space });
  // Fin de drawBackdrop.
  }

  // setLabelsHidden : marque le parent du conteneur de la scène (où vivent les repères HTML).
  setLabelsHidden(on) {
    // Le parent des repères.
    const parent = this.engine.container?.parentNode;
    // Marqué ou démarqué.
    if (parent) { if (on) parent.dataset.astreSolide = 'on'; else delete parent.dataset.astreSolide; }
  // Fin de setLabelsHidden.
  }

  // dispose : libère le globe (début).
  dispose() {
    // Scène three.js libérée de l'attente, repères rendus.
    this.engine.cesiumHold = false; this.setLabelsHidden(false);
    this.engine.setNearBody?.(false);
    // Superposition coupée, globe détruit.
    this.hideOverlay(); this.destroyViewer(); this.active = false;
  // Fin de dispose.
  }
// Fin de la classe AstreSolideGlobe.
}
