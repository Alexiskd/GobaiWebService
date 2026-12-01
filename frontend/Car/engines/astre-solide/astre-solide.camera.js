/**
 * Caméra du globe CesiumJS pilotée par les mêmes commandes que la caméra three.js : navball (cap, tangage, vue du
 * globe), boutons +/−, verrou du nord, vue 3/4, pilotage au téléphone, lieux, villes et position de l'utilisateur.
 * Publie aussi dans le HUD ce que la scène three.js publie d'habitude (distance, échelle, boussole).
 */

// Importe les calculs de la caméra.
import { MIN_ALTITUDE_M, PITCH_MIN_DEG, approachPitch, autoRotateAllowed, autoRotateAngle, isFixedView, centeredCameraLonLat, clampPitch, dragMove, easeAltitude, isTiltedView, keyMove, moveAngles, panGoal, panStep, pitchForTilt, surfaceRotation, wrapHeading, zoomAlongView, zoomGoal } from './astre-solide.camera-math.js';
// Importe le calcul du halo de précision de la sphère de position (le même que dans la scène three.js).
import { accuracyRadiusPx, metersPerPixel } from '../../Engine/AstreSolideEngine/InputEngine/userMarkerMath.jsx';
// Importe la mise en forme d'une distance (comme le HUD de three.js).
import { formatDistanceKm } from '../../Engine/AstreSolideEngine/OrbitEngine/gravityMath.jsx';
// Importe le lien de la vue (ancre de l'adresse).
import { VIEW_LINK_MS, formatViewHash, setViewHash } from './astre-solide.view-link.js';
// Importe le nom du lieu sous la caméra (ville, région, pays).
import { placeText } from './astre-solide.place.js';
// Importe la visée du zoom tenue près de la caméra.
import { leadBound } from '../../Engine/AstreSolideEngine/InputEngine/zoomMath.jsx';
// Importe le niveau d'échelle (« Rue », « Ville », « Planète »…).
import { scaleLevel } from '../../Engine/AstreSolideEngine/CameraEngine/scaleLevels.jsx';

// Déclare et exporte la classe CesiumCamera (début).
export class CesiumCamera {
  /**
   * @param {{ viewer: object, Cesium: object, engine: object, body?: object }} o le globe, la bibliothèque, le moteur three.js et l'astre { id, name, radiusKm }
   */
  // Constructeur.
  constructor({ viewer, Cesium, engine, body = { id: 'earth', name: 'Terre', radiusKm: 6371 } }) {
    // Garde le globe, la bibliothèque et le moteur.
    this.viewer = viewer; this.Cesium = Cesium; this.engine = engine;
    // Raccourci vers la caméra.
    this.cam = viewer.camera;
    // L'astre du globe (identifiant, nom, rayon) et son rayon en mètres : les pas, la vue 3/4 et la rotation
    // automatique sont réglés en rayons de l'astre, comme dans la scène three.js.
    this.body = body; this.radiusM = (body.radiusKm ?? 6371) * 1000;
    // Altitude minimale de la caméra : celle de l'astre dans three.js (au moins 10 m).
    this.minAltitudeM = Math.max(MIN_ALTITUDE_M, (body.minAltitudeKm ?? 0) * 1000);
    // Altitude minimale de la caméra au-dessus de l'ellipsoïde.
    viewer.scene.screenSpaceCameraController.minimumZoomDistance = Math.max(MIN_ALTITUDE_M, (body.minAltitudeKm ?? 0) * 1000);
    // Gestes propres à CesiumJS coupés : la souris, le doigt, la molette et le clavier passent par les mêmes
    // commandes que la scène three.js (InputEngine/input.jsx → dragBy, zoom, flèches), pour le même déplacement.
    viewer.scene.screenSpaceCameraController.enableInputs = false;
    // Point de l'utilisateur : pas encore posé.
    this.userWhere = null;
    // Recalage du nord en cours (évite une boucle sur l'événement de changement).
    this.fixing = false;
    // Inclinaison pilotée à la navball : elle remplace la vue 3/4 automatique jusqu'au prochain réglage de la vue.
    this.pilotTilt = false;
    // Instant de la dernière image, pour le lissage de la vue 3/4.
    this.lastTiltAt = performance.now();
    // Instant de la dernière image, pour les flèches du clavier maintenues.
    this.lastKeysAt = performance.now();
    // Avant chaque image du globe : zoom lissé, flèches du clavier maintenues, puis vue 3/4 automatique.
    viewer.scene.preUpdate.addEventListener(() => { this.zoomTick(); this.keysTick(); this.autoTilt(); });
  // Fin du constructeur.
  }

