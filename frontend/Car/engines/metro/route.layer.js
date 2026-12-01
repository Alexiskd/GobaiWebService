/**
 * Tracé de l'itinéraire sur le globe CesiumJS de la Terre : une ligne par étape, à la couleur de son moyen (ligne de
 * métro, RER ou Transilien dans sa couleur, marche en pointillés, vélo, voiture), et deux repères : départ (vert) et
 * arrivée (rouge). Les parties en tunnel (métro, RER, Transilien sous terre) sont tracées à leur profondeur, en
 * translucide, visibles à travers le sol ; les parties au sol ou en viaduc, opaques. Suit le magasin route.store.js.
 */
import { getRoute, routeLabelRanges, segmentPoints, splitUnderground, subscribeRoute } from './route.store.js';
import { GroundHeights, flatTerrain } from './ground.js';

/** Couleur et largeur de chaque moyen (hors lignes de métro, qui ont la leur). */
const STYLE = Object.freeze({
  marche: { color: '#FFFFFF', width: 4, dash: true },
  velo: { color: '#00BFA5', width: 6, dash: false },
  voiture: { color: '#2979FF', width: 6, dash: false },
});
/**
 * Parties au sol (marche, vélo, voiture, lignes en surface) : drapées sur le relief (GroundPolylinePrimitive), donc
 * confondues avec la carte à tout zoom et sous tout angle. Avant : posées 12 m au-dessus d'un sol supposé à 80 m, elles
 * flottaient et, vues en biais, semblaient passer par d'autres rues.
 */
/** Nouvel essai de lecture du relief pour les tunnels et repères, tant qu'il n'est pas chargé (ms). */
const RETRY_MS = 1000;
/** Opacité des parties en tunnel. */
const TUNNEL_ALPHA = 0.38;

/** Clé de regroupement d'un style (un seul objet CesiumJS par couleur et largeur). */
const styleKey = (st) => `${st.color}|${st.width}|${st.dash}`;

/**
 * Parties du trajet à tracer : [{ st, pts, under }] — chaque étape avec son style (couleur de la ligne, pointillés de
 * la marche…), les étapes de métro découpées en parties souterraines et en parties au sol.
 */
export function routeRuns(route) {
  const out = [];
  for (const seg of route?.segments ?? []) {
    const pts = segmentPoints(seg);
    if (pts.length < 2) continue;
    const st = seg.mode === 'metro' ? { color: seg.color || '#6A1B9A', width: 7, dash: false } : (STYLE[seg.mode] ?? STYLE.voiture);
    if (seg.mode === 'metro') for (const run of splitUnderground(pts)) out.push({ st, pts: run.pts, under: run.under });
    else out.push({ st, pts, under: false });
  }
  return out;
}

export class RouteLayer {
  constructor({ Cesium, viewer, ellipsoid }) {
    Object.assign(this, { Cesium, viewer, ellipsoid });
    this.prims = [];
    this.ground = new GroundHeights({ Cesium, viewer });
    this.flat = flatTerrain(Cesium, viewer);
    this.pending = false;
    this.retryAt = 0;
    this.unsubscribe = subscribeRoute((route) => this.draw(route));
    this.draw(getRoute());
  }

  /**
   * Appelée à chaque image du globe : retrace si le relief a été allumé ou éteint, ou si des tunnels ont été posés
   * sur une hauteur de secours (relief pas encore chargé) et qu'il est temps de réessayer.
   */
  update() {
    const flat = flatTerrain(this.Cesium, this.viewer);
    const now = Date.now();
    if (flat !== this.flat) { this.flat = flat; this.ground.clear(); this.draw(getRoute()); return; }
    if (this.pending && now >= this.retryAt) this.drawDepth(getRoute());
  }

