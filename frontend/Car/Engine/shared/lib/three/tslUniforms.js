/**
 * Pont entre les uniforms partagés de l'app (objets `{ value }`, modifiés par les moteurs) et les nœuds TSL des
 * matériaux WebGPU (migration WebGPU, branche `webgpu`).
 *
 * Sous les anciens ShaderMaterial, plusieurs matériaux partageaient le même objet `{ value }` (par exemple les
 * uniforms des tuiles d'un astre : direction du Soleil, réglage « Ombre ») : une seule écriture les mettait tous à
 * jour. Les nœuds TSL ont leur propre valeur : ce pont la relit dans l'objet partagé avant chaque rendu, sans rien
 * changer au code qui écrit ces valeurs.
 */

// Importe les fabriques de nœuds uniform et texture de TSL.
import { texture, uniform } from 'three/tsl';

/**
 * Nœud uniform TSL qui suit un objet `{ value }` partagé : nombre, booléen (lu en 0 ou 1) ou objet three.js
 * (Vector2, Vector3, Color, Matrix…, relu à chaque rendu, même s'il est remplacé par un autre objet).
 * @param {{ value: any }} shared l'uniform partagé
 * @returns le nœud uniform
 */
// Déclare et exporte sharedUniform (début).
export function sharedUniform(shared) {
  // Valeur de départ.
  const v = shared.value;
  // Nombre ou booléen : nœud float, relu avant chaque rendu.
  if (typeof v === 'number' || typeof v === 'boolean') return uniform(Number(v)).onRenderUpdate(() => Number(shared.value));
  // Objet three.js : même objet (modifié sur place) ou objet remplacé, relu avant chaque rendu.
  return uniform(v).onRenderUpdate(() => shared.value);
// Fin de sharedUniform.
}

/**
 * Nœud de texture TSL qui suit un uniform de texture partagé `{ value: Texture }` (la texture peut être remplacée :
 * mosaïque chargée plus tard, par exemple), lu aux coordonnées `uvNode`.
 * @param {{ value: import('three').Texture }} shared l'uniform de texture partagé
 * @param uvNode coordonnées de lecture (nœud vec2)
 * @returns le nœud de lecture de la texture
 */
// Déclare et exporte sharedTexture (début).
export function sharedTexture(shared, uvNode) {
  // Nœud de texture sur la texture actuelle.
  const node = texture(shared.value, uvNode);
  // Avant chaque rendu : la texture partagée du moment.
  node.onRenderUpdate(() => { if (shared.value && node.value !== shared.value) node.value = shared.value; });
  // Le nœud.
  return node;
// Fin de sharedTexture.
}

/**
 * Nœuds TSL de tout un jeu d'uniforms partagés `{ nom: { value } }` (sharedUniform pour chacun) ; les textures et les
 * valeurs vides sont laissées de côté (lues avec sharedTexture ou passées directement).
 * @param {Record<string, { value: any }>} shared les uniforms partagés
 * @returns {Record<string, any>} les nœuds, par nom
 */
// Déclare et exporte sharedUniforms (début).
export function sharedUniforms(shared) {
  // Nœuds, par nom.
  const out = {};
  // Chaque uniform (sauf textures et valeurs vides).
  for (const [name, u] of Object.entries(shared)) if (u && u.value != null && !u.value.isTexture) out[name] = sharedUniform(u);
  // Les nœuds.
  return out;
// Fin de sharedUniforms.
}