  // ------------------------------------------------------------ lecture

  /** Altitude de la caméra au-dessus de l'ellipsoïde, en mètres. */
  get altitudeM() { return Math.max(0, this.cam.positionCartographic.height); }

  /** Point du sol au centre de l'écran (ECEF), ou le point sous la caméra s'il vise le ciel. */
  // center : le point visé (début).
  center() {
    // La scène et le canevas.
    const { scene } = this.viewer, c = scene.canvas;
    // Point de l'ellipsoïde au centre de l'écran.
    const hit = this.cam.pickEllipsoid(new this.Cesium.Cartesian2(c.clientWidth / 2, c.clientHeight / 2), scene.globe.ellipsoid);
    // Trouvé : lui.
    if (hit) return hit;
    // Sinon : le point sous la caméra.
    const p = this.cam.positionCartographic;
    // Converti en ECEF.
    return this.Cesium.Cartesian3.fromRadians(p.longitude, p.latitude, 0);
  // Fin de center.
  }

  /** Orbite autour du point visé : nouveau cap et tangage (degrés), même distance. */
  // orbit : le cap et le tangage voulus (début).
  orbit(headingDeg, pitchDeg) {
    // Raccourcis.
    const { Cesium, cam } = this;
    // Point visé.
    const target = this.center();
    // Distance de la caméra au point visé.
    const range = Cesium.Cartesian3.distance(cam.positionWC, target);
    // Place la caméra autour du point, puis rend la main au repère du globe.
    cam.lookAt(target, new Cesium.HeadingPitchRange(Cesium.Math.toRadians(headingDeg), Cesium.Math.toRadians(pitchDeg), range));
    // Repère du globe (les commandes de la souris reprennent normalement).
    cam.lookAtTransform(Cesium.Matrix4.IDENTITY);
    // Une image.
    this.viewer.scene.requestRender();
  // Fin de orbit.
  }

  // ------------------------------------------------------------ commandes three.js

  /** Vue du globe pour la navball : droite, haut et direction vers l'œil, dans le repère du globe [X, Y, Z = pôle]. */
  // globeView : la base de la caméra (début).
  globeView() {
    // Les trois axes de la caméra.
    const { rightWC: r, upWC: u, directionWC: d } = this.cam;
    // Comme three.js : f est l'arrière de la caméra (vers l'œil).
    return { r: [r.x, r.y, r.z], u: [u.x, u.y, u.z], f: [-d.x, -d.y, -d.z] };
  // Fin de globeView.
  }

  /** Boutons +/− et molette du HUD : facteur sur l'altitude (< 1 rapproche). */
  // zoom : le facteur (début).
  zoom(f) {
    // Zoom calé sur three.js : l'altitude visée est multipliée par le facteur (bornée par l'altitude minimale de
    // l'astre) ; la caméra s'en rapproche en douceur à chaque image (zoomTick) avec le même cap et la même
    // inclinaison : à la verticale du même point en vue de dessus, sur son axe de visée en vue 3/4.
    // La visée reste à moins de 6 fois l'altitude de la caméra (molette lancée vite : pas d'emballement).
    this.altGoal = Math.max(this.minAltitudeM, leadBound(zoomGoal(this.altGoal ?? this.altitudeM, f, this.minAltitudeM), this.altitudeM));
    // Une image (la boucle avance le zoom).
    this.viewer.scene.requestRender();
  // Fin de zoom.
  }

