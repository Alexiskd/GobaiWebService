// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe le matériau à nœuds de WebGPURenderer (fonctionne aussi en WebGL 2).
import { MeshBasicNodeMaterial } from 'three/webgpu';
// Importe les nœuds TSL utilisés.
import { Discard, Fn, If, abs, attribute, cameraProjectionMatrix, clamp, exp, length, max, mix, modelViewMatrix, positionGeometry, select, varying, vec2, vec4 } from 'three/tsl';
// Importe le pont des uniforms partagés (objets { value }) vers TSL.
import { sharedUniforms } from '../../shared/lib/three/tslUniforms.js';
// Importe les réglages du style et la couleur éclaircie d'un tracé.
import { ORBIT_STYLE, tintColor } from './orbitRibbonMath.jsx';

/**
 * Tracé d'orbite en ruban : une bande de largeur constante à l'écran, dessinée par la carte graphique.
 *
 * Une ligne WebGL ordinaire (THREE.Line) fait toujours un pixel de l'écran physique : sur un téléphone dont l'écran a
 * trois pixels par point CSS, elle devient un fil à peine visible, crénelé. Le ruban, lui, garde la même épaisseur en
 * points CSS sur tous les écrans (ORBIT_STYLE.width × densité), avec un bord adouci sur un pixel et un halo léger.
 *
 * Principe : chaque segment du tracé est un rectangle (deux triangles) instancié ; le shader de sommets projette ses
 * deux bouts à l'écran et les écarte de la demi-largeur, perpendiculairement au segment. Un bout derrière la caméra
 * est ramené sur le plan proche (comme LineMaterial de three.js). Profondeur logarithmique incluse : l'orbite passe
 * derrière les planètes. Mélange additif : sur le noir de l'espace, l'opacité règle la luminosité.
 *
 * L'opacité varie le long du tracé (une valeur par point, voir orbitRibbonMath.jsx) : style « traînée ».
 */

/** Réglages partagés par tous les rubans : taille du tampon de dessin (pixels) et densité de pixels. */
export const ORBIT_SHARED = {
  // Taille du tampon de dessin, en pixels de l'écran physique.
  resolution: { value: new THREE.Vector2(1, 1) },
  // Pixels de dessin par point CSS.
  pixelRatio: { value: 1 },
// Fin des réglages partagés.
};

/**
 * Met à jour les réglages partagés depuis le moteur de rendu (à chaque image : le coût est négligeable).
 * @param {THREE.WebGLRenderer} renderer
 */
// Déclare et exporte updateOrbitShared : le moteur de rendu (début).
export function updateOrbitShared(renderer) {
  // Taille du tampon de dessin (pixels physiques, résolution adaptative comprise).
  renderer.getDrawingBufferSize(ORBIT_SHARED.resolution.value);
  // Densité de pixels en cours.
  ORBIT_SHARED.pixelRatio.value = renderer.getPixelRatio();
// Fin de updateOrbitShared.
}

/**
 * Nœuds TSL du ruban (migration WebGPU) : mêmes calculs que les anciens shaders GLSL.
 *  - sommet : les deux bouts du segment, ramenés devant la caméra si l'un est derrière (comme LineMaterial), projetés,
 *    puis écartés perpendiculairement au segment de la demi-largeur à l'écran ;
 *  - fragment : cœur net au bord adouci sur un pixel, halo gaussien, opacité le long du tracé.
 * La profondeur logarithmique est gérée par le moteur.
 * @param {object} n nœuds : resolution, pixelRatio, width, glow, glowStrength, color, opacity
 */
