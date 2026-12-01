// Shader des tuiles, en TSL (migration WebGPU, lot 5) : image du fournisseur + calque optionnel (routes, noms) fondu
// dans le même passage, puis éclairage jour/nuit. `airless` = 1 pour un astre sans atmosphère (Lune) : terminateur
// net, réflexion de Lommel-Seeliger (disque uniformément brillant), nuit éclairée par la lumière cendrée, pas de halo
// bleu. `surfModel` = 1 pour la Terre : modèle d'éclairage physique (surfaceLight.tsl.js) — lumière du Soleil
// atténuée par l'air, lumière du ciel, relief éclairé par le vrai Soleil, reflet du Soleil sur la mer ; le voile bleu
// du limbe est laissé à la coquille de diffusion de l'atmosphère. `gasModel` = 1 pour Jupiter. Les autres astres
// gardent le modèle général, inchangé.
//
// Mêmes calculs que les anciens shaders GLSL (tileVertexShader, tileFragmentShader). Chaque tuile a son graphe de nœuds ;
// ses variables sont lues dans `material.uniforms` avant chaque rendu (liveUniform, liveTexture) : le code des couches, de
// l'atlas et des cellules hexagonales continue de les modifier comme avant, même en remplaçant une case. La
// profondeur logarithmique est gérée par le moteur. Les lumières de nuit lisent toujours leurs niveaux avec des
// dérivées imposées (textureGrad), disponibles en WebGL 2 comme en WebGPU.

// Importe toute la bibliothèque three.js sous le nom THREE.
import * as THREE from 'three';
// Importe le matériau à nœuds de WebGPURenderer (fonctionne aussi en WebGL 2).
import { MeshBasicNodeMaterial } from 'three/webgpu';
// Importe les nœuds TSL utilisés.
import {
  Continue, Discard, Fn, If, Loop, clamp, cross, dFdx, dFdy, dot, exp, exp2, float, floor, fract, fwidth, length, log2, max, min, mix,
  mod, modelNormalMatrix, modelViewMatrix, normalLocal, normalize, positionLocal, positionView, pow, screenCoordinate, select, sin,
  smoothstep, step, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
// Importe les modèles d'éclairage en TSL : général, Terre, Jupiter.
import { dayWeight, earthGradeT, earthIrradianceT, jupiterGradeT, jupiterLightT, litColor, oceanGlintT } from '../../surfaceLight.tsl.js';
// Importe la lecture des variables du matériau (cases remplaçables).
import { liveTexture, liveUniform } from '../../../shared/lib/three/tslUniforms.js';

/** Poids de la luminance (Rec. 601). */
// Déclare le nœud.
const LUMA = () => vec3(0.299, 0.587, 0.114);

/** Altitude en mètres d'un pixel Terrarium (r·256 + g + b/256 − 32768). GLSL : tDec / hTex / oTex. */
// Déclare et exporte terrariumNode (nœud : couleur lue).
export const terrariumNode = (t) => t.r.mul(65280).add(t.g.mul(255)).add(t.b.mul(0.99609375)).sub(32768);

/** Matrice de Bayer 2×2 puis 4×4 : seuil de tramage d'un pixel. GLSL : bayer2 / bayer4. */
// Déclare et exporte bayer4 (nœud : coordonnées du pixel) (début).
export const bayer4 = /*@__PURE__*/ Fn(([a]) => {
  // Bayer 2×2 d'un point.
  const b2 = (p) => { const q = mod(floor(p), 2); return fract(q.x.mul(0.5).add(q.y.mul(q.y).mul(0.75))); };
  // Bayer 4×4.
  return b2(a.mul(0.5)).mul(0.25).add(b2(a)).add(0.03125);
// Fin de bayer4.
}).setLayout({ name: 'bayer4', type: 'float', inputs: [{ name: 'a', type: 'vec2' }] });

/** Hachage d'un point 2D (détail simulé). GLSL : dHash. */
// Déclare dHash (nœud : p).
const dHash = /*@__PURE__*/ Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)))
  // Fonction du shader.
  .setLayout({ name: 'dHash', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });

/** Bruit de valeur 2D périodique (périodes per en x, pery en y). GLSL : dNoise. */
// Déclare dNoise (nœuds : p, per, pery) (début).
const dNoise = /*@__PURE__*/ Fn(([p, per, pery]) => {
  // Cellule et position dans la cellule, lissée.
  const i = floor(p).toVar(), f0 = fract(p), f = f0.mul(f0).mul(f0.mul(-2).add(3)).toVar();
  // Coins repliés sur la période.
  const x0 = mod(i.x, per), x1 = mod(i.x.add(1), per), y0 = mod(i.y, pery), y1 = mod(i.y.add(1), pery);
  // Interpolation bilinéaire.
  return mix(mix(dHash(vec2(x0, y0)), dHash(vec2(x1, y0)), f.x), mix(dHash(vec2(x0, y1)), dHash(vec2(x1, y1)), f.x), f.y);
// Fin de dNoise.
}).setLayout({ name: 'dNoise', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'per', type: 'float' }, { name: 'pery', type: 'float' }] });