  /**
   * Double-clic sur le sol (x, y en pixels de la fenêtre) : zoom du facteur f (comme la molette) et, en même temps,
   * la caméra glisse pour amener le point cliqué au centre de l'écran. Ciel cliqué : zoom seul.
   */
  // zoomAt : le point cliqué et le facteur (début).
  zoomAt(x, y, f) {
    // Raccourcis.
    const { Cesium, cam } = this, { scene } = this.viewer, rect = scene.canvas.getBoundingClientRect();
    // Point du sol sous le curseur.
    const hit = cam.pickEllipsoid(new Cesium.Cartesian2(x - rect.left, y - rect.top), scene.globe.ellipsoid);
    // Trouvé : position visée de la caméra (le point cliqué au centre de l'écran).
    if (hit) {
      // Longitude et latitude du point cliqué, du point au centre et de la caméra (radians).
      const t = Cesium.Cartographic.fromCartesian(hit), c = Cesium.Cartographic.fromCartesian(this.center()), p = cam.positionCartographic;
      // Visée notée : zoomTick y amène la caméra.
      this.panTo = panGoal({ lon: p.longitude, lat: p.latitude }, { lon: c.longitude, lat: c.latitude }, { lon: t.longitude, lat: t.latitude });
    // Fin du point trouvé.
    }
    // Zoom (même altitude visée que la molette).
    this.zoom(f);
  // Fin de zoomAt.
  }

  /** Altitude visée (m) reprise d'ailleurs, par exemple du zoom three.js en cours au moment du passage. */
  // setAltitudeGoal : l'altitude visée en mètres.
  setAltitudeGoal(m) { if (Number.isFinite(m) && m > 0) this.altGoal = Math.max(this.minAltitudeM, m); }

  /** Avance le zoom vers l'altitude visée, comme la distance de la caméra three.js (lissage de 96 ms). */
  // zoomTick : avant chaque image du globe (début).
  zoomTick() {
    // Instant présent et temps écoulé.
    const now = performance.now(), dt = now - (this.lastZoomAt ?? now);
    // Noté.
    this.lastZoomAt = now;
    // Pas de zoom en cours, globe sans la main (superposition) ou vol en cours : rien.
    if (this.altGoal === undefined || !this.engine.cesiumHold || this.cam._currentFlight) { this.altGoal = undefined; this.panTo = undefined; return; }
    // Position actuelle (longitude, latitude, altitude).
    const c = this.cam.positionCartographic;
    // Relief en volume : la caméra reste au-dessus du sol (altitude du relief sous elle + l'altitude minimale).
    const ground = this.viewer.scene.globe.getHeight?.(c);
    // Visée relevée si elle passerait sous le relief.
    if (Number.isFinite(ground) && ground > 0) this.altGoal = Math.max(this.altGoal, ground + this.minAltitudeM);
    // Altitude suivante.
    const next = easeAltitude(Math.max(1e-3, c.height), this.altGoal, dt);
    // Arrivé (à 0,05 % près) : altitude visée exacte, zoom terminé.
    const done = Math.abs(next - this.altGoal) <= this.altGoal * 5e-4;
    // Altitude de cette image.
    const alt = done ? this.altGoal : next;
    // Vue 3/4 sans double-clic : la caméra avance sur son axe de visée vers le point au centre de l'écran (elle avance
    // et descend en même temps, comme Google Earth), le point visé restant au centre.
    if (!this.panTo && isTiltedView(this.cam.pitch)) {
      // Caméra et point visé (ECEF).
      const P = this.cam.positionWC, T = this.center();
      // Nouvelle position sur la droite caméra → point visé, au rapport des altitudes.
      const q = zoomAlongView([P.x, P.y, P.z], [T.x, T.y, T.z], alt / Math.max(1e-3, c.height));
      // Même cap, même inclinaison.
      this.cam.setView({ destination: new this.Cesium.Cartesian3(q[0], q[1], q[2]), orientation: { heading: this.cam.heading, pitch: this.cam.pitch, roll: this.cam.roll } });
    // Vue verticale, ou double-clic (début).
    } else {
      // Double-clic : la caméra glisse vers le point visé au même rythme (exactement dessus à la fin du zoom) ;
      // sinon, même point du sol.
      const at = this.panTo ? (done ? this.panTo : panStep({ lon: c.longitude, lat: c.latitude }, this.panTo, dt)) : { lon: c.longitude, lat: c.latitude };
      // Même cap, même inclinaison, nouvelle position.
      this.cam.setView({ destination: this.Cesium.Cartesian3.fromRadians(at.lon, at.lat, alt, this.viewer.scene.globe.ellipsoid), orientation: { heading: this.cam.heading, pitch: this.cam.pitch, roll: this.cam.roll } });
    // Fin du choix.
    }
    // Zoom terminé : plus de visée.
    if (done) { this.altGoal = undefined; this.panTo = undefined; }
    // Zoom terminé à l'ouverture d'un lien de vue : la caméra prend exactement la vue du lien.
    if (done && this.engine.pendingView) this.applyView(this.engine.pendingView);
    // Lien trop ancien (le globe a mis trop longtemps) : oublié.
    if (this.engine.pendingView && performance.now() > this.engine.pendingView.until) this.engine.pendingView = null;
    // Une image de plus.
    this.viewer.scene.requestRender();
  // Fin de zoomTick.
  }

