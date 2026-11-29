/**
 * Calque 3D du métro sur le globe CesiumJS de la Terre (même style que les autres calques : couleurs des lignes,
 * traits fins, rien à cocher — il s'allume tout seul au-dessus de Paris).
 *
 *  - Tunnels : chaque ligne tracée à sa vraie profondeur (tunnels sous le sol, viaducs au-dessus) ; à travers le sol,
 *    la partie cachée reste visible en pointillés de la couleur de la ligne (on « voit » les tunnels sous la ville).
 *  - Stations : un point blanc cerclé, et leur nom en s'approchant (< 6 km d'altitude).
 *  - Rames : un point de la couleur de la ligne qui roule réellement entre les stations (profil d'accélération et de
 *    freinage, arrêts en station, fréquences selon l'heure de Paris : metro.motion.js), visibles à travers le sol.
 *
 * Le réseau est demandé au serveur (GET /api/v1/metro/reseau) la première fois que la caméra s'approche de Paris.
 */
import { kmAt, pointAtKm, profileOf, timetable, trainsOnPattern } from './metro.motion.js';

/** Zone du métro (degrés) et altitude de la caméra sous laquelle le calque s'affiche (m). */
export const METRO_BBOX = Object.freeze({ west: 1.95, south: 48.62, east: 2.75, north: 49.05 });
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
   * @param {{ Cesium: object, viewer: object, ellipsoid: object, load: () => Promise<object> }} o
   *   load : lit le réseau (GET /api/v1/metro/reseau).
   */
  constructor({ Cesium, viewer, ellipsoid, load }) {
    Object.assign(this, { Cesium, viewer, ellipsoid, load });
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
      for (const pat of line.patterns) {
        const sig = [pat.from, pat.to].sort().join('|');
        if (seen.has(sig)) continue;
        seen.add(sig);
        const flat = [];
        for (const p of pat.path) flat.push(p[0], p[1], p[2] + g);
        instances.push(new Cesium.GeometryInstance({
          geometry: new Cesium.PolylineGeometry({ positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat, ellipsoid), width: 4, vertexFormat: Cesium.PolylineMaterialAppearance.VERTEX_FORMAT, arcType: Cesium.ArcType.NONE }),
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
      stations.add({ position, pixelSize: s.lines.length > 1 ? 8 : 6, color: Cesium.Color.WHITE, outlineColor: ring, outlineWidth: 1.5, disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 40_000) });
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
      for (const pat of line.patterns) patterns.push({ line: line.id, pat, tt: timetable(pat.stops, p), p, color });
    }
    this.built = { tunnels, stations, labels, trains, patterns, pool: [] };
  }

  /** Place chaque rame à l'heure `ms` (horaires théoriques : fréquences de Paris, profil de chaque ligne). */
  moveTrains(ms) {
    const { Cesium, ellipsoid } = this, b = this.built, g = this.groundM;
    let n = 0;
    const scratch = new Cesium.Cartesian3();
    for (const { line, pat, tt, p, color } of b.patterns) {
      for (const tau of trainsOnPattern(tt, ms, line)) {
        const at = kmAt(pat.stops, tt, tau, p);
        const pt = pointAtKm(pat.path, pat.pathKm, at.km);
        let point = b.pool[n];
        if (!point) {
          point = b.trains.add({ pixelSize: 9, outlineColor: Cesium.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(2_000, 1.4, 60_000, 0.6) });
          b.pool.push(point);
        }
        point.show = true;
        point.color = color;
        point.position = Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat, pt.h + g + 2, ellipsoid, scratch);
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
    b.stations.show = on; b.labels.show = on; b.trains.show = on;
    this.visible = on;
    this.viewer.scene.requestRender();
  }

  destroyBuilt() {
    const b = this.built, prims = this.viewer?.scene?.primitives;
    if (!b || !prims) { this.built = null; return; }
    for (const t of b.tunnels) prims.remove(t);
    prims.remove(b.stations); prims.remove(b.labels); prims.remove(b.trains);
    this.built = null;
    this.visible = false;
  }

  destroy() {
    try { this.destroyBuilt(); } catch { /* globe déjà détruit */ }
  }
}
