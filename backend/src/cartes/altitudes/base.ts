import { Pool } from 'pg';                                                // connexions à PostgreSQL
import { type PlaceDansLaBase, sourcesDAltitudes } from './sources';     // table de chaque astre

/** Tuiles de relief gardées dans BP, la base Render du projet (8.2). */
export interface Base {
  lire(astre: string, z: number, x: number, y: number): Promise<Buffer | null>;   // tuile gardée, ou null
  ecrire(astre: string, z: number, x: number, y: number, png: Buffer): Promise<void>;   // tuile gardée pour les prochaines demandes
  presentes(astre: string, dernier: number): Promise<Set<string>>;     // tuiles déjà gardées jusqu'au niveau donné, sous la forme « z/x/y »
  fermer(): Promise<void>;                                              // connexions fermées
}

/** Tables de l'ancienne version, créées si elles manquent : leurs données restent. */
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS moon_relief_tiles (z SMALLINT NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, png BYTEA NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (z, x, y))',   // la Lune
  'CREATE TABLE IF NOT EXISTS body_relief_tiles (body TEXT NOT NULL, z SMALLINT NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, png BYTEA NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (body, z, x, y))',   // les autres astres
];

/** Condition SQL et paramètres qui désignent les tuiles d'un astre dans sa table, à partir du paramètre $1. */
function cible(place: PlaceDansLaBase): { condition: string; cles: string[] } {
  return place.table === 'moon_relief_tiles' ? { condition: '', cles: [] } : { condition: 'body = $1 AND ', cles: [place.corps] };   // la table commune distingue les astres
}

/** Place d'un astre dans BP. */
function placeDe(astre: string): PlaceDansLaBase {
  const source = sourcesDAltitudes[astre];                              // source de l'astre
  if (!source) throw new Error(`relief : astre inconnu ${astre}`);      // jamais pour une tuile validée
  return source.base;                                                   // sa table
}

/** Une erreur de BP n'arrête rien : la tuile est refaite chez sa source. */
function ignorer(): void {}

/**
 * Ouvre BP à l'adresse donnée par Render (DATABASE_URL) ; null sans adresse : le relief n'est alors gardé qu'en mémoire. Les tables
 * sont créées si elles manquent ; une base injoignable fait seulement échouer les lectures, sans arrêter le serveur.
 */
export function ouvrirBase(adresse: string | null): Base | null {
  if (!adresse) return null;                                            // pas de base
  const pool = new Pool({ connectionString: adresse, max: 2, ssl: adresse.includes('render.com') ? { rejectUnauthorized: false } : undefined });   // deux connexions ; chiffrées depuis l'extérieur de Render
  pool.on('error', ignorer);                                            // connexion perdue au repos : sans message
  const pret = SCHEMA.reduce((suite, ordre) => suite.then(() => pool.query(ordre)).then(() => undefined), Promise.resolve());   // tables créées l'une après l'autre
  pret.catch(ignorer);                                                  // base injoignable : chaque lecture échouera
  return {   // base prête
    async lire(astre, z, x, y) {   // une tuile
      const place = placeDe(astre);                                     // table de l'astre
      const { condition, cles } = cible(place);                         // astre dans la table commune
      const n = cles.length;                                            // numéro du dernier paramètre de l'astre
      await pret;                                                       // tables créées
      const { rows } = await pool.query<{ png: Buffer }>(`SELECT png FROM ${place.table} WHERE ${condition}z = $${n + 1} AND x = $${n + 2} AND y = $${n + 3}`, [...cles, z, x, y]);   // tuile gardée
      return rows[0]?.png ?? null;                                      // ou rien
    },
    async ecrire(astre, z, x, y, png) {   // une tuile gardée
      const place = placeDe(astre);                                     // table de l'astre
      const colonnes = place.table === 'moon_relief_tiles' ? 'z, x, y, png' : 'body, z, x, y, png';   // colonnes remplies
      const valeurs = place.table === 'moon_relief_tiles' ? [z, x, y, png] : [place.corps, z, x, y, png];   // leurs valeurs
      await pret;                                                       // tables créées
      await pool.query(`INSERT INTO ${place.table} (${colonnes}) VALUES (${valeurs.map((_, i) => `$${i + 1}`).join(', ')}) ON CONFLICT DO NOTHING`, valeurs);   // gardée une fois
    },
    async presentes(astre, dernier) {   // tuiles déjà gardées
      const place = placeDe(astre);                                     // table de l'astre
      const { condition, cles } = cible(place);                         // astre dans la table commune
      await pret;                                                       // tables créées
      const { rows } = await pool.query<{ z: number; x: number; y: number }>(`SELECT z, x, y FROM ${place.table} WHERE ${condition}z <= $${cles.length + 1}`, [...cles, dernier]);   // numéros des tuiles
      return new Set(rows.map(({ z, x, y }) => `${z}/${x}/${y}`));      // sous la forme « z/x/y »
    },
    async fermer() {   // arrêt du serveur
      await pool.end().catch(ignorer);                                  // connexions fermées, sans message
    },
  };
}