  /** Navball : changement de cap (dh) et de tangage (dp), en degrés, autour du point visé. */
  // pilot : les deux changements (début).
  pilot({ dh = 0, dp = 0 } = {}) {
    // Caméra fixe (Terre, 10 km ou moins, nord verrouillé) : ni cap ni inclinaison.
    if (this.fixedAt(this.altitudeM)) return;
    // Rien : rien.
    if (!dh && !dp) return;
    // Cap et tangage actuels, en degrés.
    const h = this.Cesium.Math.toDegrees(this.cam.heading), p = this.Cesium.Math.toDegrees(this.cam.pitch);
    // Une inclinaison pilotée remplace la vue 3/4 automatique.
    if (dp) this.pilotTilt = true;
    // Nouveau cap (nord gardé si verrouillé) et nouveau tangage borné.
    this.orbit(this.engine.northLock ? 0 : wrapHeading(h + dh), clampPitch(p + dp));
  // Fin de pilot.
  }

  /** Pilotage au téléphone : déplacement le long des axes de l'écran (radians, comme three.js). */
  // moveBy : à droite et en avant (début).
  moveBy(right = 0, forward = 0) {
    // Rien : rien.
    if (!right && !forward) return;
    // Angles de rotation autour du centre de l'astre.
    const a = moveAngles(right, forward, this.altitudeM, this.radiusM);
    // Déplacement le long du sol, comme le glisser.
    this.travel(a.right, a.forward);
  // Fin de moveBy.
  }

  /**
   * Glisser de la souris ou du doigt (pixels), comme dans la scène three.js : le sol suit le doigt, la vue 3/4
   * agrandit le déplacement vertical.
   */
  // dragBy : le glisser en pixels (début).
  dragBy(dx, dy) {
    // Aucun mouvement : rien.
    if (!dx && !dy) return;
    // Canevas du globe (hauteur de l'écran).
    const c = this.viewer.scene.canvas;
    // Déplacement en radians, même conversion que three.js.
    const m = dragMove(dx, dy, { altitudeM: this.altitudeM, fovyRad: this.cam.frustum.fovy, viewportH: c.clientHeight, pitchDeg: this.Cesium.Math.toDegrees(this.cam.pitch), radiusM: this.radiusM });
    // Déplacement le long du sol.
    this.travel(m.right, m.forward);
  // Fin de dragBy.
  }

