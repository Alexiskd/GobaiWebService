import type { EvenementDirect } from '@contrat/socle';   // noms des évènements, définis côté serveur

/** Nom de l'évènement qui annonce la version en ligne. */
const VERSION: EvenementDirect = 'version';

/** Clé de session : la dernière version pour laquelle cet onglet s'est déjà rechargé. */
const CLE_RECHARGE = 'gobai-version-rechargee';

/** Recharge la page une seule fois par version annoncée : jamais de rechargement en boucle. */
function rechargerUneFois(version: string): void {
  try {   // le stockage de session peut être refusé
    if (sessionStorage.getItem(CLE_RECHARGE) === version) return;   // déjà tenté pour cette version : on s'arrête là
    sessionStorage.setItem(CLE_RECHARGE, version);                  // note la tentative avant de recharger
  } catch {   // stockage indisponible
    return;                                                         // stockage refusé par le navigateur : mieux vaut ne pas recharger que recharger sans fin
  }
  location.reload();                                                // la page repart avec la version en ligne
}

/**
 * Ouvre le flux « direct » du serveur : une seule connexion, gardée ouverte.
 * Elle compte ce visiteur, et recharge la page quand le site a été redéployé (ENF-23).
 */
export function suivreLeDirect(): void {
  const balise = document.querySelector<HTMLMetaElement>('meta[name="gobai-version"]');   // version inscrite par le serveur
  const versionPage = balise?.content ?? '';                                              // vide quand Vite sert la page en développement
  if (!versionPage) return;                                                               // sans version, pas de suivi
  const flux = new EventSource('/api/v1/direct');                                         // le navigateur rétablit seul la connexion coupée
  flux.addEventListener(VERSION, (evenement) => {   // à chaque annonce de version
    const versionServeur = (evenement as MessageEvent<string>).data;                      // version annoncée par le serveur
    if (versionServeur !== versionPage) rechargerUneFois(versionServeur);                 // le site a changé : la page se recharge d'elle-même
  });
}
