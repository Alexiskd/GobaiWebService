/**
 * Calque 3D du métro, du RER et du Transilien sur le globe CesiumJS de la Terre (même style que les autres calques : couleurs des lignes,
 * traits fins, rien à cocher — il s'allume tout seul au-dessus de Paris).
 *
 *  - Tunnels : chaque ligne tracée à sa vraie profondeur (tunnels sous le sol, viaducs au-dessus) ; à travers le sol,
 *    la partie cachée reste visible en pointillés de la couleur de la ligne (on « voit » les tunnels sous la ville).
 *  - Stations : un point blanc cerclé, et leur nom en s'approchant (< 6 km d'altitude).
 *  - Rames : un point de la couleur de la ligne qui roule réellement entre les stations (profil d'accélération et de
 *    freinage, arrêts en station, fréquences selon l'heure de Paris : metro.motion.js), visibles à travers le sol.
 *  - Horaires : toucher une station affiche ses prochains passages, calculés pour toutes les lignes, en direct (API RATP
 *    sans clé, rafraîchie toutes les 30 s) quand elle répond ; les rames sont alors recalées sur les heures annoncées
 *    (metro.live.js). Toucher ailleurs ferme le panneau.
 *
 * Le réseau est demandé au serveur (GET /api/v1/metro/reseau) la première fois que la caméra s'approche de Paris.
 */
import { kmAt, pointAtKm, profileOf, timetable, trainsOnPattern } from './metro.motion.js';
import { boardText, calcPassages, liveOffsets, mergePassages } from './metro.live.js';

/** Rafraîchissement des passages de la station touchée (ms). */
export const LIVE_REFRESH_MS = 30_000;

/** Zone du métro (degrés) et altitude de la caméra sous laquelle le calque s'affiche (m). */
export const METRO_BBOX = Object.freeze({ west: 1.4, south: 48.1, east: 3.6, north: 49.25 }); // Île-de-France (RER, Transilien)
export const SHOW_BELOW_M = 120_000;
/** Altitude sous laquelle les noms des stations apparaissent (m). */
export const NAMES_BELOW_M = 6_000;
/** Hauteur moyenne du sol de Paris au-dessus de l'ellipsoïde quand le relief est affiché (altitude ≈ 35 m + géoïde ≈ 45 m). */
export const PARIS_GROUND_M = 80;

/** La caméra est-elle au-dessus de la zone du métro, assez bas ? */
export function cameraOverMetro(lonDeg, latDeg, heightM) {
  const b = METRO_BBOX, m = 0.25;
  return heightM < SHOW_BELOW_M && lonDeg > b.west - m && lonDeg < b.east + m && latDeg > b.south - m && latDeg < b.north + m;
}

export class MetroLayer {
  /**
   * @param {{ Cesium: object, viewer: object, ellipsoid: object, load: () => Promise<object>, passages?: (key: string) => Promise<object> }} o
   *   load : lit le réseau (GET /api/v1/metro/reseau) ; passages : prochains passages d'une station
   *   (GET /api/v1/metro/passages/:station).
   */
  constructor({ Cesium, viewer, ellipsoid, load, passages }) {
    Object.assign(this, { Cesium, viewer, ellipsoid, load, passages });
    this.offsets = new Map(); // id de mission → { offsetS, until } (recalage temps réel)
    this.selected = null; // { station, items, source, at, timer }
    this.handler = null;
    this.network = null;
    this.loading = false;
    this.failedAt = 0;
    this.built = null; // { tunnels: Primitive[], stations, labels, trains, patterns }
    this.visible = false;
    this.groundM = null;
  }