// ribbonNodes : sommet et pixel (début).
function ribbonNodes(n) {
  // Coin du rectangle : x = bout (0 début, 1 fin), y = côté (−1, 1).
  const corner = positionGeometry;
  // Demi-largeur et portée (avec le halo), en pixels de l'image.
  const half = n.width.mul(n.pixelRatio).mul(0.5), reach = half.add(n.glow.mul(n.pixelRatio)).add(1);
  // Distance signée au milieu du ruban, en pixels (transmise au fragment).
  const vSide = varying(corner.y.mul(reach), 'vSide');
  // Demi-largeur transmise.
  const vHalf = varying(half, 'vHalf');
  // Opacité du point de ce bout (transmise).
  const vAlpha = varying(select(corner.x.lessThan(0.5), attribute('aStart', 'float'), attribute('aEnd', 'float')), 'vAlpha');
  // Sommet (début).
  const vertex = Fn(() => {
    // Les deux bouts dans le repère caméra.
    const s = modelViewMatrix.mul(vec4(attribute('iStart', 'vec3'), 1)).toVar(), e = modelViewMatrix.mul(vec4(attribute('iEnd', 'vec3'), 1)).toVar();
    // Plan proche estimé d'après la projection.
    const P = cameraProjectionMatrix, nearZ = P.element(3).z.mul(-0.5).div(P.element(2).z);
    // Début derrière la caméra, fin devant : la fin est ramenée sur le plan proche.
    If(s.z.lessThan(0).and(e.z.greaterThanEqual(0)), () => { e.assign(vec4(mix(s.xyz, e.xyz, nearZ.sub(s.z).div(e.z.sub(s.z))), e.w)); })
      // Et l'inverse.
      .ElseIf(e.z.lessThan(0).and(s.z.greaterThanEqual(0)), () => { s.assign(vec4(mix(e.xyz, s.xyz, nearZ.sub(e.z).div(s.z.sub(e.z))), s.w)); });
    // Projetés.
    const cs = P.mul(s).toVar(), ce = P.mul(e).toVar();
    // Direction du segment à l'écran, en pixels.
    const dir0 = ce.xy.div(ce.w).sub(cs.xy.div(cs.w)).mul(n.resolution).toVar();
    // Unitaire (sinon horizontale).
    const len = length(dir0), dir = select(len.greaterThan(1e-6), dir0.div(len), vec2(1, 0));
    // Perpendiculaire.
    const normal = vec2(dir.y.negate(), dir.x);
    // Bout de ce sommet.
    const clip = select(corner.x.lessThan(0.5), cs, ce).toVar();
    // Écarté de la distance signée.
    clip.assign(vec4(clip.xy.add(normal.mul(vSide.mul(2).div(n.resolution)).mul(clip.w)), clip.z, clip.w));
    // Position à l'écran.
    return clip;
  // Fin du sommet.
  })();
  // Pixel (début).
  const fragment = Fn(() => {
    // Distance au milieu du ruban.
    const d = abs(vSide).toVar();
    // Cœur au bord adouci.
    const core = clamp(vHalf.add(0.5).sub(d), 0, 1);
    // Largeur du halo.
    const g = max(n.glow.mul(n.pixelRatio), 1e-3);
    // Distance réduite hors du cœur.
    const x = max(d.sub(vHalf), 0).div(g.mul(0.5)).toVar();
    // Halo gaussien.
    const halo = n.glowStrength.mul(exp(x.mul(x).negate()));
    // Opacité.
    const a = max(core, halo).mul(vAlpha).mul(n.opacity).toVar();
    // Trop faible : rien.
    If(a.lessThan(0.003), () => { Discard(); });
    // Couleur et opacité (mélange additif).
    return vec4(n.color, a);
  // Fin du pixel.
  })();
  // Les deux nœuds.
  return { vertex, fragment };
// Fin de ribbonNodes.
}

// Coins du rectangle d'un segment : x = 0 au début, 1 à la fin ; y = −1 d'un côté, +1 de l'autre.
const CORNERS = new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]);
// Deux triangles qui couvrent le rectangle.
const CORNER_INDEX = [0, 2, 1, 2, 3, 1];

/**
 * Ruban d'une orbite.
 *
 * @param {object}       o
 * @param {Float32Array} o.points  positions des points du tracé, trois nombres par point (au moins deux points) ;
 *                                 pour une boucle fermée, le dernier point répète le premier
 * @param {string|number} [o.color]  couleur de l'astre (éclaircie par ORBIT_STYLE.tint)
 * @param {string}        [o.name]   nom de l'objet three.js
 */
