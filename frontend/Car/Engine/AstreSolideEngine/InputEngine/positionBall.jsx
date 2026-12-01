/**
 * Sphère de position : la position de l'utilisateur est montrée par une petite sphère qui dit vers où pointe le haut
 * du téléphone, à la manière d'une navball. Le centre de la sphère est la direction visée par le haut de l'appareil :
 * on y lit le cap (N, E, S, O sur l'horizon), la hauteur (ciel clair en haut, sol sombre en bas, H au zénith, B au
 * nadir) et la bascule gauche-droite (l'horizon penche). Calculs purs, testés dans positionBall.test.jsx ; seul
 * drawBall touche un canevas.
 *
 * Repère du monde : x vers l'est, y vers le nord, z vers le haut. `axes` : les trois axes du téléphone dans ce repère
 * ({ x: côté droit de l'écran, y: haut de l'écran, z: sortant de l'écran }).
 */

// Convertit des degrés en radians.
const RAD = Math.PI / 180;
// Produit scalaire de deux vecteurs [x, y, z].
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Axes d'un téléphone tenu à plat, écran vers le ciel, le haut pointé vers le cap `headingDeg` (0 = nord, 90 = est).
 * Sert sans gyroscope (ordinateur, autorisation refusée) : la sphère montre alors seulement le cap.
 */
// Déclare et exporte levelAxes (début).
export function levelAxes(headingDeg = 0) {
  // Cap en radians (0 si illisible).
  const h = (Number.isFinite(Number(headingDeg)) ? Number(headingDeg) : 0) * RAD;
  // Haut de l'écran vers le cap, côté droit à 90° à droite, dos de l'appareil vers le sol.
  return { x: [Math.cos(h), -Math.sin(h), 0], y: [Math.sin(h), Math.cos(h), 0], z: [0, 0, 1] };
// Fin de levelAxes.
}

/**
 * Axes du téléphone lus dans un événement d'orientation (`alpha`, `beta`, `gamma` en degrés), ou null s'il ne donne
 * aucun angle. iPhone : le cap vient de `webkitCompassHeading` (son `alpha` n'est pas calé sur le nord) ; Android :
 * `alpha` d'un événement absolu. Rotation de la norme W3C : R = Z(alpha) · X(beta) · Y(gamma).
 */
// Déclare et exporte deviceAxes (début).
export function deviceAxes(event) {
  // Cap magnétique de l'iPhone, s'il existe.
  const ios = event?.webkitCompassHeading != null ? Number(event.webkitCompassHeading) : NaN;
  // Angle autour de la verticale : déduit du cap de l'iPhone, sinon alpha.
  const alphaDeg = Number.isFinite(ios) ? 360 - ios : (event?.alpha != null ? Number(event.alpha) : NaN);
  // Aucun angle lisible : rien.
  if (!Number.isFinite(alphaDeg)) return null;
  // Bascules avant-arrière et gauche-droite (0 si absentes).
  const betaDeg = event?.beta != null && Number.isFinite(Number(event.beta)) ? Number(event.beta) : 0;
  const gammaDeg = event?.gamma != null && Number.isFinite(Number(event.gamma)) ? Number(event.gamma) : 0;
  // Sinus et cosinus des trois angles.
  const ca = Math.cos(alphaDeg * RAD), sa = Math.sin(alphaDeg * RAD);
  const cb = Math.cos(betaDeg * RAD), sb = Math.sin(betaDeg * RAD);
  const cg = Math.cos(gammaDeg * RAD), sg = Math.sin(gammaDeg * RAD);
  // Colonnes de la matrice de rotation : les axes de l'appareil dans le repère du monde.
  return {
    x: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg],
    y: [-sa * cb, ca * cb, sb],
    z: [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg],
  };
// Fin de deviceAxes.
}

/**
 * Place d'une direction du monde `d` sur la sphère : { x, y } de −1 à 1 (x vers la droite, y vers le haut) et `depth`
 * (1 : au centre, face à nous ; 0 : sur le bord ; négatif : derrière, invisible).
 */
// Déclare et exporte projectDirection.
export const projectDirection = (axes, d) => ({ x: dot(d, axes.x), y: dot(d, axes.z), depth: dot(d, axes.y) });

/** Repères de la sphère : les quatre points cardinaux sur l'horizon, le zénith (haut) et le nadir (bas). */
export const BALL_MARKS = Object.freeze([
  { label: 'N', d: [0, 1, 0] }, { label: 'E', d: [1, 0, 0] }, { label: 'S', d: [0, -1, 0] }, { label: 'O', d: [-1, 0, 0] },
  { label: 'H', d: [0, 0, 1] }, { label: 'B', d: [0, 0, -1] },
]);

