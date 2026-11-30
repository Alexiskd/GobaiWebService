// Tests du lot 2 de la migration WebGPU : atmosphères, intérieurs des géantes gazeuses et anneaux de Saturne en TSL.
// Les matériaux sont construits (nœuds TSL) sans carte graphique ; leur rendu se vérifie à l'œil au dernier lot.

// Importe le lanceur de tests intégré à Node.
import test from 'node:test';
// Importe assert en mode strict.
import assert from 'node:assert/strict';
// Importe three.js.
import * as THREE from 'three';
// Importe la création d'une atmosphère.
import { createAtmosphere } from './atmosphere.jsx';
// Importe la création de l'intérieur d'une géante gazeuse.
import { createGasInterior } from '../../AstreGazeuxEngine/AtmosphereEngine/gasInterior.jsx';
// Importe la création des anneaux de Saturne.
import { createSaturnRings } from '../../AstreGazeuxEngine/saturnRings.jsx';

/** Uniforms partagés d'un astre (faux) : direction du Soleil, ombre, vue de nuit. */
// tiles : les uniforms.
const tiles = () => ({ sunV: { value: new THREE.Vector3(1, 0, 0) }, shade: { value: 1 }, lightView: { value: 0 } });

/** Matériaux de tous les maillages d'un objet. */
// materialsOf : l'objet.
const materialsOf = (root) => { const out = []; root.traverse((o) => { if (o.material) out.push(o.material); }); return out; };

// Terre, Vénus, Mars : uniquement des matériaux à nœuds, chacun avec son pixel calculé et ses uniforms.
test('atmosphères : matériaux TSL (nuages, coquille), plus aucun ShaderMaterial', () => {
  // Chaque astre à atmosphère.
  for (const id of ['earth', 'venus', 'mars']) {
    // L'atmosphère.
    const atmo = createAtmosphere(id, 1, tiles(), () => 0);
    // Elle existe.
    assert.ok(atmo, id);
    // Ses matériaux.
    const mats = materialsOf(atmo);
    // Au moins la coquille.
    assert.ok(mats.length >= 1, id);
    // Tous à nœuds, avec un pixel et des uniforms.
    for (const m of mats) { assert.equal(m.isNodeMaterial, true, id); assert.ok(m.fragmentNode, id); assert.ok(m.userData.uniforms, id); }
  // Fin des astres.
  }
// Fin du test.
});

// Le code qui pilote l'atmosphère (fondu, vent, mode couche) fonctionne toujours.
test('atmosphère : suivi de la caméra et mode couche sans erreur', () => {
  // L'atmosphère de la Terre.
  const atmo = createAtmosphere('earth', 1, tiles(), () => 0);
  // Suivi d'une caméra à 2 rayons.
  atmo.userData.track(new THREE.Vector3(2, 0, 0));
  // Mode couche activé puis coupé.
  atmo.userData.overlayMode(true); atmo.userData.overlayMode(false);
  // La coquille a toujours son uniform de fondu.
  assert.ok(materialsOf(atmo).some((m) => m.userData.uniforms.fade));
// Fin du test.
});

// Jupiter : coquilles intérieures en TSL.
test('intérieur de Jupiter : coquilles TSL', () => {
  // L'intérieur.
  const interior = createGasInterior('jupiter', 1);
  // Il existe.
  assert.ok(interior);
  // Toutes ses coquilles sont à nœuds.
  for (const m of materialsOf(interior.group)) { assert.equal(m.isNodeMaterial, true); assert.ok(m.fragmentNode); }
// Fin du test.
});

// Saturne : anneaux en TSL, réglage « Ombre » accessible au moteur.
test('anneaux de Saturne : matériau TSL, uniform shade dans userData', () => {
  // Les anneaux.
  const rings = createSaturnRings(1, () => new THREE.Vector3(100, 0, 0));
  // Matériau à nœuds.
  assert.equal(rings.material.isNodeMaterial, true); assert.ok(rings.material.fragmentNode);
  // Réglage d'ombre partagé avec le moteur.
  assert.equal(rings.material.userData.uniforms.shade.value, 1);
  // Libération.
  rings.userData.dispose();
// Fin du test.
});