/** Petit cratère procédural (rebord clair, fond sombre), une cellule sur cinq environ. GLSL : dCrater. */
// Déclare dCrater (nœuds : p, per, pery) (début).
const dCrater = /*@__PURE__*/ Fn(([p, per, pery]) => {
  // Cellule, position, cellule repliée.
  const i = floor(p), f = fract(p).toVar(), c = vec2(mod(i.x, per), mod(i.y, pery)).toVar();
  // Résultat : rien par défaut.
  const out = float(0).toVar();
  // Cellule avec cratère (début).
  If(dHash(c.add(3.7)).greaterThanEqual(0.78), () => {
    // Centre décalé et rayon.
    const o = vec2(dHash(c.add(1.3)), dHash(c.add(2.9))).sub(0.5).mul(0.5).add(0.5), r = dHash(c.add(5.1)).mul(0.22).add(0.1);
    // Distance réduite au centre.
    const d = length(f.sub(o)).div(r).toVar();
    // Rebord clair et fond sombre.
    out.assign(smoothstep(0.6, 1, d).sub(smoothstep(1, 1.5, d)).mul(0.32).sub(float(1).sub(smoothstep(0, 0.95, d)).mul(0.3)));
  // Fin du cratère.
  });
  // Le relief du cratère.
  return out;
// Fin de dCrater.
}).setLayout({ name: 'dCrater', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'per', type: 'float' }, { name: 'pery', type: 'float' }] });

/** Éclairage d'un relief de pente s (lumière du nord-ouest, comme un estompage). GLSL : reliefLight. */
// Déclare reliefLight (nœud : s).
const reliefLight = /*@__PURE__*/ Fn(([s]) => clamp(dot(normalize(vec3(s.x.negate(), s.y.negate(), 1)), vec3(-0.5025, 0.5025, 0.7035)).div(0.7035), 0.4, 1.7))
  // Fonction du shader.
  .setLayout({ name: 'reliefLight', type: 'float', inputs: [{ name: 's', type: 'vec2' }] });

/** Encodage sRGB d'une couleur linéaire. GLSL : lightEnc. */
// Déclare lightEnc (nœud : c).
const lightEnc = /*@__PURE__*/ Fn(([c0]) => { const c = max(c0, 0).toVar(); return mix(c.mul(12.92), pow(c, vec3(1 / 2.4)).mul(1.055).sub(0.055), step(0.0031308, c)); })
  // Fonction du shader.
  .setLayout({ name: 'lightEnc', type: 'vec3', inputs: [{ name: 'c', type: 'vec3' }] });

/** Genou doux au-dessus de 0,8 (lumières des villes sans saturer). GLSL : lightKnee. */
// Déclare lightKnee (nœud : c).
const lightKnee = /*@__PURE__*/ Fn(([c]) => mix(c, float(1).sub(exp(float(0.8).sub(c).div(0.2))).mul(0.2).add(0.8), step(0.8, c)))
  // Fonction du shader.
  .setLayout({ name: 'lightKnee', type: 'vec3', inputs: [{ name: 'c', type: 'vec3' }] });

/** Part lumineuse d'une couleur de la mosaïque des lumières (au-dessus du fond). GLSL : cityLight. */
// Déclare cityLight (nœud : c).
const cityLight = /*@__PURE__*/ Fn(([c]) => max(dot(c, LUMA()).sub(0.35), 0).mul(1.6))
  // Fonction du shader.
  .setLayout({ name: 'cityLight', type: 'float', inputs: [{ name: 'c', type: 'vec3' }] });

/** Niveau de détail d'une lecture (log2 de la taille d'un pixel en texels). GLSL : lightLod. */
// lightLod : dérivées et taille de la texture.
const lightLod = (dx, dy, sz) => log2(max(max(length(dx.mul(sz)), length(dy.mul(sz))), 1e-6));

/**
 * Nœuds du shader d'une tuile : chaque variable est lue avant chaque rendu dans `u` (material.uniforms de la tuile).
 * @param {Record<string, { value: any }>} u variables de la tuile
 * @returns {{ position, fragment }} nœuds de la position (relief) et du pixel
 */
