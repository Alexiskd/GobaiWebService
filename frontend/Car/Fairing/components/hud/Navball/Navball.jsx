// Importe React et les crochets useEffect et useRef.
import React, { useEffect, useRef } from "react";
// Importe drawInstrument, qui dessine l'instrument.
import { drawInstrument } from "./renderer.js";
// Importe C, la palette de la navball.
import { C } from "./tokens.js";

// Attitude par défaut (début de l'objet).
const DEFAULT_ATTITUDE = {
  // Cap nul.
  h: 0,
  // Tangage nul.
  p: 0,
  // Roulis nul.
  r: 0
// Fin de l'objet.
};

// Déclare et exporte par défaut le composant Navball (début de la liste des propriétés).
export default function Navball({
  // L'attitude à afficher, celle par défaut si elle manque.
  attitude = DEFAULT_ATTITUDE,
  // La taille en pixels, 300 par défaut.
  size = 300,
  // Réduction CSS appliquée par le parent (transform: scale) : le canvas est dessiné à la taille vraiment affichée.
  // Ex. NavballPilote : 388 px réduits à 48 px (× 0,114) — sans ce facteur, le canvas faisait 1 164 px de côté sur un
  // écran à densité 3 (1,35 million de pixels redessinés à chaque image), pour 144 pixels affichés.
  displayScale = 1
// Fin de la liste des propriétés.
}) {
  // Référence vers le canvas affiché.
  const canvasRef = useRef(null);
  // Référence vers le canvas hors écran et ses données.
  const offscreenRef = useRef(null);

  // Taille sûre : un nombre d'au moins 1 px, 300 si la valeur est illisible.
  const safeSize = Math.max(1, Number(size) || 300);

  // Cap : si la valeur est un nombre fini…
  const h = Number.isFinite(Number(attitude?.h))
    // … cette valeur…
    ? Number(attitude.h)
    // … sinon 0.
    : 0;

  // Tangage : si la valeur est un nombre fini…
  const p = Number.isFinite(Number(attitude?.p))
    // … cette valeur…
    ? Number(attitude.p)
    // … sinon 0.
    : 0;

  // Roulis : si la valeur est un nombre fini…
  const r = Number.isFinite(Number(attitude?.r))
    // … cette valeur…
    ? Number(attitude.r)
    // … sinon 0.
    : 0;

  // Réduction affichée : un nombre entre 0,05 et 1 (1 si la valeur est illisible).
  const scale = Math.min(1, Math.max(0.05, Number(displayScale) || 1));
  // Densité de pixels de l'écran, plafonnée à 3, multipliée par la réduction : pixels réels par pixel de dessin.
  const dpr = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, 3) * scale;
  // Taille réelle du canvas en pixels physiques (au moins 16).
  const physicalSize = Math.max(16, Math.round(safeSize * dpr));
  // Côté de l'image de la boule : son diamètre à l'écran (0,68 du canvas) avec 25 % de marge, multiple de 8,
  // entre 48 et 256 pixels (avant : toujours 256, soit 65 536 rayons calculés par image pour une boule de 90 pixels).
  const ballN = Math.min(256, Math.max(48, Math.ceil((physicalSize * 0.68 * 1.25) / 8) * 8));

  // Effet qui prépare le canvas hors écran, refait seulement si le côté de la boule change.
  useEffect(() => {
    // Côté de l'image de la boule.
    const N = ballN;

    // Crée un canvas qui n'est pas affiché.
    const offCanvas = document.createElement("canvas");

    // Fixe sa largeur.
    offCanvas.width = N;
    // Fixe sa hauteur.
    offCanvas.height = N;

    // Demande son contexte de dessin 2D (début de l'appel).
    const octx = offCanvas.getContext("2d", {
      // Option : ses pixels seront lus souvent.
      willReadFrequently: true
    // Fin de l'appel.
    });

    // Sans contexte, on abandonne.
    if (!octx) return;

    // Crée le tableau de pixels de l'image.
    const img = octx.createImageData(N, N);

    // Range le tout dans la référence (début de l'objet).
    offscreenRef.current = {
      // Le canvas hors écran.
      offCanvas,
      // Son contexte.
      octx,
      // Son tableau de pixels.
      img,
      // Sa taille.
      N
    // Fin de l'objet.
    };

    // Fonction de nettoyage.
    return () => {
      // Vide la référence.
      offscreenRef.current = null;
    // Fin de la fonction de nettoyage.
    };
  // Fin de l'effet ; dépendance : le côté de la boule.
  }, [ballN]);

  // Effet qui dessine l'instrument.
  useEffect(() => {
    // Récupère le canvas affiché.
    const canvas = canvasRef.current;
    // Récupère le canvas hors écran et ses données.
    const offscreen = offscreenRef.current;

    // Si l'un des deux manque, on abandonne.
    if (!canvas || !offscreen) return;

    // Demande le contexte de dessin 2D du canvas affiché.
    const ctx = canvas.getContext("2d");

    // Sans contexte, on abandonne.
    if (!ctx) return;

    // Taille changée seulement : le canvas est redimensionné (changer width ou height réalloue sa mémoire et l'efface ;
    // avant, c'était fait à chaque image de la rotation).
    if (canvas.width !== physicalSize) canvas.width = physicalSize;
    // Même chose pour la hauteur.
    if (canvas.height !== physicalSize) canvas.height = physicalSize;
    // Largeur affichée, en pixels CSS.
    const cssSize = `${safeSize}px`;
    // Écrite seulement si elle change.
    if (canvas.style.width !== cssSize) { canvas.style.width = cssSize; canvas.style.height = cssSize; }

    // Regroupe le cap, le tangage et le roulis.
    const currentAttitude = { h, p, r };

    // Dessine l'instrument (début de l'appel).
    drawInstrument(
      // Le contexte du canvas affiché.
      ctx,
      // Le canvas hors écran.
      offscreen.offCanvas,
      // Son contexte.
      offscreen.octx,
      // Son tableau de pixels.
      offscreen.img,
      // Sa taille.
      offscreen.N,
      // La taille réelle du canvas affiché.
      physicalSize,
      // La densité de pixels.
      dpr,
      // L'attitude.
      currentAttitude,
      // Dernier argument, fixé à 1.
      1
    // Fin de l'appel.
    );

    // Fonction de nettoyage.
    return () => {
      // Efface le canvas (début de l'appel).
      ctx.clearRect(
        // Depuis le bord gauche.
        0,
        // Depuis le bord haut.
        0,
        // Sur toute la largeur.
        canvas.width,
        // Sur toute la hauteur.
        canvas.height
      // Fin de l'appel.
      );
    // Fin de la fonction de nettoyage.
    };
  // Fin de l'effet ; dépendances : le cap, le tangage, le roulis, la taille, la densité et la boule.
  }, [h, p, r, safeSize, physicalSize, dpr, ballN]);

  // Début du rendu.
  return (
    // Conteneur de l'instrument (début de la balise).
    <div
      // Début du style.
      style={{
        // Disposition flexible.
        display: "flex",
        // Contenu centré horizontalement.
        justifyContent: "center",
        // Contenu centré verticalement.
        alignItems: "center",
        // Couleur de fond de la navball.
        background: C.bg,
        // Marge intérieure de 16 px.
        padding: "16px",
        // Toute la largeur.
        width: "100%",
        // La marge est comprise dans la largeur.
        boxSizing: "border-box"
      // Fin du style.
      }}
    // Fin de la balise ouvrante.
    >
      {/* Le canvas (début de la balise). */}
      <canvas
        // Référence pour le dessin.
        ref={canvasRef}
        // Rôle d'image.
        role="img"
        // Nom pour les lecteurs d'écran.
        aria-label="Instrument de navigation Navball"
        // Début du style.
        style={{
          // Affiché en bloc.
          display: "block",
          // Jamais plus large que son conteneur.
          maxWidth: "100%",
          // Hauteur proportionnelle.
          height: "auto"
        // Fin du style.
        }}
      // Fin du canvas.
      />
    {/* Fin du conteneur. */}
    </div>
  // Fin du rendu.
  );
// Fin de Navball.
}