  /** Retire les primitives (toutes, ou seulement celles d'un groupe : 'surface' ou 'depth'). */
  clear(group = null) {
    const scene = this.viewer?.scene;
    const keep = [];
    for (const item of this.prims) {
      if (group && item.group !== group) { keep.push(item); continue; }
      try { (item.ground ? scene?.groundPrimitives : scene?.primitives)?.remove(item.p); } catch { /* déjà retiré */ }
    }
    this.prims = keep;
    if (!group) clearTimeout(this.wakeTimer);
  }

  /** Hauteur du sol sous un point ; note s'il a fallu la hauteur de secours (relief pas chargé). */
  groundAt(p) {
    return this.ground.at(p.lon, p.lat);
  }

  /** Matériau d'un trait : pointillés (marche), contour (lignes), translucide (tunnel). */
  material(st, under) {
    const { Cesium } = this;
    const color = Cesium.Color.fromCssColorString(st.color);
    if (under) return Cesium.Material.fromType('Color', { color: color.withAlpha(TUNNEL_ALPHA) });
    if (st.dash) return Cesium.Material.fromType('PolylineDash', { color, gapColor: Cesium.Color.TRANSPARENT, dashLength: 14 });
    return Cesium.Material.fromType('PolylineOutline', { color, outlineColor: Cesium.Color.fromCssColorString('#0b1020'), outlineWidth: 1.5 });
  }

