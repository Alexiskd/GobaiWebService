/**
 * Tracé de l'itinéraire sur le globe CesiumJS de la Terre : une ligne par étape, à la couleur de son moyen (ligne de
 * métro, RER ou Transilien dans sa couleur, marche en pointillés, vélo, voiture), visible même à travers le sol
 * (pointillés sous le relief), et deux repères : départ (vert) et arrivée (rouge). Suit le magasin route.store.js.
 */
import { getRoute, segmentPoints, subscribeRoute } from './route.store.js';

/** Couleur et largeur de chaque moyen (hors lignes de métro, qui ont la leur). */
const STYLE = Object.freeze({
  marche: { color: '#FFFFFF', width: 4, dash: true },
  velo: { color: '#00BFA5', width: 6, dash: false },
  voiture: { color: '#2979FF', width: 6, dash: false },
});
/** Hauteur du tracé au-dessus de l'ellipsoïde (m) : un peu au-dessus du sol de Paris quand le relief est affiché. */
const LIFT_M = 12;

export class RouteLayer {
  constructor({ Cesium, viewer, ellipsoid }) {
    Object.assign(this, { Cesium, viewer, ellipsoid });
    this.prims = [];
    this.unsubscribe = subscribeRoute((route) => this.draw(route));
    this.draw(getRoute());
  }

  /** Hauteur du sol (relief affiché ou non). */
  ground() {
    const { Cesium, viewer } = this;
    return viewer.terrainProvider instanceof Cesium.EllipsoidTerrainProvider ? 0 : 80;
  }

  clear() {
    const prims = this.viewer?.scene?.primitives;
    for (const p of this.prims) { try { prims?.remove(p); } catch { /* déjà retiré */ } }
    this.prims = [];
  }

  draw(route) {
    this.clear();
    const { Cesium, viewer, ellipsoid } = this;
    if (!route || !viewer || viewer.isDestroyed?.()) return;
    const h = this.ground() + LIFT_M;
    const lines = new Map(); // style → instances
    for (const seg of route.segments) {
      const pts = segmentPoints(seg);
      if (pts.length < 2) continue;
      const st = seg.mode === 'metro' ? { color: seg.color || '#6A1B9A', width: 7, dash: false } : (STYLE[seg.mode] ?? STYLE.voiture);
      const key = `${st.color}|${st.width}|${st.dash}`;
      const flat = [];
      for (const p of pts) flat.push(p.lon, p.lat, h);
      const inst = new Cesium.GeometryInstance({
        geometry: new Cesium.PolylineGeometry({ positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat, ellipsoid), width: st.width, vertexFormat: Cesium.PolylineMaterialAppearance.VERTEX_FORMAT, arcType: Cesium.ArcType.GEODESIC }),
      });
      if (!lines.has(key)) lines.set(key, { st, list: [] });
      lines.get(key).list.push(inst);
    }
    for (const { st, list } of lines.values()) {
      const color = Cesium.Color.fromCssColorString(st.color);
      const visible = st.dash
        ? Cesium.Material.fromType('PolylineDash', { color, dashLength: 12 })
        : Cesium.Material.fromType('PolylineOutline', { color, outlineColor: Cesium.Color.fromCssColorString('#0b1020'), outlineWidth: 1.5 });
      this.prims.push(viewer.scene.primitives.add(new Cesium.Primitive({
        geometryInstances: list, asynchronous: false,
        appearance: new Cesium.PolylineMaterialAppearance({ material: visible }),
        depthFailAppearance: new Cesium.PolylineMaterialAppearance({ material: Cesium.Material.fromType('PolylineDash', { color: color.withAlpha(0.75), dashLength: 10 }) }),
      })));
    }
    // Repères du départ et de l'arrivée.
    const first = segmentPoints(route.segments[0])[0];
    const lastSeg = route.segments[route.segments.length - 1];
    const lastPts = segmentPoints(lastSeg);
    const last = lastPts[lastPts.length - 1];
    const marks = viewer.scene.primitives.add(new Cesium.PointPrimitiveCollection());
    const labels = viewer.scene.primitives.add(new Cesium.LabelCollection());
    const ring = Cesium.Color.WHITE;
    for (const [p, css, text] of [[first, '#2E7D32', 'Départ'], [last, '#E53935', 'Arrivée']]) {
      if (!p) continue;
      const position = Cesium.Cartesian3.fromDegrees(p.lon, p.lat, h + 2, ellipsoid);
      marks.add({ position, pixelSize: 14, color: Cesium.Color.fromCssColorString(css), outlineColor: ring, outlineWidth: 3, disableDepthTestDistance: Number.POSITIVE_INFINITY });
      labels.add({
        position, text, font: '600 13px "Google Sans", system-ui, sans-serif', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.fromCssColorString('#0b1020'), outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE, verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -12), disableDepthTestDistance: Number.POSITIVE_INFINITY,
      });
    }
    this.prims.push(marks, labels);
    viewer.scene.requestRender();
  }

  destroy() {
    this.unsubscribe?.();
    try { this.clear(); } catch { /* globe déjà détruit */ }
  }
}
