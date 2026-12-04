/** Délai accordé à une source pour répondre, en millisecondes. */
const DELAI = 10_000;

/** Télécharge le texte d'une source ; rejette si elle ne répond pas à temps ou répond par une erreur. */
export async function telecharger(adresse: string): Promise<string> {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(DELAI) });  // abandon au bout du délai
  if (!reponse.ok) throw new Error(`${reponse.status} ${adresse}`);              // erreur HTTP : source indisponible
  return reponse.text();                                                          // corps de la réponse
}
