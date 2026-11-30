/**
 * Calque 3D du métro, du RER et du Transilien sur le globe CesiumJS de la Terre, affiché seulement quand un
 * itinéraire en transports est calculé (barre d'itinéraire) : uniquement la partie empruntée de chaque ligne.
 *
 *  - Voies : la partie empruntée est tracée par le calque de l'itinéraire (route.layer.js), à sa vraie profondeur.
 *  - Stations desservies pendant le trajet : un point blanc cerclé, et leur nom en s'approchant (< 6 km d'altitude).
 *    Toucher une station affiche ses prochains passages, calculés (aucune API) ; toucher ailleurs ferme le panneau.
 *  - Rames en 3D à taille réelle (train.model.js) : voiture par voiture (caisse, vitres, portes, livrée, toit, bogies,
 *    cabines), chacune posée sur ses bogies et orientée selon la voie, donc dans les courbes ; la rame roule entre les stations (profil d'accélération et de freinage, arrêts plus longs dans les
 *    grandes correspondances, fréquences de chaque ligne selon l'heure de Paris : metro.motion.js). En tunnel, la rame
 *    reste visible en translucide à travers le sol. De loin (au-dessus de 6 km), un simple point de couleur. Seules les
 *    rames de la mission empruntée, sur la partie empruntée (et les 2 km qui précèdent la montée), sont affichées.
 *
 * Le réseau est demandé au serveur (GET /api/v1/metro/reseau) au premier itinéraire en transports.
 */
import { kmAt, pointAtKm, profileOf, stationLinesOf, timetable, trainsOnPattern } from './metro.motion.js';
import { boardText, calcPassages, stationKey } from './metro.live.js';
import { getRoute, subscribeRoute } from './route.store.js';
import { GroundHeights, flatTerrain } from './ground.js';
import { TRAIN_COLORS, carKm, carParts, stockOf } from './train.model.js';

/** Zone du métro (degrés) et altitude de la caméra sous laquelle le calque s'affiche (m). */
export const METRO_BBOX = Object.freeze({ west: 1.4, south: 48.1, east: 3.6, north: 49.25 }); // Île-de-France (RER, Transilien)
export const SHOW_BELOW_M = 120_000;
/** Altitude sous laquelle les noms des stations apparaissent (m). */
export const NAMES_BELOW_M = 6_000;
/** Altitude sous laquelle les rames sont dessinées en 3D (au-dessus : un point) (m). */
export const TRAINS_3D_BELOW_M = 6_000;
/** Hauteur moyenne du sol de Paris au-dessus de l'ellipsoïde quand le relief est affiché (altitude ≈ 35 m + géoïde ≈ 45 m). */
export const PARIS_GROUND_M = 80;
/** Opacité d'une rame vue à travers le sol (en tunnel). */
const TUNNEL_ALPHA = 0.45;

/** La caméra est-elle au-dessus de la zone du métro, assez bas ? */
export function cameraOverMetro(lonDeg, latDeg, heightM) {
  const b = METRO_BBOX, m = 0.25;
  return heightM < SHOW_BELOW_M && lonDeg > b.west - m && lonDeg < b.east + m && latDeg > b.south - m && latDeg < b.north + m;
}

/** Avance (km) avant la station de montée où les rames qui arrivent sont déjà affichées. */
const APPROACH_KM = 2;

/** Parties empruntées d'un itinéraire : [{ line, patternId, fromKm, toKm, stops (noms) }]. */
export function routeRides(route) {
  return (route?.segments ?? [])
    .filter((s) => s.mode === 'metro' && s.line != null && s.patternId)
    .map((s) => ({ line: String(s.line), patternId: s.patternId, fromKm: Number(s.fromKm) || 0, toKm: Number(s.toKm) || 0, stops: (s.stops ?? []).map((x) => x.name) }));
}
const ridesKey = (rides) => rides.map((r) => `${r.patternId}:${r.fromKm}-${r.toKm}`).join('|');

/** Lignes de transport d'un itinéraire (identifiants : « 4 », « rer-b », « tn-h »). */
export function routeLines(route) {
  return new Set((route?.segments ?? []).filter((s) => s.mode === 'metro' && s.line != null).map((s) => String(s.line)));
}

