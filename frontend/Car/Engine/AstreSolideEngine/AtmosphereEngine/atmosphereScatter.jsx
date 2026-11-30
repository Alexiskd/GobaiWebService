// Diffusion de la lumière dans l'atmosphère en TSL (migration WebGPU) : Rayleigh + Mie le long du rayon de vue, avec
// l'atténuation vers le Soleil à chaque pas. Mêmes formules que l'ancien GLSL (SCATTER_GLSL). Les longueurs sont en
// rayons de l'astre ; la caméra est à `o`, le rayon de vue part dans la direction `d`.

// Importe les nœuds TSL utilisés.
import { Continue, Fn, If, Loop, dot, exp, float, length, max, min, pow, select, sqrt, vec2, vec3, vec4 } from 'three/tsl';

/**
 * Entrée et sortie d'un rayon (origine o, direction d) dans une sphère de rayon r centrée en 0 : (t entrée, t sortie),
 * ou (1, −1) s'il la manque. GLSL : atmoSphere.
 */
// Déclare et exporte atmoSphere (nœuds : o, d, r).
export const atmoSphere = /*@__PURE__*/ Fn(([o, d, r]) => {
  // Distance à la projection du centre.
  const b = dot(o, d), q = o.sub(d.mul(b));
  // Discriminant.
  const h = r.mul(r).sub(dot(q, q));
  // Demi-corde (0 si manqué).
  const hh = sqrt(max(h, 0));
  // Manqué : (1, −1) ; sinon les deux distances.
  return select(h.lessThan(0), vec2(1, -1), vec2(b.negate().sub(hh), b.negate().add(hh)));
// Fin de atmoSphere.
}).setLayout({ name: 'atmoSphere', type: 'vec2', inputs: [{ name: 'o', type: 'vec3' }, { name: 'd', type: 'vec3' }, { name: 'r', type: 'float' }] });

/**
 * Lumière diffusée le long du rayon de vue et part transmise. Renvoie vec4(couleur, part transmise) ; (0, 0, 0, 1)
 * si le rayon ne traverse pas l'air. GLSL : atmoScatter (dont le paramètre `out tv` devient la 4e composante).
 * @param {object} u nœuds uniform : betaR, hR, betaM, betaE, hM, gM, rGround, rTop, sunI, discGain
 * @param {number} steps pas le long du rayon de vue (QUALITY.scatterSteps)
 * @param {number} lightSteps pas vers le Soleil (QUALITY.lightSteps)
 */
// Déclare et exporte atmoScatter (début).
export const atmoScatter = (u, steps, lightSteps) => Fn(([o, d, sun]) => {
  // Résultat par défaut : rien de diffusé, tout transmis.
  const res = vec4(0, 0, 0, 1).toVar();
  // Entrée et sortie de l'atmosphère.
  const ta = atmoSphere(o, d, u.rTop).toVar();
  // Le rayon traverse l'atmosphère devant la caméra (début).
  If(ta.x.lessThanEqual(ta.y).and(ta.y.greaterThan(0)), () => {
    // Début et fin du parcours, gain et validité.
    const t0 = max(ta.x, 0).toVar(), t1 = ta.y.toVar(), gain = float(1).toVar(), ok = float(1).toVar();
    // Entrée et sortie du sol.
    const tg = atmoSphere(o, d, u.rGround).toVar();
    // Le rayon touche la sphère du sol (début).
    If(tg.x.lessThan(tg.y), () => {
      // Caméra sous le niveau de référence : rien.
      If(tg.x.lessThanEqual(0).and(tg.y.greaterThan(0)), () => { ok.assign(0); })
        // Le rayon touche le sol devant : parcours arrêté au sol, voile réduit.
        .ElseIf(tg.x.greaterThan(0), () => { t1.assign(min(t1, tg.x)); gain.assign(u.discGain); });
    // Fin du sol.
    });
    // Parcours valable (début).
    If(ok.greaterThan(0.5).and(t1.greaterThan(t0)), () => {
      // Longueur d'un pas, profondeurs optiques et lumières diffusées cumulées.
      const ds = t1.sub(t0).div(steps).toVar();
      // Cumuls.
      const oR = float(0).toVar(), oM = float(0).toVar(), sR = vec3(0).toVar(), sM = vec3(0).toVar();
      // Chaque pas le long du rayon de vue (début).
      Loop({ start: 0, end: steps, name: 'i' }, ({ i }) => {
        // Point au milieu du pas et son altitude.
        const p = o.add(d.mul(t0.add(float(i).add(0.5).mul(ds)))).toVar();
        // Altitude au-dessus du sol.
        const h = max(length(p).sub(u.rGround), 0);
        // Densités Rayleigh et Mie sur le pas.
        const dR = exp(h.negate().div(u.hR)).mul(ds).toVar(), dM = exp(h.negate().div(u.hM)).mul(ds).toVar();
        // Cumulées.
        oR.addAssign(dR); oM.addAssign(dM);
        // Point dans l'ombre de l'astre : pas de lumière du Soleil.
        const tp = atmoSphere(p, sun, u.rGround);
        // Ombre : pas suivant.
        If(tp.x.lessThan(tp.y).and(tp.y.greaterThan(0)), () => { Continue(); });
        // Sortie de l'atmosphère vers le Soleil et longueur d'un pas.
        const dl = atmoSphere(p, sun, u.rTop).y.div(lightSteps).toVar();
        // Profondeurs optiques vers le Soleil.
        const lR = float(0).toVar(), lM = float(0).toVar();
        // Chaque pas vers le Soleil (début).
        Loop({ start: 0, end: lightSteps, name: 'j' }, ({ j }) => {
          // Altitude du point.
          const hl = max(length(p.add(sun.mul(float(j).add(0.5).mul(dl)))).sub(u.rGround), 0);
          // Cumuls.
          lR.addAssign(exp(hl.negate().div(u.hR)).mul(dl)); lM.addAssign(exp(hl.negate().div(u.hM)).mul(dl));
        // Fin des pas vers le Soleil.
        });
        // Atténuation totale (vue + Soleil).
        const att = exp(u.betaR.mul(oR.add(lR)).add(u.betaE.mul(oM.add(lM))).negate()).toVar();
        // Lumière diffusée cumulée.
        sR.addAssign(att.mul(dR)); sM.addAssign(att.mul(dM));
      // Fin des pas le long du rayon.
      });
      // Part transmise (moyenne des trois couleurs).
      const tv = dot(exp(u.betaR.mul(oR).add(u.betaE.mul(oM)).negate()), vec3(1 / 3));
      // Cosinus de l'angle au Soleil.
      const mu = dot(d, sun);
      // Phase de Rayleigh.
      const pR = mu.mul(mu).add(1).mul(0.0596831);
      // Phase de Mie (Cornette-Shanks).
      const g2 = u.gM.mul(u.gM);
      // Phase de Mie.
      const pM = float(0.1193662).mul(float(1).sub(g2).mul(mu.mul(mu).add(1))).div(g2.add(2).mul(pow(max(g2.add(1).sub(u.gM.mul(mu).mul(2)), 1e-4), 1.5)));
      // Lumière diffusée.
      const c = u.sunI.mul(gain).mul(sR.mul(u.betaR).mul(pR).add(sM.mul(u.betaM).mul(pM)));
      // Couleur saturée doucement et part transmise.
      res.assign(vec4(vec3(1).sub(exp(c.negate())), tv));
    // Fin du parcours valable.
    });
  // Fin de la traversée.
  });
  // Le résultat.
  return res;
// Fin de atmoScatter.
});