/** Repères visibles (devant, pas trop près du bord), avec leur place : [{ label, x, y, depth }]. */
// Déclare et exporte visibleMarks.
export const visibleMarks = (axes, minDepth = 0.2) => BALL_MARKS
  .map((m) => ({ label: m.label, ...projectDirection(axes, m.d) }))
  .filter((m) => m.depth > minDepth);

/** Cap du haut du téléphone (0 = nord, 90 = est) et hauteur visée (degrés, + vers le ciel), lus dans ses axes. */
// Déclare et exporte aimOf (début).
export function aimOf(axes) {
  // Direction du haut de l'écran.
  const [e, n, u] = axes.y;
  // Cap : angle depuis le nord, vers l'est ; hauteur : angle au-dessus de l'horizon.
  return { headingDeg: ((Math.atan2(e, n) / RAD) + 360) % 360, elevationDeg: Math.asin(Math.max(-1, Math.min(1, u))) / RAD };
// Fin de aimOf.
}

/** Couleurs de la sphère : ciel, sol, ligne d'horizon, lettres, bord (rouge, vert, bleu). */
export const BALL_COLORS = Object.freeze({ sky: [61, 139, 255], ground: [16, 24, 44], horizon: [255, 255, 255], ink: '#ffffff', rim: 'rgba(255,255,255,0.95)' });

/**
 * Dessine la sphère dans un canevas carré de `size` pixels : chaque pixel du disque regarde une direction du monde,
 * peinte en ciel si elle monte, en sol si elle descend, avec un trait blanc sur l'horizon et un ombrage vers le bord.
 * Par-dessus : les lettres visibles, un repère fixe au centre (là où pointe le haut du téléphone) et le bord.
 */
// Déclare et exporte drawBall (début).
export function drawBall(ctx, size, axes, colors = BALL_COLORS) {
  // Image du disque, pixel par pixel.
  const img = ctx.createImageData(size, size), data = img.data, half = size / 2, R = half - 1.5;
  // Composante « vers le haut » des trois axes : suffit à savoir si une direction monte ou descend.
  const ux = axes.x[2], uy = axes.z[2], uz = axes.y[2];
  for (let py = 0; py < size; py++) {
    // Ordonnée du pixel sur la sphère (vers le haut).
    const y = -(py + 0.5 - half) / R;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - half) / R, r2 = x * x + y * y;
      // Hors du disque : transparent.
      if (r2 > 1) continue;
      // Profondeur du point de la sphère, puis hauteur de la direction regardée (−1 nadir … 1 zénith).
      const z = Math.sqrt(1 - r2), up = x * ux + y * uy + z * uz;
      // Ciel ou sol ; un trait blanc sur l'horizon.
      const base = Math.abs(up) < 0.045 ? colors.horizon : up > 0 ? colors.sky : colors.ground;
      // Ombrage : plus sombre vers le bord (relief de sphère) ; bord adouci sur un pixel.
      const shade = 0.55 + 0.45 * z, alpha = Math.max(0, Math.min(1, (1 - Math.sqrt(r2)) * R));
      const i = (py * size + px) * 4;
      data[i] = base[0] * shade; data[i + 1] = base[1] * shade; data[i + 2] = base[2] * shade; data[i + 3] = 255 * alpha;
    }
  }
  ctx.clearRect(0, 0, size, size);
  ctx.putImageData(img, 0, 0);
  // Lettres visibles : plus petites et plus pâles vers le bord.
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = colors.ink;
  for (const m of visibleMarks(axes)) {
    ctx.globalAlpha = Math.min(1, 0.35 + m.depth);
    ctx.font = `700 ${Math.round(size * (0.2 + 0.12 * m.depth))}px system-ui, sans-serif`;
    ctx.fillText(m.label, half + m.x * R * 0.92, half - m.y * R * 0.92);
  }
  ctx.globalAlpha = 1;
  // Repère fixe au centre : un chevron, là où pointe le haut du téléphone.
  ctx.strokeStyle = colors.ink; ctx.lineWidth = Math.max(1.5, size * 0.035); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(half - size * 0.11, half + size * 0.06); ctx.lineTo(half, half - size * 0.05); ctx.lineTo(half + size * 0.11, half + size * 0.06);
  ctx.stroke();
  // Bord blanc.
  ctx.strokeStyle = colors.rim; ctx.lineWidth = Math.max(2, size * 0.05);
  ctx.beginPath(); ctx.arc(half, half, R - ctx.lineWidth / 2 + 1, 0, 2 * Math.PI); ctx.stroke();
// Fin de drawBall.
}