// Gabarits et modèle 3D des rames (taille réelle, voiture par voiture) : train.model.js.
export { trainSize } from './train.model.js';

export class MetroLayer {
  /**
   * @param {{ Cesium: object, viewer: object, ellipsoid: object, load: () => Promise<object> }} o
   *   load : lit le réseau (GET /api/v1/metro/reseau).
   */
  constructor({ Cesium, viewer, ellipsoid, load }) {
    Object.assign(this, { Cesium, viewer, ellipsoid, load });
    this.selected = null; // { station, drawnAt }
    this.handler = null;
    this.network = null;
    this.loading = false;
    this.failedAt = 0;
    this.built = null;
    this.visible = false;
    this.groundM = null;
    // Hauteur réelle du sol sous chaque gare et chaque rame (relief chargé du globe ; avant : 80 m partout).
    this.ground = new GroundHeights({ Cesium, viewer, fallbackM: PARIS_GROUND_M });
    // Parties empruntées de l'itinéraire en cours : rien n'est affiché sans itinéraire en transports.
    this.rides = routeRides(getRoute());
    this.unsubscribe = subscribeRoute((route) => {
      const next = routeRides(route);
      if (ridesKey(next) === ridesKey(this.rides)) return;
      this.rides = next;
      this.unselect();
      this.destroyBuilt();
      this.viewer?.scene?.requestRender();
    });
  }

  /** À chaque image du globe : affiche ou cache, charge le réseau, fait rouler les rames à l'heure `ms`. */
  update(ms) {
    const { Cesium, viewer } = this;
    if (!this.rides.length) { this.show(false); return; }
    const c = viewer.camera.positionCartographic;
    const over = cameraOverMetro(Cesium.Math.toDegrees(c.longitude), Cesium.Math.toDegrees(c.latitude), c.height);
    if (!over) { this.show(false); return; }
    if (!this.network) { this.fetch(); return; }
    // Relief affiché ou non : les lignes suivent la hauteur du sol (reconstruites si elle change).
    // Relief allumé ou éteint : tout est reconstruit sur le nouveau sol.
    const ground = flatTerrain(Cesium, viewer) ? 0 : 1;
    if (!this.built || ground !== this.groundM) { this.destroyBuilt(); this.ground.clear(); this.groundM = ground; this.build(); }
    this.show(true);
    this.moveTrains(ms, c.height < TRAINS_3D_BELOW_M);
    // Minutes du panneau à jour (toutes les 10 s).
    if (this.selected && Date.now() - (this.selected.drawnAt ?? 0) > 10_000) this.drawBoard();
    viewer.scene.requestRender();
  }

  fetch() {
    if (this.loading || Date.now() - this.failedAt < 60_000) return;
    this.loading = true;
    Promise.resolve().then(() => this.load()).then((net) => { if (net?.lines?.length) this.network = net; else this.failedAt = Date.now(); })
      .catch(() => { this.failedAt = Date.now(); })
      .finally(() => { this.loading = false; });
  }