  /** Flèches du clavier maintenues (engine.keyRotate) : déplacement continu, comme dans la scène three.js. */
  // keysTick : avant chaque image du globe (début).
  keysTick() {
    // Globe sans la main (superposition) : la caméra suit three.js, rien ici.
    if (!this.engine.cesiumHold) { this.lastKeysAt = performance.now(); return; }
    // Instant présent et temps écoulé.
    const now = performance.now(), dt = now - this.lastKeysAt;
    // Note l'instant.
    this.lastKeysAt = now;
    // Pas de flèche enfoncée : rien.
    const keys = this.engine.keyRotate;
    // Aucune flèche : rien.
    if (!keys || !(keys.left || keys.right || keys.up || keys.down)) return;
    // Déplacement de cette image.
    const m = keyMove(keys, dt, this.altitudeM, this.radiusM);
    // Le long du sol.
    this.travel(m.right, m.forward);
  // Fin de keysTick.
  }

  /**
   * Rotation automatique (bouton « Rotation »), comme dans la scène three.js : la caméra tourne autour de l'axe des
   * pôles vers l'est, à la même vitesse (0,072 rad/s × multiplicateur de Paramètres), ralentie près du sol.
   */
  // autoRotate : le temps écoulé en ms (début).
  autoRotate(dtMs) {
    // Terre, 10 km d'altitude ou moins : aucune rotation automatique.
    if (!autoRotateAllowed(this.body.id, this.altitudeM)) return;
    // Angle de cette image.
    const a = autoRotateAngle(dtMs, this.engine.rotateSpeed ?? 1, this.altitudeM, this.radiusM);
    // Rien : rien.
    if (!(a > 0)) return;
    // Rotation directe autour de l'axe des pôles (+Z) : CesiumJS tourne de −angle, on lui passe −a.
    this.cam.rotate(this.Cesium.Cartesian3.UNIT_Z, -a);
    // Une image.
    this.viewer.scene.requestRender();
  // Fin de autoRotate.
  }

  /**
   * Déplace la caméra le long du sol de `right` et `forward` radians (axes de l'écran posés sur le sol, cap compris),
   * en la tournant autour du centre de l'astre : même altitude, même cap et même inclinaison, comme moveOnSphere dans
   * la scène three.js.
   */
  // travel : le déplacement en radians (début).
  travel(right, forward) {
    // Rotation qui fait ce déplacement.
    const r = surfaceRotation(this.cam.positionWC, this.cam.heading, right, forward);
    // Rien : rien.
    if (!r) return;
    // Rotation de la caméra autour du centre de l'astre.
    this.cam.rotate(new this.Cesium.Cartesian3(r.axis[0], r.axis[1], r.axis[2]), r.angle);
    // Une image.
    this.viewer.scene.requestRender();
  // Fin de travel.
  }

  /** La caméra est-elle fixe à cette altitude ? (Terre, 10 km ou moins, nord verrouillé : voir isFixedView.) */
  // fixedAt : l'altitude en mètres.
  fixedAt(altitudeM) {
    return isFixedView(this.body.id, altitudeM, this.engine.northLock);
  // Fin de fixedAt.
  }

  /** Verrou du nord : le nord en haut de l'écran tant qu'il est actif. Renvoie l'état. */
  // setNorthLock : l'état (début).
  setNorthLock(on) {
    // Actif : cap remis au nord tout de suite.
    if (on) this.keepNorth();
    // Renvoie l'état.
    return Boolean(on);
  // Fin de setNorthLock.
  }

  /** Remet le nord en haut si le verrou est actif et que la caméra a tourné. */
  // keepNorth : appelé à chaque changement de caméra (début).
  keepNorth() {
    // Déjà en cours : rien.
    if (this.fixing) return;
    // Cap actuel, en degrés.
    const h = this.Cesium.Math.toDegrees(this.cam.heading);
    // Déjà au nord (à 0,1° près) : rien.
    if (Math.min(wrapHeading(h), 360 - wrapHeading(h)) < 0.1) return;
    // Recalage.
    this.fixing = true;
    // Même tangage, cap au nord.
    this.orbit(0, clampPitch(this.Cesium.Math.toDegrees(this.cam.pitch)));
    // Fin du recalage.
    this.fixing = false;
  // Fin de keepNorth.
  }

