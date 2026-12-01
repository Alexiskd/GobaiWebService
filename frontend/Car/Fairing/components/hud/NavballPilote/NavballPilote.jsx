// Importe de React les crochets useCallback, useEffect, useRef, useState et useSyncExternalStore.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
// Importe les composants du kit d'interface (Tailwind CSS et Base UI).
import { Slider, Tooltip } from '@/Fairing/kit';
// Importe useHud, qui lit une valeur du magasin du HUD.
import { useHud } from '@/Engine/AstreSolideEngine/hudStore';
// Importe le crochet du pilotage en penchant le téléphone.
import { useDeviceCompass } from '@/Fairing/hooks/useDeviceCompass';
// Importe useViewport, qui donne la catégorie d'écran.
import { useViewport } from '@/Fairing/hooks/useViewport';
// Importe la position du pavé de zoom, edge et le placement dans la zone libre du téléphone.
import { HUD_TOP, ZOOM_BOTTOM, edge, freeZoneTop } from '@/Fairing/theme/layout';
// Importe les zones mesurées du téléphone.
import { useZoneValues } from '@/Fairing/hooks/useZones';
// Importe le composant Navball.
import Navball from '../Navball/index.js';
// Importe C, la palette de la navball.
import { C } from '../Navball/tokens.js';
// Importe plusieurs éléments du module tiltSensitivity (début de la liste).
import {
  // Les bornes et le pas de la sensibilité, puis le lecteur, le réglage et l'abonnement de la sensibilité du zoom.
  SENSITIVITY_MAX, SENSITIVITY_MIN, SENSITIVITY_STEP, getTiltZoomSensitivity, setTiltZoomSensitivity, subscribeTiltZoomSensitivity,
// Fin de la liste ; module d'origine.
} from '@/Engine/shared/lib/device/tiltSensitivity';
// Importe le calcul de l'attitude à partir d'une base.
import { attitudeFromBasis } from './attitude.js';
// Importe les icônes : cadenas, pilotage au téléphone et « Ma position ».
import { ArrowUpwardIcon, FlightTakeoffIcon, LockIcon, LockOpenIcon, MyLocationIcon } from '../../ui/icons.jsx';

// Taille du dessin d'origine de la navball, en pixels.
const DESIGN = 420;
// Largeur de la colonne.
const WIDTH = 48;          // largeur du bouton + du zoom
// Hauteur d'un bouton sous la boule.
const LOCK_H = 28;         // bouton N / cadenas sous la boule (ordinateur ; adapté à la place sur téléphone)
// Demi-hauteur du pavé de zoom.
const ZOOM_HALF = 48.5;    // demi-hauteur du ZoomPad (48 + 1 + 48)
// Écart entre le pavé de zoom et la navball.
const GAP = 8;
// Ta Navball telle quelle (canevas 388 px + marge de 16 px = 420 px), réduite pour tenir entière dans la case.
// Facteur de réduction du dessin d'origine.
const BALL_SCALE = WIDTH / DESIGN;
// Décalage du dessin dans sa case : aucun.
const BALL_OFFSET = 0;
// Vitesse de rotation de la boule, en radians par seconde.
const SPIN_RAD_PER_S = (2 * Math.PI) / 20; // boule toujours en mouvement : un tour en 20 s
// Rythme de la boule : 30 images par seconde sur ordinateur, 20 sur téléphone. La boule fait 48 px et tourne d'un tour
// en 20 s (18° par seconde) : plus d'images ne se voient pas, mais chaque image est un rendu React et un dessin du
// canvas — à 120 Hz (iPhone ProMotion, écrans rapides), c'était 120 dessins par seconde en plus de la scène 3D.
const NAVBALL_FRAME_MS = 1000 / 30;
// Rythme de la boule sur téléphone (pointeur imprécis, sans souris).
const NAVBALL_HANDHELD_FRAME_MS = 1000 / 20;
// navballFrameMs : durée d'une image de la boule selon l'appareil.
const navballFrameMs = () => (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches
  ? NAVBALL_HANDHELD_FRAME_MS : NAVBALL_FRAME_MS);