  /** Trace tout le trajet : traits au sol (une fois), puis tunnels et repères (drawDepth). */
  draw(route) {
    this.clear();
    const { Cesium, viewer, ellipsoid } = this;
    this.pending = false;
    this.tries = 0;
    if (!route || !viewer || viewer.isDestroyed?.()) return;
    const scene = viewer.scene;
    const surface = new Map(); // style → { st, list } : traits drapés sur le sol
    for (const { st, pts, under } of routeRuns(route)) {
      if (under) continue;
      const flat = [];
      for (const p of pts) flat.push(p.lon, p.lat);
      const k = styleKey(st);
      if (!surface.has(k)) surface.set(k, { st, list: [] });
      surface.get(k).list.push(new Cesium.GeometryInstance({
        geometry: new Cesium.GroundPolylineGeometry({ positions: Cesium.Cartesian3.fromDegreesArray(flat, ellipsoid), width: st.width, arcType: Cesium.ArcType.GEODESIC }),
      }));
    }
    // Traits au sol : drapés sur le relief et l'imagerie (création en tâche de fond, comme le veut CesiumJS).
    for (const { st, list } of surface.values()) {
      const p = scene.groundPrimitives.add(new Cesium.GroundPolylinePrimitive({
        geometryInstances: list, appearance: new Cesium.PolylineMaterialAppearance({ material: this.material(st, false) }),
      }));
      this.prims.push({ p, ground: true, group: 'surface' });
    }
    // Repères Départ et Arrivée : collés au sol (heightReference), toujours visibles.
    const first = segmentPoints(route.segments[0])[0];
    const lastPts = segmentPoints(route.segments[route.segments.length - 1]);
    const last = lastPts[lastPts.length - 1];
    // Distances d'affichage : vus de trop loin, les deux noms se superposaient (« Départ » sur « Arrivée ») et les
    // repères restaient posés sur une Terre devenue minuscule. Les noms disparaissent quand les deux bouts du trajet
    // sont à moins d'une soixantaine de pixels l'un de l'autre, les repères bien plus loin (voir routeLabelRanges).
    const range = routeLabelRanges(first && last ? Cesium.Cartesian3.distance(Cesium.Cartesian3.fromDegrees(first.lon, first.lat, 0, ellipsoid), Cesium.Cartesian3.fromDegrees(last.lon, last.lat, 0, ellipsoid)) : 0);
    const marks = scene.primitives.add(new Cesium.BillboardCollection({ scene }));
    const labels = scene.primitives.add(new Cesium.LabelCollection({ scene }));
    for (const [p, css, text] of [[first, '#2E7D32', 'Départ'], [last, '#E53935', 'Arrivée']]) {
      if (!p) continue;
      const position = Cesium.Cartesian3.fromDegrees(p.lon, p.lat, 0, ellipsoid);
      marks.add({ position, image: dotImage(css), width: 20, height: 20, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, range.marksM) });
      labels.add({
        position, text, font: '600 13px "Google Sans", system-ui, sans-serif', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.fromCssColorString('#0b1020'), outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE, verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -14),
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY,
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, range.labelsM),
      });
    }
    this.prims.push({ p: marks, ground: false, group: 'surface' }, { p: labels, ground: false, group: 'surface' });
    this.drawDepth(route);
    this.wake();
  }

  /**
   * Tunnels (métro, RER, Transilien sous terre) : à leur profondeur sous le vrai sol, translucides, visibles à travers
   * lui. Refaits seuls (sans toucher aux traits au sol, donc sans clignotement) tant que le relief n'est pas chargé.
   */
  drawDepth(route) {
    this.clear('depth');
    this.pending = false;
    const { Cesium, viewer, ellipsoid } = this;
    if (!route || !viewer || viewer.isDestroyed?.()) return;
    this.ground.missed = false;
    const tunnels = new Map();
    for (const { st, pts, under } of routeRuns(route)) {
      if (!under) continue;
      const flat = [];
      for (const p of pts) flat.push(p.lon, p.lat, this.groundAt(p) + (p.h ?? -15));
      const k = styleKey(st);
      if (!tunnels.has(k)) tunnels.set(k, { st, list: [] });
      tunnels.get(k).list.push(new Cesium.GeometryInstance({
        geometry: new Cesium.PolylineGeometry({ positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat, ellipsoid), width: st.width, vertexFormat: Cesium.PolylineMaterialAppearance.VERTEX_FORMAT, arcType: Cesium.ArcType.GEODESIC }),
      }));
    }
    for (const { st, list } of tunnels.values()) {
      const p = viewer.scene.primitives.add(new Cesium.Primitive({
        geometryInstances: list, asynchronous: false,
        appearance: new Cesium.PolylineMaterialAppearance({ material: this.material(st, true), translucent: true }),
        depthFailAppearance: new Cesium.PolylineMaterialAppearance({ material: this.material(st, true), translucent: true }),
      }));
      this.prims.push({ p, ground: false, group: 'depth' });
    }
    // Relief pas encore chargé sous un tunnel : nouvel essai dans une seconde (au plus 20 fois).
    if (tunnels.size && this.ground.missed && (this.tries = (this.tries ?? 0) + 1) <= 20) { this.pending = true; this.retryAt = Date.now() + RETRY_MS; }
    viewer.scene.requestRender();
  }

  /**
   * Rendu à la demande : les traits au sol sont créés en tâche de fond ; on redemande quelques images le temps qu'ils
   * soient prêts (sinon le globe immobile ne les montrerait qu'au prochain mouvement).
   */
  wake(n = 0) {
    const scene = this.viewer?.scene;
    if (!scene || this.viewer.isDestroyed?.()) return;
    scene.requestRender();
    const waiting = this.prims.some(({ p, ground }) => ground && !p.ready);
    if (waiting && n < 40) this.wakeTimer = setTimeout(() => this.wake(n + 1), 150);
  }

  destroy() {
    this.unsubscribe?.();
    try { this.clear(); } catch { /* globe déjà détruit */ }
  }
}

/** Pastille ronde (couleur, anneau blanc) dessinée une fois par couleur, pour les repères collés au sol. */
const DOTS = new Map();
function dotImage(css) {
  if (DOTS.has(css)) return DOTS.get(css);
  const c = document.createElement('canvas');
  c.width = c.height = 40;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(20, 20, 17, 0, Math.PI * 2); g.fillStyle = '#FFFFFF'; g.fill();
  g.beginPath(); g.arc(20, 20, 11, 0, Math.PI * 2); g.fillStyle = css; g.fill();
  DOTS.set(css, c);
  return c;
}