  /** Construit les stations desservies pendant le trajet et les réservoirs de rames des parties empruntées. */
  build() {
    const { Cesium, viewer, ellipsoid, network, rides } = this;
    const scene = viewer.scene;
    // Stations desservies pendant le trajet (montée, arrêts intermédiaires, descente, correspondances).
    const served = new Set(rides.flatMap((r) => r.stops.map(stationKey)));
    // Gares et noms collés au relief (hauteur relative au sol : négative pour une gare souterraine).
    const stations = scene.primitives.add(new Cesium.BillboardCollection({ scene }));
    const labels = scene.primitives.add(new Cesium.LabelCollection({ scene }));
    const onGround = Cesium.HeightReference.RELATIVE_TO_GROUND;
    const ring = Cesium.Color.fromCssColorString('#0b1020');
    for (const s of network.stations) {
      if (!served.has(stationKey(s.name))) continue;
      const position = Cesium.Cartesian3.fromDegrees(s.lon, s.lat, s.h, ellipsoid);
      const size = s.lines.length > 1 ? 11 : 9;
      stations.add({ id: { metroStation: s.id }, position, image: stationDot(), width: size, height: size, heightReference: onGround, disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 40_000) });
      labels.add({
        position, text: s.name, font: '500 12px "Google Sans", system-ui, sans-serif', fillColor: Cesium.Color.WHITE, outlineColor: ring, outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE, verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -9),
        heightReference: onGround, disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, NAMES_BELOW_M),
      });
    }
    // Rames : seulement la mission empruntée, sur la partie empruntée.
    const points = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    const linesAt = stationLinesOf(network);
    const patterns = [];
    for (const ride of rides) {
      const line = network.lines.find((l) => String(l.id) === ride.line);
      const pat = line?.patterns.find((x) => x.id === ride.patternId);
      if (!pat) continue;
      const p = profileOf(line.id), color = Cesium.Color.fromCssColorString(line.color);
      patterns.push({ line: String(line.id), pat, tt: timetable(pat.stops, p, linesAt), p, color, fromKm: ride.fromKm - APPROACH_KM, toKm: ride.toKm });
    }
    const board = scene.primitives.add(new Cesium.LabelCollection());
    this.built = { tunnels: [], stations, labels, points, pointPool: [], boxes: new Map(), patterns, board };
    this.listen();
    if (this.selected) this.drawBoard();
  }

  /**
   * Une voiture 3D (ligne `line`, couleur de livrée `color`, rôle 'head' | 'mid' | 'tail'), ajoutée à la scène,
   * cachée : caisse, vitres, portes, livrée, toit, bogies, cabine (train.model.js), à taille réelle. Ses pièces sont
   * fusionnées en un seul objet CesiumJS, déplacé d'un bloc (modelMatrix). En tunnel (caché par le sol), elle reste
   * visible en translucide, à la couleur de la ligne.
   */
  makeCar(line, color, role) {
    const { Cesium, viewer } = this;
    const C = Cesium, s = stockOf(line);
    const colorOf = (k) => (k === 'line' ? color : C.Color.fromCssColorString(TRAIN_COLORS[k]));
    const instances = carParts(s, role).map(({ size, at, color: k }) => new C.GeometryInstance({
      geometry: C.BoxGeometry.fromDimensions({ dimensions: new C.Cartesian3(size[0], size[1], size[2]), vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }),
      modelMatrix: C.Matrix4.fromTranslation(new C.Cartesian3(at[0], at[1], at[2])),
      attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(colorOf(k)) },
    }));
    return viewer.scene.primitives.add(new C.Primitive({
      geometryInstances: instances, asynchronous: false, show: false,
      appearance: new C.PerInstanceColorAppearance({ closed: true, translucent: false }),
      depthFailAppearance: new C.MaterialAppearance({ material: C.Material.fromType('Color', { color: color.withAlpha(TUNNEL_ALPHA) }), materialSupport: C.MaterialAppearance.MaterialSupport.BASIC, translucent: true, closed: true }),
    }));
  }

  /**
   * Repère d'une rame : origine au milieu de la rame (posée sur la voie), axe X le long de la voie (cap `headingDeg`,
   * depuis le nord), axe Z vers le haut. Écrit dans `out` (Matrix4).
   */
  frameAt(lon, lat, h, headingDeg, out) {
    const C = this.Cesium, s = this.scratch ??= {
      pos: new C.Cartesian3(), enu: new C.Matrix4(), col: new C.Cartesian4(), e: new C.Cartesian3(), n: new C.Cartesian3(), u: new C.Cartesian3(), f: new C.Cartesian3(), l: new C.Cartesian3(),
    };
    const P = C.Cartesian3.fromDegrees(lon, lat, h, this.ellipsoid, s.pos);
    C.Transforms.eastNorthUpToFixedFrame(P, this.ellipsoid, s.enu);
    const col = (i, o) => { C.Matrix4.getColumn(s.enu, i, s.col); return C.Cartesian3.fromElements(s.col.x, s.col.y, s.col.z, o); };
    col(0, s.e); col(1, s.n); col(2, s.u);
    const a = (headingDeg * Math.PI) / 180;
    // Avant : est·sin(cap) + nord·cos(cap) ; gauche : haut × avant.
    C.Cartesian3.add(C.Cartesian3.multiplyByScalar(s.e, Math.sin(a), s.f), C.Cartesian3.multiplyByScalar(s.n, Math.cos(a), s.l), s.f);
    C.Cartesian3.normalize(s.f, s.f);
    C.Cartesian3.cross(s.u, s.f, s.l);
    const f = s.f, l = s.l, u = s.u;
    return C.Matrix4.fromArray([f.x, f.y, f.z, 0, l.x, l.y, l.z, 0, u.x, u.y, u.z, 0, P.x, P.y, P.z, 1], 0, out);
  }

  /** Place chaque rame à l'heure `ms` : boîte 3D de près (`near`), point de loin. */
  moveTrains(ms, near) {
    const { Cesium, ellipsoid } = this, b = this.built;
    const used = new Map(); // ligne → nombre de boîtes utilisées
    let n = 0;
    const scratch = new Cesium.Cartesian3();
    for (const { line, pat, tt, p, color, fromKm, toKm } of b.patterns) {
      for (const tau of trainsOnPattern(tt, ms, line)) {
        const at = kmAt(pat.stops, tt, tau, p);
        // Hors de la partie empruntée : pas affichée.
        if (at.km < fromKm || at.km > toKm) continue;
        const pt = pointAtKm(pat.path, pat.pathKm, at.km);
        // Sur le vrai sol (relief chargé), à la profondeur du tunnel ou à la hauteur du viaduc.
        const h = pt.h + this.ground.at(pt.lon, pt.lat) + (pt.h === 0 ? 1 : 0);
        if (near) {
          // Chaque voiture à sa place sur la voie, orientée selon la voie à cet endroit : la rame suit les courbes.
          const stock = stockOf(line);
          for (let i = 0; i < stock.cars; i++) {
            const role = i === 0 ? 'head' : i === stock.cars - 1 ? 'tail' : 'mid';
            const key = `${line}|${role}`;
            let pool = b.boxes.get(key);
            if (!pool) { pool = []; b.boxes.set(key, pool); }
            const k = used.get(key) ?? 0;
            const car = pool[k] ?? (pool[k] = this.makeCar(line, color, role));
            used.set(key, k + 1);
            // Bogies avant et arrière sur la voie ; la caisse est posée entre les deux (corde de la courbe), orientée
            // de l'arrière vers l'avant, à la hauteur moyenne des deux (pente des trémies et des viaducs suivie).
            const c = carKm(at.km, i, stock), half = (stock.car * 0.35) / 1000;
            const fr = pointAtKm(pat.path, pat.pathKm, c + half), rr = pointAtKm(pat.path, pat.pathKm, c - half);
            const lon = (fr.lon + rr.lon) / 2, lat = (fr.lat + rr.lat) / 2;
            const hOf = (q) => q.h + this.ground.at(q.lon, q.lat) + (q.h === 0 ? 0.3 : 0); // roues sur le sol (0,3 m : pas de scintillement)
            const heading = fr.lon === rr.lon && fr.lat === rr.lat ? (fr.heading ?? 0) : bearingDeg(rr, fr);
            this.frameAt(lon, lat, (hOf(fr) + hOf(rr)) / 2, heading, car.modelMatrix);
            car.show = true;
          }
        } else {
          let point = b.pointPool[n];
          if (!point) {
            point = b.points.add({ pixelSize: 9, outlineColor: Cesium.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(2_000, 1.4, 60_000, 0.6) });
            b.pointPool.push(point);
          }
          point.show = true;
          point.color = color;
          point.pixelSize = line.startsWith('rer-') || line.startsWith('tn-') ? 11 : 9;
          point.position = Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat, h + 2, ellipsoid, scratch);
          n++;
        }
      }
    }
    for (let i = n; i < b.pointPool.length; i++) b.pointPool[i].show = false;
    for (const [key, pool] of b.boxes) for (let i = used.get(key) ?? 0; i < pool.length; i++) pool[i].show = false;
    // Rames affichées : points + voitures de tête.
    this.trainCount = n + [...used].filter(([key]) => key.endsWith('|head')).reduce((x, [, v]) => x + v, 0);
  }

  /** Écoute les touchers sur le globe : une station → ses prochains passages ; ailleurs → ferme le panneau. */
  listen() {
    if (this.handler) return;
    const { Cesium, viewer } = this;
    this.handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    this.handler.setInputAction((ev) => {
      if (!this.visible || !this.network) return;
      const picked = viewer.scene.pick(ev.position);
      const key = picked?.id?.metroStation;
      if (key) this.select(key);
      else if (this.selected) this.unselect();
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }

  /** Affiche les prochains passages (calculés) d'une station. */
  select(key) {
    const station = this.network?.stations.find((s) => s.id === key);
    if (!station) return;
    this.selected = { station, drawnAt: 0 };
    this.drawBoard();
  }

  unselect() {
    this.selected = null;
    this.built?.board.removeAll();
    this.viewer?.scene?.requestRender();
  }

  /** Dessine le panneau de la station touchée (minutes recalculées à chaque appel). */
  drawBoard() {
    const { Cesium, ellipsoid } = this, b = this.built, sel = this.selected;
    if (!b || !sel) return;
    const s = sel.station, now = Date.now();
    const text = boardText(s.name, calcPassages(b.patterns, s.id, now, { max: 12 }), now);
    b.board.removeAll();
    b.board.add({
      position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, s.h + this.ground.at(s.lon, s.lat), ellipsoid), text,
      font: '500 13px "Google Sans", system-ui, sans-serif', fillColor: Cesium.Color.WHITE,
      showBackground: true, backgroundColor: Cesium.Color.fromCssColorString('#0b1020').withAlpha(0.88), backgroundPadding: new Cesium.Cartesian2(10, 7),
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -16), disableDepthTestDistance: Number.POSITIVE_INFINITY,
    });
    sel.drawnAt = now;
    this.viewer.scene.requestRender();
  }

  show(on) {
    if (on === this.visible || !this.built) { this.visible = on && Boolean(this.built); return; }
    const b = this.built;
    for (const t of b.tunnels) t.show = on;
    b.stations.show = on; b.labels.show = on; b.points.show = on; b.board.show = on;
    if (!on) for (const pool of b.boxes.values()) for (const box of pool) box.show = false;
    if (!on && this.selected) this.unselect();
    this.visible = on;
    this.viewer.scene.requestRender();
  }

  destroyBuilt() {
    const b = this.built, prims = this.viewer?.scene?.primitives;
    if (!b || !prims) { this.built = null; return; }
    for (const t of b.tunnels) prims.remove(t);
    for (const pool of b.boxes.values()) for (const box of pool) prims.remove(box);
    prims.remove(b.stations); prims.remove(b.labels); prims.remove(b.points); prims.remove(b.board);
    this.built = null;
    this.visible = false;
  }

  destroy() {
    this.unsubscribe?.();
    this.selected = null;
    try { this.handler?.destroy(); } catch { /* déjà détruit */ }
    this.handler = null;
    try { this.destroyBuilt(); } catch { /* globe déjà détruit */ }
  }
}

/** Pastille blanche cerclée de sombre d'une gare, dessinée une seule fois. */
let STATION_DOT = null;
function stationDot() {
  if (STATION_DOT) return STATION_DOT;
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(12, 12, 11, 0, Math.PI * 2); g.fillStyle = '#0b1020'; g.fill();
  g.beginPath(); g.arc(12, 12, 8, 0, Math.PI * 2); g.fillStyle = '#FFFFFF'; g.fill();
  STATION_DOT = c;
  return c;
}

/** Cap (degrés depuis le nord) du point `a` vers le point `b` (lon, lat en degrés), sur de courtes distances. */
function bearingDeg(a, b) {
  const k = Math.cos((a.lat * Math.PI) / 180);
  return ((Math.atan2((b.lon - a.lon) * k, b.lat - a.lat) * 180) / Math.PI + 360) % 360;
}