  /** Vue 3/4 : regard incliné, sinon vertical. */
  // setTilt : l'état (début).
  setTilt(on) {
    // La vue 3/4 automatique reprend la main sur l'inclinaison pilotée.
    this.pilotTilt = false;
    // Coupée : retour au regard vertical (active : autoTilt s'en charge en douceur).
    if (!on) this.orbit(this.engine.northLock ? 0 : this.Cesium.Math.toDegrees(this.cam.heading), pitchForTilt(false, this.altitudeM, this.radiusM));
    // Une image, pour lancer le mouvement.
    this.viewer.scene.requestRender();
  // Fin de setTilt.
  }

  /** Lieu de la Terre (recherche, ville, site) : vol de la caméra jusqu'au-dessus, à l'altitude demandée. */
  // flyTo : longitude, latitude (degrés), altitude (m) (début).
  flyTo({ lon, lat, altitudeM = 2500 }) {
    // Coordonnées illisibles : rien.
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    // Raccourci, altitude et tangage de la vue en cours (vue 3/4 ou de dessus).
    const { Cesium } = this, alt = Math.max(MIN_ALTITUDE_M, altitudeM);
    // Regard vertical à l'arrivée si la caméra y est fixe (Terre, 10 km ou moins, nord verrouillé).
    const pitch = Cesium.Math.toRadians(pitchForTilt(this.engine.tiltOn && !this.pilotTilt && !this.fixedAt(alt), alt, this.radiusM));
    // Caméra reculée sur son axe de visée : le lieu cherché au centre de l'écran, même en vue 3/4 (cap au nord).
    const at = centeredCameraLonLat({ lon, lat, altitudeM: alt, headingRad: 0, pitchRad: pitch, radiusM: this.radiusM });
    // Vol (début) :
    this.cam.flyTo({
      // à l'altitude voulue, jamais sous l'altitude minimale, le lieu au centre ;
      destination: Cesium.Cartesian3.fromDegrees(at.lon, at.lat, alt, this.viewer.scene.globe.ellipsoid),
      // cap au nord, tangage de la vue en cours ;
      orientation: { heading: 0, pitch, roll: 0 },
      // en 2 secondes (aucune animation si le système en demande moins).
      duration: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 2,
    // Fin du vol.
    });
  // Fin de flyTo.
  }

  /**
   * Vue 3/4 automatique, comme three.js : à l'approche du sol, la caméra s'incline vers l'horizon (≈ 60° près du sol)
   * autour du point visé, en douceur. Rien quand la vue 3/4 est coupée ou que la navball pilote l'inclinaison.
   */
  // autoTilt : avant chaque image du globe (début).
  autoTilt() {
    // Instant présent et temps écoulé.
    const now = performance.now(), dt = Math.min(100, now - this.lastTiltAt);
    // Gardé.
    this.lastTiltAt = now;
    // Globe sans la main (superposition) : la caméra suit three.js, rien ici.
    if (!this.engine.cesiumHold) return;
    // Vue 3/4 coupée, inclinaison pilotée ou vol en cours : rien.
    // Caméra fixe (Terre, 10 km ou moins, nord verrouillé) : la vue revient à la verticale, nord en haut, en douceur,
    // même si la navball ou un lien l'avaient inclinée ; rien d'autre ne la fait tourner.
    if (this.fixedAt(this.altitudeM)) {
      if (this.cam._currentFlight) return;
      this.pilotTilt = false;
      const pitchNow = this.Cesium.Math.toDegrees(this.cam.pitch);
      if (Math.abs(PITCH_MIN_DEG - pitchNow) >= 0.05) this.orbit(0, approachPitch(pitchNow, PITCH_MIN_DEG, dt));
      return;
    }
    if (!this.engine.tiltOn || this.pilotTilt || this.cam._currentFlight) return;
    // Tangage actuel et tangage voulu, en degrés.
    const current = this.Cesium.Math.toDegrees(this.cam.pitch), target = pitchForTilt(true, this.altitudeM, this.radiusM);
    // Déjà en place (à 0,05° près) : rien.
    if (Math.abs(target - current) < 0.05) return;
    // Un pas vers le tangage voulu, cap gardé (nord si verrouillé), autour du point visé.
    this.orbit(this.engine.northLock ? 0 : this.Cesium.Math.toDegrees(this.cam.heading), approachPitch(current, target, dt));
  // Fin de autoTilt.
  }

