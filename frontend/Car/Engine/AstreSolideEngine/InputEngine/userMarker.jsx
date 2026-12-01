// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe lonLatToVec, la conversion d'une longitude et d'une latitude en vecteur, depuis ephemeris.
import { lonLatToVec } from '../OrbitEngine/ephemeris.jsx';
// Importe le rayon de la Terre en mètres, depuis gps.
import { EARTH_RADIUS_M } from './gps.jsx';
// Importe la taille minimale de la Terre à l'écran et les fonctions de calcul du repère, depuis userMarkerMath.
import { EARTH_MIN_PX, aboveHorizon, accuracyRadiusPx, apparentRadiusPx, metersPerPixel, validHeading } from './userMarkerMath.jsx';
// Importe la sphère de position : axes du téléphone et dessin.
import { drawBall, levelAxes } from './positionBall.jsx';

// Vecteur de travail.
const v3 = new THREE.Vector3();
// Matrice de travail.
const inv = new THREE.Matrix4();

/** Diamètre de la sphère à l'écran (pixels CSS). */
export const BALL_PX = 40;

/**
 * Position de l'utilisateur sur la Terre : une sphère qui montre vers où pointe le haut du téléphone (cap, hauteur,
 * bascule : voir positionBall.jsx), avec le halo de précision du GPS. Un seul élément HTML déplacé par transformation
 * (pas de mise en page) ; la sphère n'est redessinée que lorsque l'orientation change. Placée par la scène three.js
 * (update) ou par le globe CesiumJS (place), selon celui qui tient l'écran.
 */
export class UserMarker {
  // Constructeur : crée l'élément du repère dans `parent`.
  constructor({ parent }) {
    const el = document.createElement('div');
    el.className = 'user-marker';
    el.setAttribute('aria-hidden', 'true');
    // Halo de précision, puis la sphère (un canevas).
    el.innerHTML = '<i class="user-marker-halo"></i><canvas class="user-marker-ball"></canvas>';
    el.style.display = 'none';
    parent.appendChild(el);
    this.el = el;
    this.halo = el.children[0];
    this.ball = el.children[1];
    // Canevas à la finesse de l'écran (au plus 3 pixels par pixel CSS).
    this.ballSize = Math.round(BALL_PX * Math.min(3, Math.max(1, globalThis.devicePixelRatio || 1)));
    this.ball.width = this.ball.height = this.ballSize;
    this.position = null;
    this.shown = false;
    // Axes du téléphone : ceux du gyroscope s'il en donne, sinon à plat vers le cap du GPS.
    this.gyro = null;
    this.axes = levelAxes(0);
    this.drawn = false;
    this.last = { x: NaN, y: NaN, halo: -1 };
  // Fin du constructeur.
  }

  /** Pose le repère ({ lat, lon, accuracyM?, headingDeg?, live? }) ou l'enlève (null). `live` : position suivie en direct. */
  set(position) {
    const lat = Number(position?.lat), lon = Number(position?.lon);
    this.el.classList.toggle('is-live', Boolean(position?.live));
    if (!position || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      this.position = null;
      this.hide();
      return;
    }
    this.position = {
      lat, lon,
      lv: lonLatToVec([lon, lat]),
      accuracyM: Number(position.accuracyM) > 0 ? Number(position.accuracyM) : 0,
      heading: validHeading(position.headingDeg),
    };
    // Sans gyroscope : la sphère montre le cap du GPS, téléphone supposé à plat.
    if (!this.gyro) this.setAxes(null);
  // Fin de set.
  }

  /**
   * Orientation du téléphone : ses trois axes dans le repère du monde (positionBall.deviceAxes), ou null quand le
   * gyroscope ne donne rien (la sphère revient au cap du GPS). La sphère est redessinée.
   */
  setAxes(axes) {
    this.gyro = axes || null;
    this.axes = this.gyro ?? levelAxes(this.position?.heading ?? 0);
    this.drawn = false;
    if (this.shown) this.draw();
  // Fin de setAxes.
  }

  /** Dessine la sphère si son orientation a changé depuis le dernier dessin. */
  draw() {
    if (this.drawn) return;
    const ctx = this.ball.getContext?.('2d');
    if (!ctx) return;
    drawBall(ctx, this.ballSize, this.axes);
    this.drawn = true;
  // Fin de draw.
  }

  // hide : cache le repère.
  hide() {
    if (!this.shown) return;
    this.shown = false;
    this.el.style.display = 'none';
  // Fin de hide.
  }

  /**
   * Place le repère à l'écran : centre (x, y) en pixels CSS et rayon du halo de précision (0 : pas de halo). Les
   * styles ne sont réécrits que lorsqu'ils changent.
   */
  place(x, y, haloPx = 0) {
    const last = this.last;
    if (!this.shown) { this.shown = true; this.el.style.display = ''; }
    this.draw();
    if (x !== last.x || y !== last.y) {
      last.x = x; last.y = y;
      this.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
    if (haloPx !== last.halo) {
      last.halo = haloPx;
      this.halo.style.display = haloPx ? '' : 'none';
      if (haloPx) this.halo.style.width = this.halo.style.height = `${haloPx * 2}px`;
    }
  // Fin de place.
  }

  // update : place le repère d'après la caméra de la scène three.js.
  update({ cam, W, H, earthMesh, hidden = false }) {
    const p = this.position;
    if (!p) return;
    if (hidden) { this.hide(); return; }
    earthMesh.updateWorldMatrix(true, false);
    const world = earthMesh.matrixWorld;
    // Caméra dans le repère de la Terre (rayon 1).
    v3.copy(cam.position).applyMatrix4(inv.copy(world).invert());
    const camDistance = v3.length();
    // Derrière l'horizon, ou Terre trop petite à l'écran : caché.
    if (!aboveHorizon(p.lv.dot(v3)) || apparentRadiusPx(camDistance, cam.fov, H) < EARTH_MIN_PX) { this.hide(); return; }
    const toPointM = v3.sub(p.lv).length() * EARTH_RADIUS_M;
    v3.copy(p.lv).applyMatrix4(world).project(cam);
    if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) { this.hide(); return; }
    // Position à l'écran, au demi-pixel.
    const x = Math.round(((v3.x + 1) / 2) * W * 2) / 2, y = Math.round(((1 - v3.y) / 2) * H * 2) / 2;
    this.place(x, y, accuracyRadiusPx(p.accuracyM, metersPerPixel(toPointM, cam.fov, H)));
  // Fin de update.
  }

  // dispose : retire l'élément.
  dispose() { this.el.remove(); }
// Fin de UserMarker.
}
