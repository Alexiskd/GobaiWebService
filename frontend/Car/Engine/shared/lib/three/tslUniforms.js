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
// Importe la texture vide de three.js (remplaçante tant qu'une texture partagée n'est pas encore posée).
import { DataTexture } from 'three';

/** Texture d'un pixel noir, posée tant qu'un uniform de texture partagé est vide (carte pas encore chargée). */
// Déclare la texture vide (créée au premier besoin).
let EMPTY = null;
/** La texture vide. */
// emptyTexture : la crée une fois.
const emptyTexture = () => { if (!EMPTY) { EMPTY = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); EMPTY.needsUpdate = true; } return EMPTY; };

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
  // Nœud de texture sur la texture actuelle (texture vide tant qu'aucune n'est posée).
  const node = texture(shared.value || emptyTexture(), uvNode);
  // Avant chaque rendu : la texture partagée du moment (ou la texture vide).
  node.onRenderUpdate(() => { const v = shared.value || emptyTexture(); if (node.value !== v) node.value = v; });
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

/**
 * Nœud uniform TSL lu dans `holder[name].value` avant chaque rendu, même si l'objet `{ value }` de cette case est
 * remplacé par un autre (matériaux recyclés des cellules hexagonales, atlas de tuiles) ; `fallback` si la case est
 * absente ou vide.
 * @param {Record<string, { value: any }>} holder les uniforms (objet dont les cases peuvent changer)
 * @param {string} name le nom de la case
 * @param {any} fallback valeur par défaut (nombre ou objet three.js)
 */
// Déclare et exporte liveUniform (début).
export function liveUniform(holder, name, fallback = 0) {
  // Valeur actuelle de la case (ou la valeur par défaut).
  const read = () => { const v = holder[name]?.value; return v == null ? fallback : (typeof v === 'boolean' ? Number(v) : v); };
  // Nœud créé avec la valeur actuelle, relu avant chaque rendu.
  return uniform(read()).onRenderUpdate(read);
// Fin de liveUniform.
}

/**
 * Lecture TSL de la texture `holder[name].value`, suivie avant chaque rendu (case remplacée, texture changée), texture
 * vide si la case est absente.
 * @param {Record<string, { value: any }>} holder les uniforms
 * @param {string} name le nom de la case
 * @param uvNode coordonnées de lecture
 */
// Déclare et exporte liveTexture (début).
export function liveTexture(holder, name, uvNode) {
  // Texture actuelle (ou vide).
  const read = () => holder[name]?.value || emptyTexture();
  // Nœud de lecture.
  const node = texture(read(), uvNode);
  // Avant chaque rendu : la texture du moment.
  node.onRenderUpdate(() => { const v = read(); if (node.value !== v) node.value = v; });
  // Le nœud.
  return node;
// Fin de liveTexture.
}

/**
 * Nœud uniform TSL d'un graphe partagé par plusieurs matériaux : avant le dessin de chaque objet, il lit
 * `material.uniforms[name].value` du matériau de cet objet (ou `fallback`). Un seul graphe de nœuds, donc un seul
 * shader compilé, sert alors à tous les matériaux (toutes les tuiles), chacun avec ses propres valeurs.
 * @param {string} name nom de la case dans material.uniforms
 * @param {any} fallback valeur par défaut (nombre ou objet three.js) ; fixe aussi le type du nœud
 */
// Déclare et exporte materialUniform (début).
export function materialUniform(name, fallback = 0) {
  // Nœud créé avec la valeur par défaut, relu avant chaque objet dans les variables de son matériau.
  return uniform(fallback).onObjectUpdate(({ material }) => {
    // Valeur du matériau en cours.
    const v = material?.uniforms?.[name]?.value;
    // Absente : valeur par défaut ; booléen : 0 ou 1.
    return v == null ? fallback : (typeof v === 'boolean' ? Number(v) : v);
  // Fin de la lecture.
  });
// Fin de materialUniform.
}

/**
 * Lecture TSL d'une texture d'un graphe partagé : avant le dessin de chaque objet, la texture est celle de
 * `material.uniforms[name].value` du matériau de cet objet (texture vide si absente).
 * @param {string} name nom de la case dans material.uniforms
 * @param uvNode coordonnées de lecture
 */
// Déclare et exporte materialTexture (début).
export function materialTexture(name, uvNode) {
  // Nœud de lecture, sur la texture vide au départ.
  const node = texture(emptyTexture(), uvNode);
  // Avant chaque objet : la texture de son matériau.
  node.onObjectUpdate(({ material }) => { const v = material?.uniforms?.[name]?.value || emptyTexture(); if (node.value !== v) node.value = v; });
  // Le nœud.
  return node;
// Fin de materialTexture.
}
