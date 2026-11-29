/**
 * Calque 3D du métro, du RER et du Transilien sur le globe CesiumJS de la Terre, affiché seulement quand un
 * itinéraire en transports est calculé (barre d'itinéraire) : uniquement les lignes de cet itinéraire.
 *
 *  - Lignes : chaque ligne de l'itinéraire tracée à sa vraie profondeur (tunnels sous le sol, viaducs au-dessus) ; à
 *    travers le sol, la partie cachée reste visible en pointillés de la couleur de la ligne.
 *  - Stations de ces lignes : un point blanc cerclé, et leur nom en s'approchant (< 6 km d'altitude). Toucher une
 *    station affiche ses prochains passages, calculés (aucune API) ; toucher ailleurs ferme le panneau.
 *  - Rames en 3D : une boîte de la taille réelle de la rame (longueur, largeur, hauteur selon la ligne), orientée le
 *    long de la voie, qui roule entre les stations (profil d'accélération et de freinage, arrêts plus longs dans les
 *    grandes correspondances, fréquences de chaque ligne selon l'heure de Paris : metro.motion.js). En tunnel, la rame
 *    reste visible en translucide à travers le sol. De loin (au-dessus de 6 km), un simple point de couleur.
 *
 * Le réseau est demandé au serveur (GET /api/v1/metro/reseau) au premier itinéraire en transports.
 */
import { kmAt, pointAtKm, profileOf, stationLinesOf, timetable, trainsOnPattern } from './metro.motion.js';
import { boardText, calcPassages } from './metro.live.js';
import { getRoute, subscribeRoute } from './route.store.js';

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

/** Lignes de transport d'un itinéraire (identifiants : « 4 », « rer-b », « tn-h »). */
export function routeLines(route) {
  return new Set((route?.segments ?? []).filter((s) => s.mode === 'metro' && s.line != null).map((s) => String(s.line)));
}

/**
 * Gabarit d'une rame (m) : longueur, largeur, hauteur. Métro : voitures de 15 m (6 sur les lignes 1, 4 et 14, 3 sur
 * les navettes 3bis et 7bis, 5 ailleurs), 2,45 m de large ; RER : 224 m (deux éléments), 2,9 m, 4,3 m (deux niveaux) ;
 * Transilien : 210 m, 2,9 m, 4,3 m.
 */
export function trainSize(line) {
  const id = String(line).toLowerCase();
  if (id.startsWith('rer-')) return { length: 224, width: 2.9, height: 4.3 };
  if (id.startsWith('tn-')) return { length: 210, width: 2.9, height: 4.3 };
  const cars = id === '1' || id === '4' || id === '14' ? 6 : id.endsWith('bis') ? 3 : 5;
  return { length: cars * 15, width: 2.45, height: 3.5 };
}