// buildTileNodes : construit le graphe (début).
function buildTileNodes(u) {
  // Variables numériques et vecteurs de la tuile (lus avant chaque rendu dans ses cases).
  const U = (name, fallback = 0) => liveUniform(u, name, fallback);
  // Lecture d'une texture de la tuile.
  const T = (name, q) => liveTexture(u, name, q);
  // Coordonnées de texture de la tuile.
  const vUv = uv();

  // ---------------------------------------------------------------------------------------------------------------
  // Sommet : relief (altitude Terrarium, mer en relief), directions de l'est et du nord pour l'éclairage du relief.
  // ---------------------------------------------------------------------------------------------------------------
  // Variables du relief.
  const hRect = U('hRect', new THREE.Vector4(0, 0, 1, 1)), hHas = U('hHas'), hUnit = U('hUnit'), reliefExag = U('reliefExag');
  // Variables de la mer.
  const oRect = U('oRect', new THREE.Vector4(0, 0, 1, 1)), oHas = U('oHas'), oceanOn = U('oceanOn');
  // Altitude d'un point de la tuile, en mètres (sommet : lecture au niveau 0) (début).
  const hMeters = Fn(([q]) => {
    // Altitude du relief (fond des océans à zéro sous −11 500 m).
    const h0 = terrariumNode(T('hMap', hRect.xy.add(q.mul(hRect.zw))).level(0)).toVar(), h = select(h0.lessThan(-11500), float(0), h0).toVar();
    // Résultat.
    const out = max(float(0), h).toVar();
    // Mer en relief (début).
    If(oceanOn.greaterThanEqual(0.5).and(h.lessThanEqual(0.5)), () => {
      // Bathymétrie dédiée, ou relief négatif.
      const o0 = terrariumNode(T('oMap', oRect.xy.add(q.mul(oRect.zw))).level(0)), o = select(o0.lessThan(-11500), float(0), o0);
      // Profondeur bornée.
      out.assign(select(oHas.greaterThan(0.5), clamp(o, -11500, 0), min(0, h)));
    // Fin de la mer.
    });
    // L'altitude.
    return out;
  // Fin de hMeters.
  });
  // Position soulevée par le relief (début).
  const position = Fn(() => {
    // Position de la géométrie.
    const p = positionLocal.toVar();
    // Relief actif : soulève le long de la normale.
    If(hHas.greaterThan(0.5).and(reliefExag.greaterThan(0)), () => { p.addAssign(normalLocal.mul(hMeters(vUv).mul(hUnit).mul(reliefExag))); });
    // La position.
    return p;
  // Fin de la position.
  })();
  // Est local (protégé aux pôles).
  const ea0 = vec3(normalLocal.z, 0, normalLocal.x.negate()), el = length(ea0), ea = select(el.greaterThan(1e-5), ea0.div(max(el, 1e-5)), vec3(1, 0, 0));
  // Est et nord dans le repère caméra (transmis au pixel).
  const vE = varying(normalize(modelViewMatrix.mul(vec4(ea, 0)).xyz), 'vE'), vNo = varying(normalize(modelViewMatrix.mul(vec4(cross(normalLocal, ea), 0)).xyz), 'vNo');

  // ---------------------------------------------------------------------------------------------------------------
  // Pixel.
  // ---------------------------------------------------------------------------------------------------------------
  // Variables de l'image et du calque.
  const baseRect = U('baseRect', new THREE.Vector4(0, 0, 1, 1)), ovRect = U('ovRect', new THREE.Vector4(0, 0, 1, 1)), ovOn = U('ovOn'), ovMode = U('ovMode');
  // Couleurs : gains et décalages (image, ancêtre, niveau).
  const colGain = U('colGain', new THREE.Vector3(1, 1, 1)), colOff = U('colOff', new THREE.Vector3()), parGain = U('parGain', new THREE.Vector3(1, 1, 1)), parOff = U('parOff', new THREE.Vector3());
  // Gains de niveau.
  const lvGain = U('lvGain', new THREE.Vector3(1, 1, 1)), lvOff = U('lvOff', new THREE.Vector3());
  // Taille de l'image, fondu avec l'ancêtre, opacité de tramage.
  const mapSize = U('mapSize', 256), parentRect = U('parentRect', new THREE.Vector4(0, 0, 1, 1)), fade = U('fade', 1), alpha = U('alpha', 1);
  // Éclairage.
  const sunV = U('sunV', new THREE.Vector3(1, 0, 0)), shade = U('shade', 1), airless = U('airless'), earthshine = U('earthshine', 0.5);
  // Couleurs globales (Lune), affinage par le détail.
  const colorOn = U('colorOn'), globalRect = U('globalRect', new THREE.Vector4(0, 0, 1, 1)), panOn = U('panOn');
  // Relief dans le pixel.
  const hSlope = U('hSlope'), hSize = U('hSize', 256), reliefShade = U('reliefShade'), reliefImg = U('reliefImg');
  // Mer dans le pixel.
  const oSlope = U('oSlope'), oSize = U('oSize', 256), oBoost = U('oBoost', 1);
  // Lumières de nuit.
  const ltRect = U('ltRect', new THREE.Vector4(0, 0, 1, 1)), ltHas = U('ltHas'), lpRect = U('lpRect', new THREE.Vector4(0, 0, 1, 1)), lpHas = U('lpHas'), ltFade = U('ltFade');
  // Interrupteurs et tailles des lumières.
  const lightsOn = U('lightsOn'), lgOn = U('lgOn'), lightView = U('lightView'), ltSize = U('ltSize', new THREE.Vector2(256, 256)), lgSize = U('lgSize', new THREE.Vector2(256, 256)), ltLinear = U('ltLinear');
  // Modèles et masque de l'eau.
  const surfModel = U('surfModel'), wOn = U('wOn'), gasModel = U('gasModel');
  // Détail simulé et coordonnées de la tuile.
  const detail = U('detail', new THREE.Vector2()), tileCoord = U('tileCoord', new THREE.Vector3());

  // Lecture d'une couleur des lumières (sRGB si la texture est lue en lumière linéaire), à dérivées imposées.
  const lightRead = (name, q, dx, dy) => { const c = T(name, q).grad(dx, dy).rgb; return select(ltLinear.greaterThan(0.5), lightEnc(c), c); };
  // Lumière d'une mosaïque : lecture normale, ou bicubique quand un texel couvre plusieurs pixels (début).
  const lightCore = (name, q, sz, dx, dy) => Fn(() => {
    // Niveau de détail.
    const l = lightLod(dx, dy, sz).toVar();
    // Résultat.
    const out = vec3(0).toVar();
    // Réduit : lecture avec dérivées.
    If(l.greaterThan(0), () => { out.assign(lightRead(name, q, dx, dy)); }).Else(() => {
      // Lecture au niveau 0.
      const o = vec2(0);
      // Couleur simple.
      const c = lightRead(name, q, o, o).toVar();
      // Part bicubique selon l'agrandissement.
      const s = clamp(l.negate().sub(0.5), 0, 1).toVar();
      // Par défaut : simple.
      out.assign(c);
      // Agrandi : bicubique en 4 lectures bilinéaires (début).
      If(s.greaterThan(0), () => {
        // Position dans les texels.
        const t = q.mul(sz).sub(0.5).toVar(), f = fract(t).toVar(), i = t.sub(f).toVar();
        // Puissances.
        const f2 = f.mul(f).toVar(), f3 = f2.mul(f).toVar();
        // Poids B-spline.
        const w0 = float(1).sub(f.mul(3)).add(f2.mul(3)).sub(f3).div(6), w1 = float(4).sub(f2.mul(6)).add(f3.mul(3)).div(6);
        // Poids B-spline (suite).
        const w2 = float(1).add(f.mul(3)).add(f2.mul(3)).sub(f3.mul(3)).div(6), w3 = f3.div(6);
        // Regroupements.
        const g0 = w0.add(w1).toVar(), g1 = w2.add(w3).toVar();
        // Points de lecture.
        const p0 = i.sub(0.5).add(w1.div(g0)).div(sz).toVar(), p1 = i.add(1.5).add(w3.div(g1)).div(sz).toVar();
        // Quatre lectures.
        const b = g0.y.mul(g0.x.mul(lightRead(name, p0, o, o)).add(g1.x.mul(lightRead(name, vec2(p1.x, p0.y), o, o))))
          .add(g1.y.mul(g0.x.mul(lightRead(name, vec2(p0.x, p1.y), o, o)).add(g1.x.mul(lightRead(name, p1, o, o)))));
        // Mélange.
        out.assign(mix(c, b, s));
      // Fin du bicubique.
      });
    // Fin du cas agrandi.
    });
    // La lumière.
    return out;
  // Fin de lightCore.
  })();
  // Halo des grandes villes : 4 niveaux plus flous de la mosaïque mondiale (début).
  const cityHalo = (q, dx, dy) => {
    // Niveau de détail.
    const l = lightLod(dx, dy, lgSize);
    // Lecture floutée au niveau k.
    const haloRead = (k) => { const e = exp2(k); return lightRead('lgMap', q, vec2(e.div(lgSize.x), 0), vec2(0, e.div(lgSize.y))); };
    // Somme pondérée des 4 niveaux.
    const h = [[1, 0.68], [2, 0.64], [3, 0.6], [4, 0.56]].reduce((acc, [k, w]) => acc.add(clamp(l.add(k), 0, 1).mul(w).mul(cityLight(haloRead(max(l.add(k), 0))))), float(0));
    // Lueur orangée.
    return vec3(1, 0.7, 0.4).mul(h).mul(1.2);
  // Fin de cityHalo.
  };

  // Pixel (début).
  const fragment = Fn(() => {
    // Hors de la tuile (jupes) : rien.
    If(vUv.x.lessThan(-0.002).or(vUv.x.greaterThan(1.002)).or(vUv.y.lessThan(-0.002)).or(vUv.y.greaterThan(1.002)), () => { Discard(); });
    // Image du fond et couleur corrigée.
    const bq = baseRect.xy.add(vUv.mul(baseRect.zw)).toVar();
    // Lecture.
    const b = T('map', bq).toVar();
    // Couleur.
    const col = clamp(b.rgb.mul(colGain).add(colOff), 0, 1).toVar();
    // Calque.
    const o = T('ovMap', ovRect.xy.add(vUv.mul(ovRect.zw))).toVar();
    // Terre : texels lissés et accentués quand un texel couvre plusieurs pixels (début).
    If(surfModel.greaterThan(0.5), () => {
      // Position en texels et pixels par texel.
      const up = bq.mul(mapSize).toVar(), ppt = float(1).div(max(length(fwidth(up)), 1e-4)).toVar();
      // Agrandi (début).
      If(ppt.greaterThan(1.5), () => {
        // Interpolation lissée.
        const uf = fract(up.sub(0.5)), ui = floor(up.sub(0.5)).add(0.5), uq = ui.add(uf.mul(uf).mul(uf.mul(-2).add(3))).div(mapSize).toVar();
        // Couleur lissée.
        col.assign(clamp(T('map', uq).rgb.mul(colGain).add(colOff), 0, 1));
        // Très agrandi : accentuation (début).
        If(ppt.greaterThan(2.5), () => {
          // Un texel.
          const ue = float(1).div(mapSize);
          // Flou diagonal.
          const bl = clamp(T('map', uq.add(vec2(ue, ue))).rgb.add(T('map', uq.sub(vec2(ue, ue))).rgb).mul(0.5).mul(colGain).add(colOff), 0, 1);
          // Accentuation.
          col.assign(clamp(col.add(col.sub(bl).mul(0.7).mul(smoothstep(2.5, 6, ppt))), 0, 1));
        // Fin de l'accentuation.
        });
      // Fin de l'agrandi.
      });
    // Fin de la Terre.
    });
    // Couleur du niveau.
    col.assign(clamp(col.mul(lvGain).add(lvOff), 0, 1));
    // Fondu avec l'ancêtre.
    If(fade.lessThan(0.999), () => { col.assign(mix(clamp(T('parentMap', parentRect.xy.add(vUv.mul(parentRect.zw))).rgb.mul(parGain).add(parOff), 0, 1), col, fade)); });
    // Couleur naturelle globale (Lune), ou gris.
    const gq = globalRect.xy.add(vUv.mul(globalRect.zw)).toVar();
    // Couleur naturelle.
    const nat = mix(vec3(0.55, 0.54, 0.52), T('colorMap', gq).rgb, colorOn).toVar();
    // Mode du calque : mélange (début).
    If(ovMode.lessThan(0.5), () => { col.assign(mix(col, o.rgb, o.a.mul(ovOn))); })
      // Estompage.
      .ElseIf(ovMode.lessThan(1.5), () => { col.mulAssign(mix(float(1), clamp(dot(o.rgb, LUMA()).div(0.71), 0.3, 1.7), o.a.mul(ovOn))); })
      // Affinage par le détail (panchromatique) (début).
      .ElseIf(panOn.greaterThan(0.5), () => {
        // Luminances.
        const nl = max(dot(nat, LUMA()), 0.04).toVar(), kl0 = dot(col, LUMA());
        // Luminance retenue.
        const kl = mix(nl, kl0, step(0.5, b.a).mul(smoothstep(0.006, 0.02, kl0)));
        // Chromie.
        const chroma = mix(vec3(1), nat.div(nl), 0.75);
        // Couleur.
        const c0 = chroma.mul(kl).mul(1.1).toVar();
        // Bornée.
        const c = c0.div(max(float(1), max(c0.r, max(c0.g, c0.b))));
        // Estompage du calque.
        const rw = smoothstep(0.2, 1, ovRect.z).mul(0.45).mul(o.a).mul(ovOn), r = clamp(dot(o.rgb, LUMA()).div(0.71), 0.3, 1.7);
        // Résultat.
        col.assign(c.mul(mix(float(1), r, rw)));
      // Fin de l'affinage.
      })
      // Sinon : couleur naturelle estompée par l'image.
      .Else(() => { col.assign(nat.mul(clamp(dot(col, LUMA()).div(0.71), 0.3, 1.7))); });
    // Détail simulé (début).
    If(detail.x.greaterThan(0.5), () => {
      // Taille d'un pixel en coordonnées de tuile.
      const fw = max(max(length(dFdx(vUv)), length(dFdy(vUv))), 1e-7);
      // Niveau dont une cellule fait 1 pixel, niveau d'un pixel de l'image.
      const lod = tileCoord.z.sub(log2(fw)), lnat = tileCoord.z.add(log2(baseRect.w)).add(8).toVar();
      // Base et fraction.
      const bb = lod.sub(6).toVar(), l0 = floor(bb).toVar(), fr = bb.sub(l0).toVar();
      // Somme.
      const n = float(0).toVar();
      // Quatre octaves (début).
      Loop(4, ({ i }) => {
        // Indice en flottant et niveau.
        const fk = float(i), L = l0.add(fk).toVar();
        // Poids glissant.
        const w0 = sin(fk.add(1).sub(fr).mul(3.14159265 * 0.25));
        // Poids : seulement plus fin que l'image réelle.
        const w = w0.mul(w0).mul(smoothstep(lnat.sub(2).sub(step(0.5, gasModel).mul(2)), lnat.sub(step(0.5, gasModel)), L)).toVar();
        // Trop faible : octave suivante.
        If(w.lessThan(0.001), () => { Continue(); });
        // Échelle et période.
        const s = exp2(L.sub(tileCoord.z)).toVar(), per = exp2(clamp(L.add(1), 4, 10)).toVar();
        // Point sur le treillis absolu.
        const p = vec2(mod(tileCoord.x.mul(s), 1024).add(vUv.x.mul(s)), mod(tileCoord.y.mul(s), 1024).add(float(1).sub(vUv.y).mul(s))).toVar();
        // Gaz : stries zonales (début).
        If(detail.x.lessThan(1.5), () => {
          // Point étiré.
          const q = vec2(p.x.mul(0.25), p.y).toVar();
          // Ondulé.
          q.y.addAssign(dNoise(q.mul(0.5).add(17), per.mul(0.125), 512).sub(0.5).mul(0.6));
          // Ajouté.
          n.addAssign(w.mul(dNoise(q, per.mul(0.25), 1024).sub(0.5)));
        // Sol : grain et cratères.
        }).Else(() => { n.addAssign(w.mul(dNoise(p, per, 1024).sub(0.5).mul(0.7).add(dCrater(p.mul(0.5), per.mul(0.5), 512)))); });
      // Fin des octaves.
      });
      // Détail appliqué.
      col.mulAssign(n.mul(detail.y).add(1));
    // Fin du détail.
    });
    // Pente du relief et son poids.
    const rlS = vec2(0).toVar(), rlW = float(0).toVar();
    // Relief mesuré (début).
    If(hHas.greaterThan(0.5).and(reliefShade.greaterThan(0)).and(reliefExag.greaterThan(0)), () => {
      // Position dans l'image d'altitude.
      const q = hRect.xy.add(vUv.mul(hRect.zw)).mul(hSize).sub(0.5).toVar(), i = floor(q).toVar(), f = q.sub(i).toVar();
      // Altitude d'un texel (positive).
      const hT = (off) => max(float(0), terrariumNode(T('hMap', i.add(off).div(hSize))));
      // Quatre texels.
      const h00 = hT(vec2(0.5, 0.5)).toVar(), h10 = hT(vec2(1.5, 0.5)).toVar(), h01 = hT(vec2(0.5, 1.5)).toVar(), h11 = hT(vec2(1.5, 1.5)).toVar();
      // Pente.
      const s = vec2(mix(h10.sub(h00), h11.sub(h01), f.y), mix(h01.sub(h00), h11.sub(h10), f.x)).mul(2).mul(hSlope).mul(max(reliefExag, 1)).toVar();
      // Mer en relief sous le niveau de la mer (début).
      If(oceanOn.greaterThan(0.5).and(oHas.greaterThan(0.5)).and(max(max(h00, h10), max(h01, h11)).lessThanEqual(0.5)), () => {
        // Position dans la bathymétrie.
        const oq = oRect.xy.add(vUv.mul(oRect.zw)).mul(oSize).sub(0.5).toVar(), oi = floor(oq).toVar(), ofr = oq.sub(oi).toVar();
        // Profondeur d'un texel.
        const oT = (off) => { const z = terrariumNode(T('oMap', oi.add(off).div(oSize))); return select(z.lessThan(-11500), float(0), min(0, z)); };
        // Quatre texels.
        const o00 = oT(vec2(0.5, 0.5)).toVar(), o10 = oT(vec2(1.5, 0.5)).toVar(), o01 = oT(vec2(0.5, 1.5)).toVar(), o11 = oT(vec2(1.5, 1.5)).toVar();
        // Pente du fond.
        s.assign(vec2(mix(o10.sub(o00), o11.sub(o01), ofr.y), mix(o01.sub(o00), o11.sub(o10), ofr.x)).mul(2).mul(oSlope).mul(max(reliefExag, 1)).mul(oBoost));
      // Fin de la mer.
      });
      // Gardée.
      rlS.assign(s); rlW.assign(reliefShade);
    // Relief déduit de l'image (début).
    }).ElseIf(reliefImg.greaterThan(0), () => {
      // Écart de lecture.
      const e = float(1.5).div(mapSize);
      // Différences de luminance.
      const dxL = dot(T('map', bq.add(vec2(e, 0))).rgb.sub(T('map', bq.sub(vec2(e, 0))).rgb), LUMA());
      // Selon y.
      const dyL = dot(T('map', bq.add(vec2(0, e))).rgb.sub(T('map', bq.sub(vec2(0, e))).rgb), LUMA());
      // Gardée.
      rlS.assign(vec2(dxL, dyL).mul(4)); rlW.assign(reliefImg);
    // Fin du relief.
    });
    // Estompage du relief.
    If(rlW.greaterThan(0), () => { col.mulAssign(mix(float(1), reliefLight(rlS), select(surfModel.greaterThan(0.5), rlW.mul(float(1).sub(shade)), rlW))); });
    // Normale et direction de vue.
    const N = normalize(modelNormalMatrix.mul(normalLocal)).toVar(), V = normalize(positionView.negate()).toVar();
    // Cosinus au Soleil, à la caméra et éclairement direct.
    const d = dot(N, sunV).toVar(), mu = max(dot(N, V), 0).toVar(), m0 = max(d, 0);
    // Part de jour et couleur éclairée (modèle général).
    const day = dayWeight(d, airless), lit = litColor(col, m0, mu, airless);
    // Nuit : bleutée avec air, cendrée sans.
    const night = mix(col.mul(vec3(0.024, 0.034, 0.06)).add(vec3(0, 0.0015, 0.004)), col.mul(vec3(0.012, 0.014, 0.017)).mul(earthshine.mul(0.8).add(0.2)), airless).toVar();
    // Vue de nuit.
    const lv = lightView, dayV = day.mul(float(1).sub(lv)).toVar(), sh = max(shade, lv).toVar();
    // Nuit relevée en vue de nuit.
    night.mulAssign(lv.mul(2).add(1));
    // Couleur de base.
    const base = mix(col, mix(night, lit, dayV), sh).toVar();
    // Modèle général : halo bleu du limbe (début).
    If(surfModel.lessThan(0.5).and(gasModel.lessThan(0.5)), () => {
      // Fresnel.
      const fr = pow(float(1).sub(mu), 3);
      // Halo.
      base.addAssign(vec3(0.25, 0.5, 1).mul(fr).mul(dayV.mul(0.96).add(0.04)).mul(0.65).mul(sh).mul(float(1).sub(airless)));
    // Terre : modèle physique (début).
    }).ElseIf(surfModel.greaterThan(0.5), () => {
      // Masque de l'eau : texture, sinon estimé d'après la couleur.
      const wm = select(wOn.greaterThan(0.5), T('wMap', gq).r, smoothstep(0, 0.08, col.b.sub(max(col.r.mul(1.1), col.g.mul(0.95)))).mul(float(1).sub(smoothstep(0.35, 0.5, dot(col, LUMA()))))).toVar();
      // Couleur en lumière linéaire.
      const cl = pow(earthGradeT(col, wm), vec3(2.2));
      // Normale du relief.
      const Nt = select(rlW.greaterThan(0), normalize(N.sub(normalize(vE).mul(rlS.x).add(normalize(vNo).mul(rlS.y)).mul(rlW))), N);
      // Éclairement.
      const E = earthIrradianceT(d, dot(Nt, sunV)).add(pow(vec3(0.05, 0.075, 0.13), vec3(2.2)));
      // Lumière renvoyée et reflet sur la mer.
      const ol = cl.mul(E).toVar();
      // Reflet.
      If(wm.greaterThan(0.01), () => { ol.addAssign(oceanGlintT(N, V, sunV, d, mu).mul(wm)); });
      // En sRGB, plancher bleuté la nuit.
      const eb = pow(ol, vec3(0.4545)).add(vec3(0, 0.0015, 0.004).mul(float(1).sub(smoothstep(-0.1, 0.1, d))));
      // Vue de nuit.
      const nv = col.mul(vec3(0.024, 0.034, 0.06)).add(vec3(0, 0.0015, 0.004)).mul(3);
      // Résultat.
      base.assign(mix(mix(col, eb, shade), nv, lv));
    // Fin de la Terre.
    });
    // Jupiter (début).
    If(gasModel.greaterThan(0.5), () => {
      // Colorimétrie.
      const jg = jupiterGradeT(col).toVar();
      // Lumière, ou vue de nuit.
      base.assign(mix(mix(jg, jupiterLightT(jg, d, mu), shade), col.mul(vec3(0.07, 0.1, 0.18)).add(vec3(0, 0.002, 0.005)), lv));
    // Fin de Jupiter.
    });
    // Coordonnées des lumières (tuile, parente, mosaïque mondiale) et leurs dérivées.
    const ltQ = ltRect.xy.add(vUv.mul(ltRect.zw)).toVar(), lpQ = lpRect.xy.add(vUv.mul(lpRect.zw)).toVar();
    // Dérivées.
    const ltX = dFdx(ltQ).toVar(), ltY = dFdy(ltQ).toVar(), lpX = dFdx(lpQ).toVar(), lpY = dFdy(lpQ).toVar(), lgX = dFdx(gq).toVar(), lgY = dFdy(gq).toVar();
    // Lumières de la nuit (début).
    If(ltHas.greaterThan(0.5).or(lpHas.greaterThan(0.5)).or(lgOn.greaterThan(0.5)).and(lightsOn.greaterThan(0.5).or(lv.greaterThan(0.5))), () => {
      // Part de nuit.
      const lwt = max(float(1).sub(smoothstep(-0.17, 0.02, d)), lv).toVar();
      // De nuit (début).
      If(lwt.greaterThan(0), () => {
        // Lumière des villes.
        const core = vec3(0).toVar();
        // Tuile de lumières entière.
        If(ltHas.greaterThan(0.5).and(ltFade.greaterThan(0.999)), () => { core.assign(lightCore('ltMap', ltQ, ltSize, ltX, ltY)); }).Else(() => {
          // Parente, ou mosaïque mondiale, ou rien.
          const cc = vec3(0).toVar();
          // Parente.
          If(lpHas.greaterThan(0.5), () => { cc.assign(lightCore('lpMap', lpQ, ltSize, lpX, lpY)); })
            // Mosaïque.
            .ElseIf(lgOn.greaterThan(0.5), () => { cc.assign(lightCore('lgMap', gq, lgSize, lgX, lgY)); });
          // Fondu vers la tuile de lumières.
          core.assign(cc);
          // Tuile en cours d'apparition.
          If(ltHas.greaterThan(0.5), () => { core.assign(mix(cc, lightCore('ltMap', ltQ, ltSize, ltX, ltY), ltFade)); });
        // Fin du fondu.
        });
        // Halo des villes.
        const halo = vec3(0).toVar();
        // Mosaïque mondiale présente.
        If(lgOn.greaterThan(0.5), () => { halo.assign(cityHalo(gq, lgX, lgY)); });
        // Lumière ajoutée.
        base.addAssign(lightKnee(core.mul(1.5).add(halo).mul(lv.mul(0.5).add(1))).mul(lwt).mul(sh));
      // Fin de la nuit.
      });
    // Fin des lumières.
    });
    // Fondu entre niveaux par tramage (cellules hexagonales).
    If(alpha.lessThan(0.999).and(alpha.lessThanEqual(bayer4(screenCoordinate.xy))), () => { Discard(); });
    // Le pixel.
    return vec4(base, 1);
  // Fin du pixel.
  })();
  // Les deux nœuds.
  return { position, fragment };
// Fin de buildTileNodes.
}