  /**
   * Position de l'utilisateur ({ lat, lon, accuracyM? }), ou null pour l'enlever. Le globe ne dessine rien lui-même :
   * il place la sphère de position de l'app (engine.userMarker) à chaque image, voir placeUserMarker.
   */
  // setUserPosition : la position (début).
  setUserPosition(position) {
    // Latitude et longitude.
    const lat = Number(position?.lat), lon = Number(position?.lon);
    // Point du globe et précision du GPS, ou rien sans position valable.
    this.userWhere = position && Number.isFinite(lat) && Number.isFinite(lon)
      ? { point: this.Cesium.Cartesian3.fromDegrees(lon, lat, 0, this.viewer.scene.globe.ellipsoid), accuracyM: Number(position.accuracyM) > 0 ? Number(position.accuracyM) : 0 }
      : null;
    // Une image : la sphère y sera placée.
    this.viewer.scene.requestRender();
  // Fin de setUserPosition.
  }

  /**
   * Place la sphère de position de l'app sur le point de l'utilisateur, d'après la caméra du globe : appelée à la fin
   * de chaque image quand le globe tient l'écran. Cachée derrière l'horizon ou hors de l'écran.
   */
  // placeUserMarker : fin d'une image du globe (début).
  placeUserMarker() {
    const marker = this.engine.userMarker;
    // Seul le globe de la Terre porte la position ; quand il ne dessine pas, la scène three.js place la sphère.
    if (!marker || this.body.id !== 'earth' || !(this.engine.cesiumHold || this.engine.cesiumOverlayOn)) return;
    // Position connue du moteur avant la création du globe : reprise ici.
    if (!this.userWhere && marker.position) this.setUserPosition(marker.position);
    const where = this.userWhere;
    // Sans position : rien à placer (le moteur a déjà caché la sphère).
    if (!where) return;
    const { Cesium, viewer } = this, scene = viewer.scene;
    // Derrière l'horizon du globe : cachée.
    if (!new Cesium.EllipsoidalOccluder(scene.globe.ellipsoid, this.cam.positionWC).isPointVisible(where.point)) { marker.hide(); return; }
    // Position à l'écran (la fonction a changé de nom selon la version de CesiumJS).
    const toWindow = Cesium.SceneTransforms.worldToWindowCoordinates ?? Cesium.SceneTransforms.wgs84ToWindowCoordinates;
    const win = toWindow?.(scene, where.point);
    const canvas = viewer.canvas, W = canvas.clientWidth, H = canvas.clientHeight;
    if (!win || win.x < -40 || win.y < -40 || win.x > W + 40 || win.y > H + 40) { marker.hide(); return; }
    // Le canevas du globe peut ne pas commencer au coin de la fenêtre.
    const rect = canvas.getBoundingClientRect();
    // Halo de précision : rayon en pixels d'après la distance de la caméra au point.
    const mpp = metersPerPixel(Cesium.Cartesian3.distance(this.cam.positionWC, where.point), Cesium.Math.toDegrees(this.cam.frustum.fovy || Math.PI / 3), H);
    marker.place(Math.round((rect.left + win.x) * 2) / 2, Math.round((rect.top + win.y) * 2) / 2, accuracyRadiusPx(where.accuracyM, mpp));
  // Fin de placeUserMarker.
  }

  /** Vue d'un lien (latitude, longitude, altitude, cap, inclinaison) : la caméra s'y place, inclinaison gardée. */
  // applyView : la vue (début).
  applyView(v) {
    // Vue lue : plus en attente.
    this.engine.pendingView = null;
    // Raccourci.
    const { Cesium } = this;
    // Position, cap et inclinaison du lien.
    this.cam.setView({ destination: Cesium.Cartesian3.fromDegrees(v.lon, v.lat, Math.max(this.minAltitudeM, v.altM), this.viewer.scene.globe.ellipsoid), orientation: { heading: Cesium.Math.toRadians(v.heading), pitch: Cesium.Math.toRadians(v.pitch), roll: 0 } });
    // L'inclinaison du lien reste (pas de vue 3/4 automatique jusqu'au prochain réglage).
    this.pilotTilt = true;
    // Une image.
    this.viewer.scene.requestRender();
  // Fin de applyView.
  }