const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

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
    // Lignes de l'itinéraire en cours : rien n'est affiché sans itinéraire en transports.
    this.focus = routeLines(getRoute());
    this.unsubscribe = subscribeRoute((route) => {
      const next = routeLines(route);
      if (sameSet(next, this.focus)) return;
      this.focus = next;
      this.unselect();
      this.destroyBuilt();
      this.viewer?.scene?.requestRender();
    });
  }

  /** À chaque image du globe : affiche ou cache, charge le réseau, fait rouler les rames à l'heure `ms`. */
  update(ms) {
    const { Cesium, viewer } = this;
    if (!this.focus.size) { this.show(false); return; }
    const c = viewer.camera.positionCartographic;
    const over = cameraOverMetro(Cesium.Math.toDegrees(c.longitude), Cesium.Math.toDegrees(c.latitude), c.height);
    if (!over) { this.show(false); return; }
    if (!this.network) { this.fetch(); return; }
    // Relief affiché ou non : les lignes suivent la hauteur du sol (reconstruites si elle change).
    const ground = viewer.terrainProvider instanceof Cesium.EllipsoidTerrainProvider ? 0 : PARIS_GROUND_M;
    if (!this.built || ground !== this.groundM) { this.destroyBuilt(); this.groundM = ground; this.build(); }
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

  /** Construit les lignes de l'itinéraire, leurs stations et les réservoirs de rames. */
  build() {
    const { Cesium, viewer, ellipsoid, network, focus } = this, g = this.groundM;
    const scene = viewer.scene;
    const lines = network.lines.filter((l) => focus.has(String(l.id)));
    const tunnels = [];
    for (const line of lines) {
      const color = Cesium.Color.fromCssColorString(line.color);
      // Une seule fois par tracé : les deux sens d'une mission empruntent les mêmes voies.
      const seen = new Set();
      const instances = [];
      const heavy = line.mode === 'rer' || line.mode === 'transilien';
      for (const pat of line.patterns) {
        const sig = [pat.from, pat.to].sort().join('|');
        if (seen.has(sig)) continue;
        seen.add(sig);
        const flat = [];
        // Voies au sol (RER, Transilien en banlieue) : 3 m au-dessus, pour ne pas se fondre dans le relief.
        for (const p of pat.path) flat.push(p[0], p[1], p[2] + g + (p[2] === 0 ? 3 : 0));
        instances.push(new Cesium.GeometryInstance({
          geometry: new Cesium.PolylineGeometry({ positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat, ellipsoid), width: heavy ? 5 : 4, vertexFormat: Cesium.PolylineMaterialAppearance.VERTEX_FORMAT, arcType: Cesium.ArcType.NONE }),
        }));
      }
      if (!instances.length) continue;
      tunnels.push(scene.primitives.add(new Cesium.Primitive({
        geometryInstances: instances, asynchronous: false,
        appearance: new Cesium.PolylineMaterialAppearance({ material: Cesium.Material.fromType('Color', { color: color.withAlpha(0.95) }) }),
        // Partie cachée par le sol (tunnel) : pointillés de la couleur de la ligne.
        depthFailAppearance: new Cesium.PolylineMaterialAppearance({ material: Cesium.Material.fromType('PolylineDash', { color: color.withAlpha(0.8), dashLength: 14 }) }),
      })));
    }
    // Stations des lignes de l'itinéraire : points et noms.
    const stations = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    const labels = scene.primitives.add(new Cesium.LabelCollection());
    const ring = Cesium.Color.fromCssColorString('#0b1020');
    for (const s of network.stations) {
      if (!s.lines.some((l) => focus.has(String(l)))) continue;
      const position = Cesium.Cartesian3.fromDegrees(s.lon, s.lat, s.h + g, ellipsoid);
      stations.add({ id: { metroStation: s.id }, position, pixelSize: s.lines.length > 1 ? 8 : 6, color: Cesium.Color.WHITE, outlineColor: ring, outlineWidth: 1.5, disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 40_000) });
      labels.add({
        position, text: s.name, font: '500 12px "Google Sans", system-ui, sans-serif', fillColor: Cesium.Color.WHITE, outlineColor: ring, outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE, verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -9),
        disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, NAMES_BELOW_M),
      });
    }
    // Rames : points (de loin) et boîtes 3D (de près), recyclés à chaque image ; un réservoir de boîtes par ligne.
    const points = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    const linesAt = stationLinesOf(network);
    const patterns = [];
    for (const line of lines) {
      const p = profileOf(line.id), color = Cesium.Color.fromCssColorString(line.color);
      for (const pat of line.patterns) patterns.push({ line: String(line.id), pat, tt: timetable(pat.stops, p, linesAt), p, color });
    }
    const board = scene.primitives.add(new Cesium.LabelCollection());
    this.built = { tunnels, stations, labels, points, pointPool: [], boxes: new Map(), patterns, board };
    this.listen();
    if (this.selected) this.drawBoard();
  }

  /** Une boîte 3D de rame (ligne `line`, couleur `color`), ajoutée à la scène, cachée. */
  makeBox(line, color) {
    const { Cesium, viewer } = this;
    const { length, width, height } = trainSize(line);
    const geometry = Cesium.BoxGeometry.fromDimensions({ dimensions: new Cesium.Cartesian3(length, width, height), vertexFormat: Cesium.MaterialAppearance.MaterialSupport.BASIC.vertexFormat });
    const prim = viewer.scene.primitives.add(new Cesium.Primitive({
      geometryInstances: new Cesium.GeometryInstance({ geometry }), asynchronous: false, show: false,
      appearance: new Cesium.MaterialAppearance({ material: Cesium.Material.fromType('Color', { color }), materialSupport: Cesium.MaterialAppearance.MaterialSupport.BASIC, closed: true, faceForward: true }),
      // En tunnel (caché par le sol) : la rame reste visible en translucide.
      depthFailAppearance: new Cesium.MaterialAppearance({ material: Cesium.Material.fromType('Color', { color: color.withAlpha(TUNNEL_ALPHA) }), materialSupport: Cesium.MaterialAppearance.MaterialSupport.BASIC, translucent: true, closed: true }),
    }));
    prim.trainHeight = height;
    return prim;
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
    const { Cesium, ellipsoid } = this, b = this.built, g = this.groundM;
    const used = new Map(); // ligne → nombre de boîtes utilisées
    let n = 0;
    const scratch = new Cesium.Cartesian3();
    for (const { line, pat, tt, p, color } of b.patterns) {
      for (const tau of trainsOnPattern(tt, ms, line)) {
        const at = kmAt(pat.stops, tt, tau, p);
        const pt = pointAtKm(pat.path, pat.pathKm, at.km);
        const h = pt.h + g + (pt.h === 0 ? 1 : 0);
        if (near) {
          let pool = b.boxes.get(line);
          if (!pool) { pool = []; b.boxes.set(line, pool); }
          const k = used.get(line) ?? 0;
          const box = pool[k] ?? (pool[k] = this.makeBox(line, color));
          used.set(line, k + 1);
          this.frameAt(pt.lon, pt.lat, h + box.trainHeight / 2, pt.heading ?? 0, box.modelMatrix);
          box.show = true;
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
    for (const [line, pool] of b.boxes) for (let i = used.get(line) ?? 0; i < pool.length; i++) pool[i].show = false;
    this.trainCount = n + [...used.values()].reduce((x, y) => x + y, 0);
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
      position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, s.h + this.groundM, ellipsoid), text,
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