/**
 * NavballPilote — composante isolée : la navball (mode pilotage) de l'app Navball, réduite à la boule (48 px) +
 * le bouton N / cadenas, posée au-dessus des boutons +/−.
 * Navball en mode pilotage, branchée sur la caméra 3D dans les deux sens :
 *  - elle affiche en direct le cap, le tangage (inclinaison) et le roulis de la caméra ;
 *  - glisser horizontalement tourne la caméra (cap), verticalement l'incline (tangage), la molette règle le cap.
 * Le bouton N / cadenas bloque ou débloque l'orientation nord/sud ; tourner le cap à la main débloque.
 * Sur téléphone, les deux boutons du bas (flèche vers le haut : zoom seul ; décollage : zoom et déplacement
 * latéral) pilotent la caméra en penchant l'appareil, nord verrouillé.
 * Tout en bas de la colonne, l'icône « Ma position » : elle a quitté la barre d'outils pour se poser sous la boule.
 * Le clavier W/S A/D Q/E de la navball est désactivé ici : S ouvre déjà les sources de l'application.
 */
// Déclare et exporte le composant NavballPilote : HUD, moteur, verrou (faux par défaut), recalibrage, arrêt de la rotation automatique et messages.
export function NavballPilote({ hud, engine, locked = false, onRecalibrate, onStopAuto, push, positionLive, positionWaiting, onMyPosition }) {
  // Lit le mode compact.
  const { compact, coarse } = useViewport();
  // Lit les données de la boussole dans le HUD.
  const compass = useHud(hud, (s) => s.compass);
  // Référence : l'état courant du verrou.
  const lockedRef = useRef(locked);
  // Mise à jour à chaque rendu.
  lockedRef.current = locked;
  // Téléphone : pilotage en penchant l'appareil (boutons ⬆️ et 🚀 sous le verrou nord).
  // Pilotage en penchant le téléphone.
  const pilot = useDeviceCompass({ engine, push });
  // Référence : le pilotage courant.
  const pilotRef = useRef(pilot);
  // Mise à jour à chaque rendu.
  pilotRef.current = pilot;
  // Verrou relâché d'ailleurs (autre commande) : le pilotage au téléphone s'arrête avec lui.
  // Référence : l'état du verrou au rendu précédent.
  const wasLocked = useRef(locked);
  // Effet relancé quand le verrou change.
  useEffect(() => {
    // Si le verrou vient d'être relâché pendant un pilotage au téléphone, arrête ce pilotage.
    if (wasLocked.current && !locked && pilotRef.current.mode) pilotRef.current.stop();
    // Mémorise l'état du verrou.
    wasLocked.current = locked;
  // Fin de l'effet ; dépendance : le verrou.
  }, [locked]);

  // Orientation lue à chaque image ; la Navball (composante d'affichage) se redessine quand elle change.
  // État : l'attitude affichée (cap 0, tangage -90, roulis 0 au départ).
  const [attitude, setAttitude] = useState({ h: 0, p: -90, r: 0 });
  // Effet qui lit l'orientation à chaque image.
  useEffect(() => {
    // Sans moteur, rien à faire.
    if (!engine) return undefined;
    // Identifiant de la prochaine image d'animation.
    let raf = 0;
    // Dernière attitude affichée, inconnue au départ.
    let last = { h: NaN, p: NaN, r: NaN };
    // Angle de rotation de la boule et instant de l'image précédente.
    let spin = 0, prev = performance.now();
    // Durée d'une image de la boule (lue une fois) et échéance de la prochaine.
    const frameMs = navballFrameMs();
    let due = 0;
    // Rotation animée en continu autour de l'axe Nord-Sud de la boule (un tour en 20 s), ajoutée à la vue du globe.
    // turn : fait tourner un vecteur d'un angle donné autour de son troisième axe.
    const turn = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
    // Déclare tick, appelée à chaque image.
    const tick = (now = performance.now()) => {
      // Programme l'image suivante.
      raf = requestAnimationFrame(tick);
      // Avant l'échéance : rappel sauté (rien n'est calculé ni dessiné), sauf échéance aberrante.
      if (now + 1 < due && due - now < 4 * frameMs) return;
      // Prochaine échéance : une image plus tard, jamais dans le passé.
      due = Math.max(due + frameMs, now);
      // Fait avancer l'angle selon le temps écoulé, ramené à un tour.
      spin = (spin + ((now - prev) / 1000) * SPIN_RAD_PER_S) % (2 * Math.PI);
      // Mémorise l'instant de cette image.
      prev = now;
      // Boule = globe de l'astre ciblé vu par la caméra : elle tourne avec l'astre et quand la caméra se déplace.
      // Demande au moteur la vue du globe, s'il la fournit.
      const view = engine.globeView?.();
      // Sans vue, rien à faire.
      if (!view) return;
      // Calcule l'attitude à partir des deux axes de la vue, tournés de l'angle de rotation.
      const a = attitudeFromBasis({ f: turn(view.f, spin), r: turn(view.r, spin) });
      // Comparaison écrite pour que NaN (première image) compte comme un changement.
      // Si l'un des trois angles a changé de plus de 0,05 degré.
      if (!(Math.abs(a.h - last.h) <= 0.05 && Math.abs(a.p - last.p) <= 0.05 && Math.abs(a.r - last.r) <= 0.05)) {
        // Mémorise la nouvelle attitude.
        last = a;
        // La met dans l'état : la navball se redessine.
        setAttitude(a);
      // Fin du cas.
      }
    // Fin de tick.
    };
    // Lance la boucle.
    tick();
    // Nettoyage : arrête la boucle.
    return () => cancelAnimationFrame(raf);
  // Fin de l'effet ; dépendance : le moteur.
  }, [engine]);

  // onPilot : applique un changement de cap (dh) et de tangage (dp) ; début de la fonction mémorisée.
  const onPilot = useCallback(({ dh = 0, dp = 0 }) => {
    // Sans moteur, rien à faire.
    if (!engine) return;
    // Arrête la rotation automatique.
    onStopAuto?.();
    // Nord verrouillé (l'état par défaut) : le cap ne tourne pas à la main ; seul le cadenas libère le verrou.
    if (dh && lockedRef.current) dh = 0;
    // Plus rien à appliquer (cap ignoré, pas d'inclinaison) : rien.
    if (!dh && !dp) return;
    // Si le cap change pendant un pilotage au téléphone, arrête ce pilotage.
    if (dh && pilotRef.current.mode) pilotRef.current.stop(); // … et reprend la main sur le téléphone
    // Transmet le changement au moteur.
    engine.pilot({ dh, dp });
  // Fin de onPilot ; dépendances : le moteur et les deux rappels.
  }, [engine, onStopAuto]);

  // Pilotage au glisser sur la boule : horizontal = cap, vertical = inclinaison ; molette = cap.
  // Référence : la position du pointeur pendant le glisser, null sinon.
  const drag = useRef(null);
  // Référence vers la case de la boule.
  const ballRef = useRef(null);
  // Déclare onPointerDown : début du glisser.
  const onPointerDown = (e) => {
    // L'appui ne remonte pas aux éléments parents.
    e.stopPropagation();
    // Mémorise la position de départ.
    drag.current = { x: e.clientX, y: e.clientY };
    // Capture le pointeur.
    e.currentTarget.setPointerCapture(e.pointerId);
  // Fin de onPointerDown.
  };
  // Déclare onPointerMove : glisser en cours.
  const onPointerMove = (e) => {
    // Sans glisser en cours, rien à faire.
    if (!drag.current) return;
    // Déplacement horizontal et vertical depuis la dernière position.
    const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
    // Mémorise la nouvelle position.
    drag.current = { x: e.clientX, y: e.clientY };
    // Nombre de degrés par pixel.
    const k = (180 / (WIDTH * 0.68)) * 0.6; // degrés par pixel, comme le pilotage de l'app Navball
    // Horizontal : change le cap ; vertical : change le tangage.
    onPilot({ dh: -dx * k, dp: dy * k });
  // Fin de onPointerMove.
  };
  // onPointerUp : fin du glisser.
  const onPointerUp = () => { drag.current = null; };
  // Effet qui pose l'écouteur de molette.
  useEffect(() => {
    // Récupère la case de la boule.
    const el = ballRef.current;
    // Sans case, rien à faire.
    if (!el) return undefined;
    // wheel : bloque le défilement de la page et change le cap de 3 degrés, dans le sens de la molette.
    const wheel = (e) => { e.preventDefault(); e.stopPropagation(); onPilot({ dh: Math.sign(e.deltaY) * 3 }); };
    // Écouteur non passif, pour pouvoir bloquer le défilement.
    el.addEventListener('wheel', wheel, { passive: false });
    // Nettoyage : retire l'écouteur.
    return () => el.removeEventListener('wheel', wheel);
  // Fin de l'effet ; dépendance : onPilot.
  }, [onPilot]);

  // Lit la sensibilité du zoom par inclinaison et s'y abonne.
  const zoomSensitivity = useSyncExternalStore(subscribeTiltZoomSensitivity, getTiltZoomSensitivity, getTiltZoomSensitivity);
  // Zones du téléphone (zone du titre et dock), mesurées : la navball se place dans l'espace libre entre les deux.
  const zones = useZoneValues();

  // Sans moteur, rien n'est affiché.
  if (!engine) return null;
  // Nombre de boutons sous la boule : le verrou, deux de plus si le pilotage au téléphone est disponible, un de plus
  // avec « Ma position ».
  const buttons = 1 + (pilot.available ? 2 : 0) + (onMyPosition ? 1 : 0);
  // Espace libre entre les zones du téléphone (valeurs de repli avant la première mesure).
  const free = (typeof window === 'undefined' ? 800 : window.innerHeight) - (zones.top || 64) - (zones.bottom || 60);
  // Téléphone dont l'espace libre est trop bas pour une colonne aux boutons de 44 px (paysage, bande des astres ou
  // tiroir ouvert) : la navball passe en rangée (boule puis boutons de 44 × 48 px côte à côte) sous la zone du titre.
  const row = compact && free < WIDTH + buttons * 45 + 16;
  // Plus de place du tout, même pour la rangée (tiroir Informations déplié jusqu'en haut) : la navball s'efface le
  // temps que le tiroir soit déplié ; le replier la fait revenir.
  const hidden = compact && free < WIDTH + 16;
  // Hauteur d'un bouton : en rangée, toute la hauteur de la boule ; en colonne sur téléphone ou sur écran tactile
  // (tablette), 44 px (cible tactile) ; ordinateur, 28 px.
  const btnH = row ? WIDTH : compact || coarse ? 44 : LOCK_H;
  // Largeur d'un bouton : 44 px en rangée, la largeur de la colonne sinon.
  const btnW = row ? 44 : WIDTH;
  // Hauteur du panneau : la boule, puis chaque bouton et son filet (en rangée : la boule seule).
  const panelH = row ? WIDTH : WIDTH + buttons * (1 + btnH);
  // Orientation des filets entre la boule et les boutons.
  const rule = row ? { orientation: 'vertical', flexItem: true } : {};
  // Infobulle de « Ma position » : pendant l'attente, pendant le suivi, ou au repos.
  const positionHint = positionWaiting
    // Attente de la géolocalisation.
    ? 'Recherche de votre position…'
    // Suivi en direct, ou proposition de l'activer.
    : positionLive ? 'Zoomer sur ma position (suivie en direct) · arrêter le suivi' : 'Zoomer sur ma position et la suivre en direct';
  // Quatre états seulement : rien, 🔒 seul, ⬆️ + 🔒, 🚀 + 🔒. Jamais ⬆️ et 🚀 ensemble, jamais l'un des deux sans 🔒.
  // Infobulle du bouton ⬆️ : si ce mode est actif…
  const arrowHint = pilot.mode === 'arrow'
    // … ce qu'il fait et comment l'arrêter…
    ? 'Téléphone aux commandes, nord verrouillé : avant/arrière pour zoomer et dézoomer, rien d’autre · arrêter'
    // … sinon ce qu'il propose.
    : 'Zoomer et dézoomer en penchant le téléphone, sans déplacement (verrouille le nord en haut)';
  // Infobulle du bouton 🚀 : si ce mode est actif…
  const shipHint = pilot.mode === 'ship'
    // … ce qu'il fait et comment l'arrêter…
    ? 'Téléphone aux commandes, nord verrouillé : avant/arrière pour zoomer et dézoomer, droite/gauche pour se déplacer · arrêter'
    // … sinon ce qu'il propose.
    : 'Zoomer en penchant le téléphone et se déplacer à droite ou à gauche (verrouille le nord en haut)';
  // Relâcher le verrou arrête aussi le pilotage au téléphone.
  // onLock : arrête le pilotage au téléphone si le verrou est relâché, puis bascule le verrou.
  const onLock = () => { if (locked && pilot.mode) pilot.stop(); onRecalibrate?.(); };
  // ⬆️ ou 🚀 : un appui sur le mode actif l'arrête (🔒 reste) ; sinon il démarre, remplace l'autre et verrouille le nord.
  // Déclare onMode : appui sur ⬆️ ou 🚀.
  const onMode = async (next) => {
    // Appui sur le mode déjà actif : arrêt.
    if (pilot.mode === next) { pilot.stop(); return; }
    // Arrête la rotation automatique.
    onStopAuto?.();
    // Démarre le mode ; s'il démarre et que le nord n'est pas verrouillé, le verrouille.
    if ((await pilot.start(next)) && !lockedRef.current) onRecalibrate?.();
  // Fin de onMode.
  };
  // Le nord de référence : celui du système solaire ou celui de l'astre.
  const ref = compass?.system ? 'du système' : 'de l’astre';
  // Infobulle du verrou : s'il est actif…
  const lockHint = locked
    // … l'orientation en cours et le moyen de la débloquer…
    ? `Nord ${ref} verrouillé en haut (par défaut) · toucher pour débloquer l’orientation`
    // … sinon l'état débloqué et le moyen de revenir.
    : `Orientation débloquée · toucher pour verrouiller de nouveau le nord ${ref} en haut`;

  // Même colonne que les boutons +/− (ZoomPad) : même bord droit, même largeur (48 px), posée juste au-dessus.
  // Placement vertical commun à la navball et à sa réglette de sensibilité.
  // Placement vertical : en mode compact…
  const vertical = compact
    // … centré dans la zone libre entre le bandeau titre et les étages du bas…
    ? (row ? { top: `calc(${HUD_TOP} + 8px)` } : { top: freeZoneTop(panelH) })
    // … sinon juste au-dessus du pavé de zoom.
    : { bottom: edge('bottom', ZOOM_BOTTOM + 2 * ZOOM_HALF + GAP) };
  // Distance au bord droit : 8 px en mode compact, 14 px sinon.
  const side = compact ? 8 : 14;
  // Aucune place sur l'écran du téléphone (tiroir déplié jusqu'en haut) : rien, le temps qu'il soit replié.
  if (hidden) return null;

  // Début du rendu.
  return (
    // Fragment : regroupe la réglette et la navball.
    <>
    {/* Pilotage en cours : réglette de sensibilité avancer / reculer, à gauche de la navball. */}
    {/* Pendant un pilotage au téléphone (début). */}
    {pilot.mode && (
      // Carte de la réglette (début de la balise).
      <div
        // Rôle de groupe.
        role="group"
        // Nom pour les lecteurs d'écran.
        aria-label="Sensibilité avancer / reculer"
        // Début du style.
        className="g-paper fixed z-[20] w-10 flex flex-col items-center gap-1 py-1.5 [background-image:none] touch-none" style={{ ...(row ? { right: edge('right', side), top: `calc(${HUD_TOP} + ${8 + WIDTH + 6}px)` } : { right: edge('right', side + WIDTH + 6), ...vertical }), height: row ? Math.max(80, Math.min(160, free - WIDTH - 30)) : panelH, backgroundColor: C.bg, color: C.fg }}
      // Fin de la balise ouvrante.
      >
        {/* La valeur de la sensibilité, en petit, décorative. */}
        <span aria-hidden="true" className="text-[10px] font-bold leading-none tabular-nums">
          {/* Le signe × suivi de la valeur au format français. */}
          ×{zoomSensitivity.toLocaleString('fr-FR')}
        {/* Fin de la valeur. */}
        </span>
        {/* La réglette (début de la balise). */}
        <Slider
          // Verticale.
          orientation="vertical"
          // Petite taille.
          size="small"
          // Nom pour les lecteurs d'écran.
          aria-label="Sensibilité avancer / reculer"
          // Valeur courante.
          value={zoomSensitivity}
          // Valeur minimale.
          min={SENSITIVITY_MIN}
          // Valeur maximale.
          max={SENSITIVITY_MAX}
          // Pas.
          step={SENSITIVITY_STEP}
          // Au changement : enregistre la nouvelle sensibilité.
          onChange={(e, v) => setTiltZoomSensitivity(v)}
          // Prend la hauteur restante, en ambre, avec un curseur de 18 px.
          className="flex-1 min-h-0" thumbClassName="w-[18px] h-[18px]" style={{ '--color-primary': C.amber }}
        // Fin de la réglette.
        />
      {/* Fin de la carte de la réglette. */}
      </div>
    // Fin du cas « pilotage ».
    )}
    {/* Carte de la navball (début de la balise). */}
    <section
      // Nom pour les lecteurs d'écran.
      aria-label="Navball, pilotage de la caméra"
      // Début du style.
      className={`g-paper fixed z-[20] ${row ? 'w-auto' : 'w-12'} flex ${row ? 'flex-row' : 'flex-col'} overflow-hidden [background-image:none]`} style={{ right: edge('right', side), ...vertical, backgroundColor: C.bg, color: C.fg }}
    // Fin de la balise ouvrante.
    >
      {/* Dessin pensé pour un grand canevas : rendu à 420 px puis réduit (le glisser suit la réduction). */}
      {/* La case de la boule (début de la balise). */}
      <div
        // Référence pour l'écouteur de molette.
        ref={ballRef}
        // Début du glisser.
        onPointerDown={onPointerDown}
        // Glisser en cours.
        onPointerMove={onPointerMove}
        // Fin du glisser.
        onPointerUp={onPointerUp}
        // Glisser annulé.
        onPointerCancel={onPointerUp}
        // Infobulle d'aide.
        title="Glisser : cap (horizontal) et inclinaison (vertical) · molette : cap"
        // Début du style.
        className="relative w-12 h-12 overflow-hidden cursor-grab touch-none active:cursor-grabbing"
      // Fin de la balise ouvrante.
      >
        {/* Navball d'origine (version GitHub), entière, sans effet ajouté. */}
        {/* Le dessin d'origine, réduit depuis son coin supérieur gauche, sans capter les clics. */}
        <div className="w-105 [transform-origin:top_left] absolute top-0 left-0 pointer-events-none" style={{ transform: `scale(${BALL_SCALE})` }}>
          {/* La navball, avec l'attitude courante. */}
          <Navball attitude={attitude} size={DESIGN - 32} displayScale={BALL_SCALE} />
        {/* Fin du dessin. */}
        </div>
      {/* Fin de la case de la boule. */}
      </div>
      {/* Filet de séparation. */}
      <hr className="g-divider" style={{ borderColor: C.line }} />
      {/* Infobulle du verrou, placée à gauche. */}
      <Tooltip title={lockHint} placement="left">
        {/* Balise span : l'infobulle fonctionne même quand le bouton est désactivé. */}
        <span>
          {/* Le bouton du verrou (début de la balise). */}
          <button type="button"
            // Nom, état enfoncé, désactivation sans boussole, et action au clic.
            aria-label={lockHint} aria-pressed={!locked} disabled={!compass} onClick={onLock}
            // Taille, police et graisse du bouton…
            className="g-base grid place-items-center text-[13px] font-bold hover:bg-white/8" style={{ width: btnW, height: btnH, fontFamily: C.display, color: locked ? C.fg : C.bg, backgroundColor: locked ? undefined : C.amber }}
          // Fin de la balise ouvrante.
          >
            {/* Cadenas fermé par défaut (nord verrouillé) ; une fois touché, cadenas ouvert sur fond coloré : le
                déblocage est actif. */}
            {locked ? <LockIcon className="text-[16px] block" /> : <LockOpenIcon className="text-[16px] block" />}
          {/* Fin du bouton du verrou. */}
          </button>
        {/* Fin de la balise span. */}
        </span>
      {/* Fin de l'infobulle. */}
      </Tooltip>
      {/* Si le pilotage au téléphone est disponible : un bouton pour chacun des deux modes (début). */}
      {pilot.available && [['arrow', ArrowUpwardIcon, arrowHint], ['ship', FlightTakeoffIcon, shipHint]].map(([id, Icon, hint]) => {
        // Ce mode est-il actif ?
        const on = pilot.mode === id;
        // Début du rendu du bouton.
        return (
          // Conteneur du bouton.
          <div key={id}>
            {/* Filet de séparation. */}
            <hr className="g-divider" style={{ borderColor: C.line }} />
            {/* Le bouton du mode (début de la balise). */}
            <button type="button"
              // Nom, infobulle, état enfoncé, et action au clic.
              aria-label={hint} title={hint} aria-pressed={on} onClick={() => onMode(id)}
              // Taille du bouton…
              className="g-base grid place-items-center text-[14px] leading-none hover:bg-white/8" style={{ width: btnW, height: btnH, backgroundColor: on ? C.amber : undefined }}
            // Fin de la balise ouvrante.
            >
              {/* L'icône du mode. */}
              <Icon className="text-[16px] block" />
            {/* Fin du bouton du mode. */}
            </button>
          {/* Fin du conteneur. */}
          </div>
        // Fin du rendu du bouton.
        );
      // Fin des boutons de mode.
      })}
      {/* « Ma position » (si le rappel existe) : dernière case de la colonne, en icône (début). */}
      {onMyPosition && (
        // Conteneur du bouton.
        <div>
          {/* Filet de séparation. */}
          <hr className="g-divider" style={{ borderColor: C.line }} />
          {/* Infobulle, placée à gauche. */}
          <Tooltip title={positionHint} placement="left">
            {/* Balise span : l'infobulle fonctionne même quand le bouton est désactivé. */}
            <span>
              {/* Le bouton (début de la balise). */}
              <button type="button"
                // Nom, état enfoncé pendant le suivi, coupé pendant l'attente, et action au clic.
                aria-label="Ma position" aria-pressed={Boolean(positionLive)} disabled={Boolean(positionWaiting)} onClick={onMyPosition}
                // Taille du bouton et taille de l'icône…
                className="g-base grid place-items-center text-[17px] leading-none hover:bg-white/8 disabled:opacity-45" style={{ width: btnW, height: btnH, color: positionLive ? C.bg : C.fg, backgroundColor: positionLive ? C.amber : undefined }}
              // Fin de la balise ouvrante.
              >
                {/* L'icône de position, décorative (le nom est porté par aria-label). */}
                <MyLocationIcon className="text-[17px] block" />
              {/* Fin du bouton. */}
              </button>
            {/* Fin de la balise span. */}
            </span>
          {/* Fin de l'infobulle. */}
          </Tooltip>
        {/* Fin du conteneur. */}
        </div>
      // Fin de « Ma position ».
      )}
    {/* Fin de la carte de la navball. */}
    </section>
    {/* Fin du fragment. */}
    </>
  // Fin du rendu.
  );
// Fin de NavballPilote.
}
