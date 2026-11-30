// Worker du relief du globe CesiumJS : télécharge, décode et lit les pixels d'une tuile d'altitude Terrarium hors du
// fil principal.
//
// Avant : chaque tuile de relief était décodée puis lue (getImageData) sur le fil principal, pendant le zoom, ce qui
// faisait sauter des images. Ici, tout le travail se fait dans ce Worker ; le fil principal ne reçoit que les pixels,
// transférés sans copie.

// Contextes de dessin hors écran, par côté de tuile (256 px en pratique), réutilisés d'une tuile à l'autre.
const contexts = new Map();

/** Contexte hors écran d'un côté donné, créé au premier besoin et gardé. */
// contextOf : le contexte d'un côté (début).
function contextOf(size) {
  // Pas encore créé (début).
  if (!contexts.has(size)) {
    // Canevas hors écran carré, contexte 2D fait pour être relu souvent.
    const ctx = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true });
    // Aucun lissage : chaque pixel porte une altitude codée, il ne doit pas être mélangé à ses voisins.
    ctx.imageSmoothingEnabled = false;
    // Gardé pour les tuiles suivantes.
    contexts.set(size, ctx);
  // Fin du cas « pas encore créé ».
  }
  // Le contexte.
  return contexts.get(size);
// Fin de contextOf.
}

// À chaque demande : { id, url } (début).
self.onmessage = async (e) => {
  // Numéro de la demande et adresse de la tuile.
  const { id, url } = e.data;
  // Essai (début).
  try {
    // Téléchargement de la tuile.
    const res = await fetch(url);
    // Refus du serveur : erreur renvoyée au fil principal.
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // Décodage de l'image PNG.
    const bmp = await createImageBitmap(await res.blob());
    // Côté de la tuile (carrée).
    const size = bmp.width;
    // Contexte de ce côté.
    const ctx = contextOf(size);
    // Image dessinée telle quelle (le canevas a exactement sa taille, rien à effacer).
    ctx.drawImage(bmp, 0, 0);
    // Image décodée libérée tout de suite.
    bmp.close();
    // Pixels RGBA de la tuile.
    const rgba = ctx.getImageData(0, 0, size, size).data;
    // Renvoyés sans copie (le tampon change de propriétaire).
    self.postMessage({ id, rgba, size }, [rgba.buffer]);
  // Échec : message d'erreur renvoyé (le fil principal rejette la promesse, CesiumJS reprend la tuile parente).
  } catch (err) { self.postMessage({ id, error: String(err?.message || err) }); }
// Fin de l'écoute.
};
