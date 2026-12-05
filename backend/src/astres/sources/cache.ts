import { mkdir, readFile, writeFile } from 'node:fs/promises';   // fichiers du cache
import { join } from 'node:path';                               // assemblage de chemins

/** Lit un listing gardé sur disque (8.2) ; null s'il n'existe pas encore ou s'il est illisible. */
export async function lireCache<T>(dossier: string, nom: string): Promise<T[] | null> {
  try {                                                           // le fichier peut manquer
    const valeur: unknown = JSON.parse(await readFile(join(dossier, `${nom}.json`), 'utf8')); // contenu gardé
    return Array.isArray(valeur) ? (valeur as T[]) : null;        // un listing est toujours gardé sous forme de liste
  } catch {                                                       // fichier absent ou abîmé
    return null;                                                  // le cache est vide
  }
}

/** Garde un listing sur disque ; une écriture impossible n'arrête pas le serveur. */
export async function ecrireCache(dossier: string, nom: string, valeur: unknown[]): Promise<void> {
  try {                                                           // le disque peut refuser
    await mkdir(dossier, { recursive: true });                    // crée le dossier au premier passage
    await writeFile(join(dossier, `${nom}.json`), JSON.stringify(valeur)); // remplace la version précédente
  } catch {                                                       // disque en lecture seule ou plein
    // le listing reste en mémoire : seul le prochain démarrage s'en passera
  }
}