// Déclare et exporte la classe OrbitRibbon (début).
export class OrbitRibbon {
  // Constructeur : les points, la couleur et le nom (début).
  constructor({ points, color = 0x8fa3d0, name = 'orbit' }) {
    // Garde le tableau des positions (partagé avec l'appelant : il peut le modifier puis appeler positionsChanged).
    this.points = points;
    // Nombre de points.
    this.count = points.length / 3;
    // Opacité de chaque point : pleine au départ.
    this.alphas = new Float32Array(this.count).fill(1);
    // Géométrie instanciée : un rectangle par segment.
    const geometry = new THREE.InstancedBufferGeometry();
    // Coins du rectangle.
    geometry.setAttribute('position', new THREE.BufferAttribute(CORNERS, 3));
    // Ses deux triangles.
    geometry.setIndex(CORNER_INDEX);
    // Début et fin de chaque segment : deux attributs instanciés séparés, vues décalées d'un point sur le même tableau
    // (pas de copie : une modification sur place de `points` se retrouve dans les deux). WebGPU refuse l'ancien
    // tampon entrelacé dont l'attribut de fin débordait du pas (décalage 3 + 3 nombres > pas de 3) : le pipeline
    // n'était pas créé et aucune orbite n'était dessinée depuis la migration WebGPU.
    this.startAttr = new THREE.InstancedBufferAttribute(points.subarray(0, points.length - 3), 3);
    // Fin du segment : la même suite, un point plus loin.
    this.endAttr = new THREE.InstancedBufferAttribute(points.subarray(3), 3);
    // Début du segment.
    geometry.setAttribute('iStart', this.startAttr);
    // Fin du segment.
    geometry.setAttribute('iEnd', this.endAttr);
    // Opacités, découpées de la même façon : au début du segment.
    this.alphaStartAttr = new THREE.InstancedBufferAttribute(this.alphas.subarray(0, this.count - 1), 1);
    // À la fin du segment.
    this.alphaEndAttr = new THREE.InstancedBufferAttribute(this.alphas.subarray(1), 1);
    // Opacité au début du segment.
    geometry.setAttribute('aStart', this.alphaStartAttr);
    // Opacité à la fin du segment.
    geometry.setAttribute('aEnd', this.alphaEndAttr);
    // Un rectangle par segment : un de moins que de points.
    geometry.instanceCount = this.count - 1;
    // Matériau à shader (début).
    // Variables du ruban (objets { value }, modifiés par setFocused) et réglages partagés par tous les rubans.
    this.uniforms = {
      // Couleur éclaircie, opacité, largeur et halo.
      color: { value: new THREE.Color(tintColor(color)) },
      opacity: { value: ORBIT_STYLE.opacity },
      width: { value: ORBIT_STYLE.width },
      glow: { value: ORBIT_STYLE.glow },
      glowStrength: { value: ORBIT_STYLE.glowStrength },
      // Taille de l'image et densité de pixels, partagées.
      resolution: ORBIT_SHARED.resolution, pixelRatio: ORBIT_SHARED.pixelRatio,
    // Fin des variables.
    };
    // Nœuds du sommet et du pixel.
    const nodes = ribbonNodes(sharedUniforms(this.uniforms));
    // Matériau à nœuds : transparent, sans écriture de la profondeur, additif.
    this.material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    // Sommet et pixel calculés.
    this.material.vertexNode = nodes.vertex; this.material.fragmentNode = nodes.fragment;
    // Variables accessibles (ancien `material.uniforms`).
    this.material.userData.uniforms = this.uniforms;
    // Le maillage du ruban.
    this.mesh = new THREE.Mesh(geometry, this.material);
    // Son nom.
    this.mesh.name = name;
    // Jamais écarté du rendu par le test de visibilité : les coins sont déplacés par le shader.
    this.mesh.frustumCulled = false;
    // Dessiné après les astres opaques.
    this.mesh.renderOrder = 2;
    // Pas encore mis en avant.
    this.focused = false;
  // Fin du constructeur.
  }

  /** Les positions ont été modifiées sur place : à renvoyer à la carte graphique. */
  // positionsChanged : signale le changement (début).
  positionsChanged() {
    // Nouvelle version des débuts et des fins de segment.
    this.startAttr.needsUpdate = true; this.endAttr.needsUpdate = true;
  // Fin de positionsChanged.
  }

  /** Les opacités ont été modifiées sur place (this.alphas) : à renvoyer à la carte graphique. */
  // alphasChanged : signale le changement (début).
  alphasChanged() {
    // Nouvelle version des opacités.
    this.alphaStartAttr.needsUpdate = true; this.alphaEndAttr.needsUpdate = true;
  // Fin de alphasChanged.
  }

  /**
   * Met en avant le tracé de l'astre visé : trait plus épais, pleine opacité.
   * @param {boolean} on
   */
  // setFocused : vrai pour l'astre visé (début).
  setFocused(on) {
    // Inchangé : rien.
    if (this.focused === on) return;
    // Le garde.
    this.focused = on;
    // Épaisseur du trait.
    this.uniforms.width.value = on ? ORBIT_STYLE.focusWidth : ORBIT_STYLE.width;
    // Opacité générale.
    this.uniforms.opacity.value = on ? ORBIT_STYLE.focusOpacity : ORBIT_STYLE.opacity;
  // Fin de setFocused.
  }

  // dispose : libère la géométrie et le matériau (début).
  dispose() {
    // La géométrie.
    this.mesh.geometry.dispose();
    // Le matériau.
    this.material.dispose();
  // Fin de dispose.
  }
// Fin de la classe OrbitRibbon.
}