  /** À chaque image du globe : affiche ou cache, charge le réseau, fait rouler les rames à l'heure `ms`. */
  update(ms) {
    const { Cesium, viewer } = this;
    const c = viewer.camera.positionCartographic;
    const over = cameraOverMetro(Cesium.Math.toDegrees(c.longitude), Cesium.Math.toDegrees(c.latitude), c.height);
    if (!over) { this.show(false); return; }
    if (!this.network) { this.fetch(); return; }
    // Relief affiché ou non : les tunnels suivent la hauteur du sol (reconstruits si elle change).
    const ground = viewer.terrainProvider instanceof Cesium.EllipsoidTerrainProvider ? 0 : PARIS_GROUND_M;
    if (!this.built || ground !== this.groundM) { this.destroyBuilt(); this.groundM = ground; this.build(); }
    this.show(true);
    this.moveTrains(ms);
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

  /** Construit tunnels, stations et rames. */
  build() {
    const { Cesium, viewer, ellipsoid, network } = this, g = this.groundM;
    const scene = viewer.scene;
    const tunnels = [];
    for (const line of network.lines) {
      const color = Cesium.Color.fromCssColorString(line.color);
      // Une seule fois par tracé : les deux sens d'une mission empruntent les mêmes voies.
      const seen = new Set();
      const instances = [];
      // RER et Transilien : trait plus épais que le métro.
      const train = line.mode === 'rer' || line.mode === 'transilien';
      for (const pat of line.patterns) {
        const sig = [pat.from, pat.to].sort().join('|');
        if (seen.has(sig)) continue;
        seen.add(sig);
        const flat = [];
        // Voies au sol (RER, Transilien en banlieue) : 3 m au-dessus, pour ne pas se fondre dans le relief.
        for (const p of pat.path) flat.push(p[0], p[1], p[2] + g + (p[2] === 0 ? 3 : 0));
        instances.push(new Cesium.GeometryInstance({
          geometry: new Cesium.PolylineGeometry({ positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat, ellipsoid), width: train ? 5 : 4, vertexFormat: Cesium.PolylineMaterialAppearance.VERTEX_FORMAT, arcType: Cesium.ArcType.NONE }),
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
    // Stations : points et noms.
    const stations = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    const labels = scene.primitives.add(new Cesium.LabelCollection());
    const ring = Cesium.Color.fromCssColorString('#0b1020');
    for (const s of network.stations) {
      const position = Cesium.Cartesian3.fromDegrees(s.lon, s.lat, s.h + g, ellipsoid);
      stations.add({ id: { metroStation: s.id }, position, pixelSize: s.lines.length > 1 ? 8 : 6, color: Cesium.Color.WHITE, outlineColor: ring, outlineWidth: 1.5, disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 40_000) });
      labels.add({
        position, text: s.name, font: '500 12px "Google Sans", system-ui, sans-serif', fillColor: Cesium.Color.WHITE, outlineColor: ring, outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE, verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -9),
        disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, NAMES_BELOW_M),
      });
    }
    // Rames : un réservoir de points recyclés à chaque image.
    const trains = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    const patterns = [];
    for (const line of network.lines) {
      const p = profileOf(line.id), color = Cesium.Color.fromCssColorString(line.color);
      const size = line.mode === 'rer' || line.mode === 'transilien' ? 11 : 9;
      for (const pat of line.patterns) patterns.push({ line: line.id, pat, tt: timetable(pat.stops, p), p, color, size });
    }
    // Panneau des prochains passages de la station touchée.
    const board = scene.primitives.add(new Cesium.LabelCollection());
    this.built = { tunnels, stations, labels, trains, patterns, pool: [], board };
    this.listen();
    if (this.selected) this.drawBoard();
  }

  /** Écoute les touchers sur le globe : une station → ses passages en direct ; ailleurs → ferme le panneau. */
  listen() {
    if (this.handler || !this.passages) return;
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

  /** Affiche et rafraîchit les passages d'une station. */
  select(key) {
    const station = this.network.stations.find((s) => s.id === key);
    if (!station) return;
    this.unselect();
    const sel = { station, live: [], at: 0, timer: null };
    this.selected = sel;
    const refresh = () => {
      Promise.resolve().then(() => this.passages(station.id)).then((r) => {
        if (this.selected !== sel) return;
        sel.live = r?.items ?? []; sel.at = Date.now();
        if (sel.live.length && this.built) {
          for (const [id, o] of liveOffsets(this.built.patterns, station.id, sel.live, Date.now())) this.offsets.set(id, o);
        }
        this.drawBoard();
      }, () => { /* pas de direct : les horaires calculés restent */ });
    };
    refresh();
    sel.timer = setInterval(refresh, LIVE_REFRESH_MS);
    this.drawBoard();
  }

  unselect() {
    if (this.selected?.timer) clearInterval(this.selected.timer);
    this.selected = null;
    this.built?.board.removeAll();
    this.viewer?.scene?.requestRender();
  }

  /** Dessine le panneau de la station touchée (minutes recalculées à chaque appel). */
  drawBoard() {
    const { Cesium, ellipsoid } = this, b = this.built, sel = this.selected;
    if (!b || !sel) return;
    const s = sel.station;
    // Horaires calculés pour toutes les lignes (recalés si le direct a répondu), remplacés par le direct là où il existe.
    const now = Date.now();
    const calc = calcPassages(b.patterns, s.id, now, { offsets: this.offsets, max: 12 });
    const text = boardText(s.name, mergePassages(sel.live, calc), now);
    b.board.removeAll();
    b.board.add({
      position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat, s.h + this.groundM, ellipsoid), text,
      font: '500 13px "Google Sans", system-ui, sans-serif', fillColor: Cesium.Color.WHITE,
      showBackground: true, backgroundColor: Cesium.Color.fromCssColorString('#0b1020').withAlpha(0.88), backgroundPadding: new Cesium.Cartesian2(10, 7),
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -16), disableDepthTestDistance: Number.POSITIVE_INFINITY,
    });
    sel.drawnAt = Date.now();
    this.viewer.scene.requestRender();
  }

  /** Place chaque rame à l'heure `ms` (horaires théoriques : fréquences de Paris, profil de chaque ligne). */
  moveTrains(ms) {
    const { Cesium, ellipsoid } = this, b = this.built, g = this.groundM;
    let n = 0;
    const scratch = new Cesium.Cartesian3();
    const now = Date.now();
    for (const { line, pat, tt, p, color, size } of b.patterns) {
      const live = this.offsets.get(pat.id);
      // Recalage temps réel seulement à l'heure réelle (pas en simulation accélérée ou décalée) et tant qu'il est frais.
      const off = live && live.until > now && Math.abs(ms - now) < 120_000 ? live.offsetS : 0;
      for (const tau of trainsOnPattern(tt, ms, line, off)) {
        const at = kmAt(pat.stops, tt, tau, p);
        const pt = pointAtKm(pat.path, pat.pathKm, at.km);
        let point = b.pool[n];
        if (!point) {
          point = b.trains.add({ pixelSize: 9, outlineColor: Cesium.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(2_000, 1.4, 60_000, 0.6) });
          b.pool.push(point);
        }
        point.show = true;
        point.color = color;
        point.pixelSize = size;
        point.position = Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat, pt.h + g + (pt.h === 0 ? 5 : 2), ellipsoid, scratch);
        n++;
      }
    }
    for (let i = n; i < b.pool.length; i++) b.pool[i].show = false;
    this.trainCount = n;
  }

  show(on) {
    if (on === this.visible || !this.built) { this.visible = on && Boolean(this.built); return; }
    const b = this.built;
    for (const t of b.tunnels) t.show = on;
    b.stations.show = on; b.labels.show = on; b.trains.show = on; b.board.show = on;
    if (!on && this.selected) this.unselect();
    this.visible = on;
    this.viewer.scene.requestRender();
  }

  destroyBuilt() {
    const b = this.built, prims = this.viewer?.scene?.primitives;
    if (!b || !prims) { this.built = null; return; }
    for (const t of b.tunnels) prims.remove(t);
    prims.remove(b.stations); prims.remove(b.labels); prims.remove(b.trains); prims.remove(b.board);
    this.built = null;
    this.visible = false;
  }

  destroy() {
    if (this.selected?.timer) clearInterval(this.selected.timer);
    this.selected = null;
    try { this.handler?.destroy(); } catch { /* déjà détruit */ }
    this.handler = null;
    try { this.destroyBuilt(); } catch { /* globe déjà détruit */ }
  }
}
