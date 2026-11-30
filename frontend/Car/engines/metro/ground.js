/**
 * Hauteur réelle du sol sous un point, pour poser les tracés, les gares et les rames sur le relief affiché.
 *
 * Avant : une hauteur unique de 80 m pour toute l'Île-de-France (PARIS_GROUND_M). À Conflans (sol vers 25 m), tout
 * flottait à plus de 50 m au-dessus de la carte : vu en biais, le tracé semblait décalé sur d'autres rues.
 *
 * Lecture : le relief déjà chargé du globe (globe.getHeight, immédiat). Pas encore chargé : la hauteur de secours,
 * jamais gardée, pour que la vraie valeur la remplace dès que les tuiles arrivent. Cache par carré de ≈ 100 m,
 * renouvelé toutes les 15 s (le relief s'affine en zoomant).
 */

/** Taille d'un carré du cache, en degrés (≈ 110 m en latitude). */
const CELL_DEG = 0.001;
/** Durée de vie d'une hauteur gardée (ms). */
const KEEP_MS = 15_000;
/** Nombre maximal de carrés gardés. */
const MAX_CELLS = 4096;

/** Sans relief (globe lisse) : le sol est à 0 m. */
export function flatTerrain(Cesium, viewer) {
  return !viewer?.terrainProvider || viewer.terrainProvider instanceof Cesium.EllipsoidTerrainProvider;
}

export class GroundHeights {
  /**
   * @param {object} o
   * @param {object} o.Cesium   module CesiumJS
   * @param {object} o.viewer   globe CesiumJS
   * @param {number} [o.fallbackM=0] hauteur de secours tant que le relief n'est pas chargé (m)
   */
  constructor({ Cesium, viewer, fallbackM = 0 }) {
    Object.assign(this, { Cesium, viewer, fallbackM });
    this.cells = new Map();
    this.carto = new Cesium.Cartographic();
    /** Vrai si une lecture a dû prendre la hauteur de secours depuis la dernière remise à zéro. */
    this.missed = false;
  }

  /** Hauteur du sol (m) sous lon, lat (degrés). */
  at(lon, lat) {
    const { Cesium, viewer } = this;
    if (flatTerrain(Cesium, viewer)) return 0;
    const key = `${Math.round(lon / CELL_DEG)}:${Math.round(lat / CELL_DEG)}`;
    const now = Date.now();
    const hit = this.cells.get(key);
    if (hit && now - hit.t < KEEP_MS) return hit.h;
    const c = Cesium.Cartographic.fromDegrees(lon, lat, 0, this.carto);
    const h = viewer.scene?.globe?.getHeight?.(c);
    // Relief pas encore chargé ici : noté (missed), pour que l'appelant réessaie plus tard.
    if (!Number.isFinite(h)) { this.missed = true; return hit ? hit.h : this.fallbackM; }
    if (this.cells.size >= MAX_CELLS) this.cells.clear();
    this.cells.set(key, { h, t: now });
    return h;
  }

  /** Oublie tout (relief changé). */
  clear() { this.cells.clear(); }
}
