/**
 * Chargeur des tuiles d'altitude du globe CesiumJS : adresse → promesse de { rgba, size }.
 *
 * Le travail (téléchargement, décodage, lecture des pixels) passe par le Worker astre-solide.terrain.worker.js, hors
 * du fil principal. Sans Worker, sans canevas hors écran (anciens navigateurs) ou après une panne du Worker, la
 * lecture se fait comme avant sur le fil principal (mainThreadPixels). Le chargeur compte ses tuiles pour
 * render-quality (stats). Les dépendances sont injectables : testable sans navigateur.
 */

/** Pixels RGBA d'une tuile lus sur le fil principal (ancienne méthode, gardée en secours). */
// Déclare et exporte mainThreadPixels, asynchrone : l'adresse (début).
export async function mainThreadPixels(url) {
  // Téléchargement.
  const res = await fetch(url);
  // Refus : erreur.
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  // Image décodée.
  const bmp = await createImageBitmap(await res.blob());
  // Côté de la tuile, lu avant la libération de l'image.
  const w = bmp.width, h = bmp.height;
  // Toile hors écran si possible, sinon une toile du document.
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  // Contexte 2D fait pour être relu.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  // Image dessinée, puis libérée.
  ctx.drawImage(bmp, 0, 0); bmp.close?.();
  // Pixels et côté.
  return { rgba: ctx.getImageData(0, 0, w, h).data, size: w };
// Fin de mainThreadPixels.
}

/** Le Worker du relief, ou null si le navigateur ne peut pas le faire tourner. */
// defaultMakeWorker : crée le Worker (début).
function defaultMakeWorker() {
  // Sans Worker, sans canevas hors écran ou sans décodage d'image : pas de Worker.
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  // Worker module, regroupé par Vite.
  return new Worker(new URL('./astre-solide.terrain.worker.js', import.meta.url), { type: 'module' });
// Fin de defaultMakeWorker.
}

/**
 * Crée un chargeur de tuiles d'altitude.
 * @param {{ makeWorker?: () => (Worker|null), fallback?: (url: string) => Promise<{ rgba, size }> }} [deps]
 * @returns {{ load: (url: string) => Promise<{ rgba, size }>, stats: () => object, dispose: () => void }}
 */
// Déclare et exporte createTerrainLoader (début).
export function createTerrainLoader({ makeWorker = defaultMakeWorker, fallback = mainThreadPixels } = {}) {
  // Worker : pas encore créé (undefined), indisponible (null), ou l'objet Worker.
  let worker;
  // Demandes en attente, par numéro : { resolve, reject }.
  const pending = new Map();
  // Numéro de la prochaine demande.
  let seq = 0;
  // Compteurs depuis la création : tuiles lues dans le Worker, sur le fil principal, en échec.
  const counts = { offThread: 0, mainThread: 0, failed: 0 };

  // workerOf : le Worker, créé au premier besoin (début).
  const workerOf = () => {
    // Déjà décidé : le renvoie.
    if (worker !== undefined) return worker;
    // Essai de création (début).
    try {
      // Création (null si le navigateur ne peut pas).
      worker = makeWorker();
      // Worker créé : écoute ses réponses et ses pannes (début).
      if (worker) {
        // Réponse : résout ou rejette la demande correspondante.
        worker.onmessage = (e) => {
          // La demande.
          const p = pending.get(e.data.id);
          // Inconnue (déjà réglée) : rien.
          if (!p) return;
          // Oubliée.
          pending.delete(e.data.id);
          // Erreur (réseau, serveur, image illisible) : rejet, comptée en échec.
          if (e.data.error) { counts.failed += 1; p.reject(new Error(e.data.error)); return; }
          // Pixels reçus : comptés dans le Worker.
          counts.offThread += 1;
          // Résolue avec les pixels et le côté.
          p.resolve({ rgba: e.data.rgba, size: e.data.size });
        // Fin de la réponse.
        };
        // Panne du Worker : chaque demande en attente repasse par le fil principal, et le Worker n'est plus utilisé.
        worker.onerror = () => {
          // Worker abandonné.
          worker = null;
          // Demandes en attente relancées sur le fil principal.
          for (const p of pending.values()) p.retry();
          // Plus rien en attente.
          pending.clear();
        // Fin de la panne.
        };
      // Fin du cas « Worker créé ».
      }
    // Création impossible : pas de Worker.
    } catch { worker = null; }
    // Le Worker (ou null).
    return worker;
  // Fin de workerOf.
  };

  // onMain : lecture sur le fil principal, comptée (début).
  const onMain = (url) => fallback(url).then(
    // Réussie : comptée sur le fil principal.
    (px) => { counts.mainThread += 1; return px; },
    // En échec : comptée, puis l'erreur continue.
    (err) => { counts.failed += 1; throw err; },
  // Fin de onMain.
  );

  // Le chargeur (début).
  return {
    /** Pixels d'une tuile : par le Worker s'il existe, sinon sur le fil principal. */
    load(url) {
      // Le Worker.
      const w = workerOf();
      // Sans Worker : fil principal.
      if (!w) return onMain(url);
      // Numéro de la demande.
      const id = ++seq;
      // Promesse de la réponse (début).
      return new Promise((resolve, reject) => {
        // En attente : réponse du Worker, ou relance sur le fil principal en cas de panne.
        pending.set(id, { resolve, reject, retry: () => onMain(url).then(resolve, reject) });
        // Demande envoyée au Worker.
        w.postMessage({ id, url });
      // Fin de la promesse.
      });
    // Fin de load.
    },
    /** Compteurs figés : tuiles lues dans le Worker, sur le fil principal, en échec, et en attente. */
    stats() {
      // Copie des compteurs, avec le nombre de demandes en attente.
      return Object.freeze({ ...counts, pending: pending.size });
    // Fin de stats.
    },
    /** Arrête le Worker (les demandes en attente sont rejetées). */
    dispose() {
      // Worker arrêté s'il existe.
      if (worker) worker.terminate?.();
      // Plus de Worker.
      worker = null;
      // Demandes en attente rejetées.
      for (const p of pending.values()) p.reject(new Error('relief : chargeur arrêté'));
      // Plus rien en attente.
      pending.clear();
    // Fin de dispose.
    },
  // Fin du chargeur.
  };
// Fin de createTerrainLoader.
}

/** Chargeur partagé de l'application (un seul Worker pour tous les globes). */
// Déclare et exporte le chargeur partagé.
export const terrainLoader = createTerrainLoader();
