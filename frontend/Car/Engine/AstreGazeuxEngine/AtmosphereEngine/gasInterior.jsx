// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe le matériau à nœuds de WebGPURenderer (fonctionne aussi en WebGL 2).
import { MeshBasicNodeMaterial } from 'three/webgpu';
// Importe les nœuds TSL utilisés.
import { Fn, abs, asin, atan, clamp, dot, float, mix, modelNormalMatrix, normalLocal, normalize, positionLocal, positionViewDirection, sin, uniform, vec4 } from 'three/tsl';
// Importe gasShells, la liste des coquilles d'un astre, depuis gasInteriorMath.
import { gasShells } from './gasInteriorMath.jsx';

// Intérieur d'une géante gazeuse (Jupiter) : sphères concentriques que la caméra traverse en zoomant, des trois ponts
// nuageux jusqu'au noyau dilué. Chaque sphère porte la couleur de la couche qu'elle délimite, vue des deux côtés :
// de dehors on voit la couche où l'on va entrer, de dedans celle où l'on se trouve. Voir gasInteriorMath.jsx.

/**
 * Couleur et opacité d'une coquille, en TSL (migration WebGPU) : mêmes calculs que l'ancien GLSL. Bandes et
 * moutonnement le long des parallèles, et assombrissement vers le limbe (cosinus entre la normale et la direction de
 * vue, en valeur absolue : la sphère est vue de dehors comme de dedans). La profondeur logarithmique est gérée par le
 * moteur.
 * @param color nœud de la couleur ; @param bands nœud de l'intensité des bandes ; @param opacity nœud de l'opacité
 */
// shellFragment : le pixel d'une coquille (début).
const shellFragment = (color, bands, opacity) => Fn(() => {
  // Point de la sphère unité.
  const p = normalize(positionLocal).toVar();
  // Latitude et longitude du point.
  const lat = asin(clamp(p.y, -1, 1)).toVar(), lon = atan(p.z, p.x).toVar();
  // Bandes : sinus de la latitude, ondulé par la longitude, ramené entre 0 et 1.
  const w = sin(lat.mul(46).add(sin(lon.mul(5).add(lat.mul(13))).mul(1.6))).mul(0.5).add(0.5);
  // Moutonnement : produit de deux sinus croisés, ramené entre 0 et 1.
  const puff = sin(lon.mul(23).add(lat.mul(31))).mul(sin(lat.mul(57).sub(lon.mul(7)))).mul(0.5).add(0.5);
  // Couleur assombrie par les bandes et le moutonnement.
  const c = color.mul(float(1).sub(bands.mul(w.mul(0.55).add(puff.mul(0.45)))));
  // Cosinus, en valeur absolue, de l'angle entre la normale et la direction de la caméra.
  const f = abs(dot(normalize(modelNormalMatrix.mul(normalLocal)), positionViewDirection));
  // Couleur finale : de 45 % au limbe à 100 % de face, avec l'opacité.
  return vec4(c.mul(mix(0.45, 1, f)), opacity);
// Fin du pixel.
})();

// shell : crée une sphère de rayon et de couleur donnés ; bandes à 0 et opacité à 1 par défaut.
function shell(radius, color, { bands = 0, opacity = 1 } = {}) {
  // Transparente quand l'opacité est inférieure à 1.
  const transparent = opacity < 1;
  // Renvoie un maillage (début).
  return new THREE.Mesh(
    // Géométrie : une sphère de 96 segments sur 64.
    new THREE.SphereGeometry(radius, 96, 64),
    // Matériau à nœuds : les deux faces, la transparence, et l'écriture de la profondeur seulement pour une sphère
    // opaque ; couleur, bandes et opacité en nœuds uniform (fixés à la création).
    Object.assign(new MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent, depthWrite: !transparent }), {
      // Le pixel.
      fragmentNode: shellFragment(uniform(new THREE.Color(color)), uniform(bands), uniform(opacity)),
    // Fin du matériau.
    })
  // Fin du maillage.
  );
// Fin de shell.
}

/**
 * Crée l'intérieur de l'astre `id` de rayon `radius` (unités de la scène). Renvoie null si l'astre n'est pas modélisé.
 * `update(inside, spinY)` : affiche l'intérieur seulement quand la caméra est dans l'astre et suit sa rotation propre.
 */
// Déclare et exporte createGasInterior : l'identifiant de l'astre et son rayon.
export function createGasInterior(id, radius) {
  // Les coquilles de l'astre.
  const shells = gasShells(id);
  // Aucune : l'astre n'est pas modélisé, renvoie null.
  if (!shells.length) return null;
  // Groupe qui contient toutes les sphères.
  const group = new THREE.Group();
  // Caché au départ.
  group.visible = false;
  // Pour chaque coquille (début).
  shells.forEach((s, i) => {
    // Sa sphère : rayon extérieur de la coquille, sa couleur, bandes à 0,2 pour un pont nuageux.
    const mesh = shell(s.outer * radius, s.color, { bands: s.cloud ? 0.2 : 0 });
    // Ordre de dessin : de l'extérieur vers le centre.
    mesh.renderOrder = i;
    // L'ajoute au groupe.
    group.add(mesh);
  // Fin de la boucle.
  });
  // Noyau dilué : pas de limite nette avec l'hydrogène métallique (mesures de Juno) — halo dégradé autour du noyau.
  // Le noyau : la dernière coquille.
  const core = shells[shells.length - 1];
  // Trois halos, à 1,12, 1,25 et 1,4 fois le rayon du noyau (début).
  [1.12, 1.25, 1.4].forEach((k, i) => {
    // Le halo : couleur du noyau, opacité de 0,34, 0,24 puis 0,14.
    const halo = shell(core.outer * k * radius, core.color, { opacity: 0.34 - i * 0.1 });
    // Ordre de dessin négatif : −1, −2 puis −3.
    halo.renderOrder = -1 - i; // de dehors : le plus grand d'abord
    // L'ajoute au groupe.
    group.add(halo);
  // Fin de la boucle.
  });
  // Renvoie l'objet de l'intérieur (début).
  return {
    // Le groupe.
    group,
    // update : reçoit si la caméra est dans l'astre, et l'angle de rotation propre (début).
    update(inside, spinY) {
      // Le groupe n'est visible que de l'intérieur.
      group.visible = inside;
      // De l'intérieur, il prend la rotation de l'astre.
      if (inside) group.rotation.y = spinY;
    // Fin de update.
    },
  // Fin de l'objet.
  };
// Fin de createGasInterior.
}