/**
 * Nœuds du shader d'une tuile, lisant ses propres variables `u` (material.uniforms). Un graphe par tuile : le graphe
 * partagé par toutes les tuiles (PR n° 330) changeait de texture d'un objet à l'autre dans le même rendu, ce que le
 * rendu WebGPU ne suivait pas (Saturne noire, Jupiter sans carte ; correct en WebGL 2). Le code généré est le même
 * pour toutes les tuiles : le shader compilé reste partagé par le cache de three.js.
 */
// Déclare et exporte tileNodes : les variables de la tuile.
export const tileNodes = (u) => buildTileNodes(u);

/**
 * Matériau d'une tuile : `uniforms` (objets { value }, modifiables) restent dans `material.uniforms`, comme avec
 * l'ancien ShaderMaterial ; le code des couches continue de les lire et de les remplacer.
 * @param {Record<string, { value: any }>} uniforms variables de la tuile
 * @param {object} [options] options du matériau (side, transparent…)
 */
// Déclare et exporte createTileMaterial (début).
export function createTileMaterial(uniforms, options = {}) {
  // Matériau à nœuds.
  const material = new MeshBasicNodeMaterial(options);
  // Variables (même nom qu'avant : material.uniforms).
  material.uniforms = uniforms;
  // Nœuds du relief et du pixel de cette tuile.
  const nodes = tileNodes(uniforms);
  // Posés.
  material.positionNode = nodes.position; material.fragmentNode = nodes.fragment;
  // Le matériau.
  return material;
// Fin de createTileMaterial.
}
