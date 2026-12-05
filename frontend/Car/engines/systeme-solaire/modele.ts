import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';           // lecture des fichiers glTF
import { MeshLambertMaterial, type BufferGeometry, type Material, type Mesh, type Texture } from 'three/webgpu';   // briques de three.js

/** Modèle 3D chargé, prêt à remplacer la sphère d'un astre. */
export interface ModeleCharge {
  geometrie: BufferGeometry;                                              // maillage en km, dans le repère de l'astre : x au méridien d'origine, z au pôle nord
  matiere: MeshLambertMaterial;                                           // sa texture, éclairée par le Soleil comme les autres astres
  rayon: number;                                                          // distance au centre de son point le plus éloigné, en km
  liberer(): void;                                                        // carte graphique libérée
}

/** Distance au centre du point le plus éloigné d'un maillage, en km. */
function rayonDuMaillage(positions: ArrayLike<number>): number {
  let carre = 0;                                                          // plus grand carré de distance
  for (let k = 0; k + 2 < positions.length; k += 3) carre = Math.max(carre, positions[k] ** 2 + positions[k + 1] ** 2 + positions[k + 2] ** 2);   // chaque sommet
  return Math.sqrt(carre);                                                // distance
}

/**
 * Charge le modèle 3D d'un astre de forme irrégulière (EF-202) : son seul maillage, remis dans le repère de l'astre par la rotation
 * de son nœud, et sa texture sur un matériau mat, comme les sphères des autres astres. Null s'il manque : la sphère reste, sans
 * message en console.
 */
export async function chargerModele(adresse: string): Promise<ModeleCharge | null> {
  try {   // un fichier manquant ou abîmé laisse la sphère
    const gltf = await new GLTFLoader().loadAsync(adresse);               // fichier lu et décodé
    let maillage: Mesh | null = null;                                     // premier maillage du fichier
    gltf.scene.traverse((objet) => {   // chaque objet de la scène du fichier
      if (!maillage && (objet as Mesh).isMesh) maillage = objet as Mesh;   // le premier maillage
    });
    if (!maillage) return null;                                           // fichier sans maillage
    const { geometry, quaternion, material } = maillage as Mesh;          // ce que porte le maillage
    const geometrie = geometry.applyQuaternion(quaternion);               // repère de l'astre, posé sur le nœud
    const origine = material as Material & { map?: Texture | null };      // matériau du fichier, avec sa texture
    const matiere = new MeshLambertMaterial({ map: origine.map ?? null }); // texture éclairée par le Soleil, sans reflet métallique
    origine.dispose();                                                    // matériau du fichier libéré, sa texture gardée
    return {   // modèle prêt
      geometrie,                                                          // maillage dans le repère de l'astre
      matiere,                                                            // matériau mat
      rayon: rayonDuMaillage(geometrie.getAttribute('position').array),  // point le plus éloigné : la caméra reste au-dessus
      liberer() {   // fin de la scène
        geometrie.dispose();                                              // maillage libéré
        matiere.map?.dispose();                                           // texture libérée
        matiere.dispose();                                                // matériau libéré
      },
    };
  } catch {   // fichier manquant, réseau coupé, contenu abîmé
    return null;                                                          // la sphère reste
  }
}