  /** Lien de la vue : l'ancre de l'adresse suit la caméra du globe de près, au plus une fois par seconde. */
  // scheduleViewLink : demandé à chaque changement de caméra (début).
  scheduleViewLink() {
    // Lien en cours d'ouverture, ou mise à jour déjà prévue : rien.
    if ((this.engine.pendingView && performance.now() < this.engine.pendingView.until) || this.linkTimer) return;
    // Mise à jour dans une seconde (début).
    this.linkTimer = setTimeout(() => {
      // Plus de mise à jour prévue.
      this.linkTimer = null;
      // Globe sans la main : pas de lien.
      if (!this.engine.cesiumHold) return;
      // Position de la caméra.
      const p = this.cam.positionCartographic, deg = this.Cesium.Math.toDegrees;
      // Ancre de la vue.
      const hash = formatViewHash({ lat: deg(p.latitude), lon: deg(p.longitude), altM: p.height, heading: deg(this.cam.heading), pitch: deg(this.cam.pitch) });
      // Adresse mise à jour, et publiée dans le HUD (bouton « Copier le lien »).
      if (hash) { setViewHash(hash); this.engine.hud?.set({ viewLink: globalThis.location?.href ?? '' }); }
    // Fin de la mise à jour.
    }, VIEW_LINK_MS);
  // Fin de scheduleViewLink.
  }

  /** Nom du lieu au centre de l'écran (altitude en km), ou chaîne vide sans ville chargée. */
  // placeUnderView : l'altitude (début).
  placeUnderView(km) {
    // Villes Natural Earth du moteur (étiquettes) : sans elles, rien.
    const cities = this.engine.worldCities;
    // Aucune : rien.
    if (!cities?.length) return '';
    // Instant présent.
    const now = performance.now();
    // Calculé il y a moins de 250 ms : même texte (publishHud est appelé à chaque image en mouvement).
    if (this.placeAt !== undefined && now - this.placeAt < 250) return this.placeLast;
    // Noté.
    this.placeAt = now;
    // Point du sol au centre de l'écran, en degrés.
    const c = this.Cesium.Cartographic.fromCartesian(this.center());
    // Texte du lieu, gardé.
    this.placeLast = placeText(cities, this.Cesium.Math.toDegrees(c.longitude), this.Cesium.Math.toDegrees(c.latitude), km);
    // Renvoyé.
    return this.placeLast;
  // Fin de placeUnderView.
  }

  /** Publie dans le HUD la distance, l'échelle et la boussole, comme la scène three.js. */
  // publishHud : appelé à chaque changement de caméra (début).
  publishHud() {
    // Le HUD du moteur.
    const hud = this.engine.hud;
    // Sans HUD : rien.
    if (!hud) return;
    // Altitude en km.
    const km = this.altitudeM / 1000;
    // Distance mise en forme.
    const distance = formatDistanceKm(km);
    // Nom de l'astre.
    const name = this.body.name ?? this.body.id;
    // Cap en radians.
    const heading = this.cam.heading;
    // Terre : lieu sous le point visé (ville, région, pays selon l'altitude), d'après les villes déjà chargées.
    const place = this.body.id === 'earth' ? this.placeUnderView(km) : '';
    // Publication : distance, lieu, échelle, boussole (nord de l'astre, à l'écran à −cap).
    hud.set({ zoomText: place ? `${name} · ${distance} · ${place}` : `${name} · ${distance}`, zoomShort: distance, scaleText: scaleLevel(km, { earth: this.body.id === 'earth' }), compass: { angle: -heading, bearing: -heading, system: false } });
    // Lien de la vue mis à jour.
    this.scheduleViewLink();
  // Fin de publishHud.
  }
// Fin de la classe CesiumCamera.
}
