/**
 * Adresses du modèle 3D d'un astre irrégulier, dans l'ordre d'essai :
 *  1. le modèle officiel NASA, relayé par le backend (GET /api/v1/tiles/models/<astre>.glb, gardé sur son disque) ;
 *  2. le modèle de secours embarqué dans frontend/public/models/ (maillage approché, site statique sans API).
 */
// Déclare et exporte bodyModelUrls : reçoit la configuration du modèle et la base de l'API (début).
export function bodyModelUrls(cfg, apiBase) {
  // Liste des adresses.
  const urls = [];
  // Modèle officiel relayé par l'API, si l'astre en a un et si une base d'API est connue.
  if (cfg?.modelOfficial && apiBase) urls.push(`${String(apiBase).replace(/\/+$/, '')}${cfg.modelOfficial}`);
  // Modèle de secours embarqué, s'il existe.
  if (cfg?.modelPath) urls.push(cfg.modelPath);
  // Renvoie la liste, sans doublon.
  return [...new Set(urls)];
// Fin de bodyModelUrls.
}

/**
 * Charge le premier modèle disponible : essaie chaque adresse dans l'ordre, passe à la suivante en cas d'échec.
 * load(url) renvoie une promesse ; l'erreur de la dernière adresse est transmise si aucune ne fonctionne.
 */
// Déclare et exporte loadFirstModel, asynchrone : reçoit les adresses et la fonction de chargement (début).
export async function loadFirstModel(urls, load) {
  // Dernière erreur rencontrée.
  let last = new Error('Aucune adresse de modèle');
  // Pour chaque adresse, dans l'ordre (début).
  for (const url of urls) {
    // Essaie
    try {
      // de charger le modèle et le renvoie avec son adresse ;
      return { url, info: await load(url) };
    // échec : on garde l'erreur et on passe à l'adresse suivante.
    } catch (e) { last = e; }
  // Fin de la boucle.
  }
  // Aucune adresse n'a fonctionné : transmet la dernière erreur.
  throw last;
// Fin de loadFirstModel.
}
