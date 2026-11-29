/**
 * Certificat d'authenticité de l'application (Data Matrix anti-contrefaçon de la fenêtre Node).
 *
 * Même principe que le marquage des produits (GS1, « Chestny Znak ») : le code porte les informations pratiques de
 * l'app en clair (version, build, date) suivies d'un code de vérification que seul ce serveur sait calculer.
 * Ce code est un HMAC-SHA256 tronqué, signé avec une clé dérivée (HKDF) de SESSION_SECRET : un faux site peut
 * recopier l'image, mais pas fabriquer une signature valide pour d'autres informations.
 *
 * Le contenu du Data Matrix est une adresse : la scanner ouvre la page de vérification de ce serveur, qui répond
 * « authentique » ou « non reconnu ».
 */
// HMAC, dérivation de clé et comparaison en temps constant de Node.
import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

/** Nom de l'app, jamais traduit. */
export const APP_NAME = 'Go白ناन्टех';
/** Adresse officielle du site : le Data Matrix pointe toujours vers elle, quel que soit l'hôte qui a servi la page. */
export const SITE_URL = 'https://www.gobaispace.com';
/** Chemin public de la page de vérification. */
export const VERIFY_PATH = '/api/v1/authenticite/verifier';
/** Longueur de la signature en caractères base64url (16 caractères = 96 bits). */
export const SIGNATURE_LENGTH = 16;

/** Sel et contexte HKDF propres à ce certificat : la clé ne sert à rien d'autre (sessions, moteur…). */
const KDF_SALT = Buffer.from('gobai-authenticite-v1', 'utf8');
const KDF_INFO = Buffer.from('data-matrix', 'utf8');

/** Informations pratiques signées. */
export interface CertificatFields {
  /** Version de l'app (package.json). */
  version: string;
  /** Commit déployé, 7 caractères (vide hors Render : « local »). */
  build: string;
  /** Date de mise en service du build, AAAAMMJJ. */
  date: string;
}

/** Le certificat complet, tel que servi au frontend. */
export interface Certificat extends CertificatFields {
  app: string;
  site: string;
  signature: string;
  /** Texte encodé dans le Data Matrix : l'adresse de vérification. */
  contenu: string;
}

/** Valeurs acceptées pour chaque champ : courtes et sans caractères qui casseraient l'adresse. */
const FIELD_PATTERN: Record<keyof CertificatFields, RegExp> = {
  version: /^[0-9A-Za-z.\-]{1,20}$/,
  build: /^[0-9a-z]{1,12}$/,
  date: /^\d{8}$/,
};

/** Clé de signature dérivée du secret du serveur. */
const keyOf = (secret: string): Buffer => Buffer.from(hkdfSync('sha256', Buffer.from(secret, 'utf8'), KDF_SALT, KDF_INFO, 32));

/** Texte signé : l'ordre et le séparateur sont fixes, pour qu'aucune combinaison de champs n'en imite une autre. */
const message = (f: CertificatFields): string => ['GOBAI', f.version, f.build, f.date].join('|');

/** Les champs sont-ils bien formés ? */
export function fieldsValid(f: Partial<CertificatFields>): f is CertificatFields {
  return (Object.keys(FIELD_PATTERN) as (keyof CertificatFields)[]).every((k) => typeof f[k] === 'string' && FIELD_PATTERN[k].test(f[k] as string));
}

/** Signature des champs avec le secret donné. */
export function signer(secret: string, f: CertificatFields): string {
  return createHmac('sha256', keyOf(secret)).update(message(f)).digest('base64url').slice(0, SIGNATURE_LENGTH);
}

/** Vrai si la signature correspond aux champs (comparaison en temps constant). */
export function verifier(secret: string, f: Partial<CertificatFields>, signature: unknown): boolean {
  if (!fieldsValid(f) || typeof signature !== 'string' || signature.length !== SIGNATURE_LENGTH) return false;
  const attendue = Buffer.from(signer(secret, f), 'utf8');
  const recue = Buffer.from(signature, 'utf8');
  return attendue.length === recue.length && timingSafeEqual(attendue, recue);
}

/** Adresse de vérification encodée dans le Data Matrix. */
export function contenuDe(f: CertificatFields, signature: string): string {
  const q = new URLSearchParams({ v: f.version, b: f.build, d: f.date, s: signature });
  return `${SITE_URL}${VERIFY_PATH}?${q.toString()}`;
}

/** Date AAAAMMJJ (UTC) d'un instant. */
export const dateCompacte = (d: Date): string => d.toISOString().slice(0, 10).replace(/-/g, '');

/** Certificat complet pour les champs donnés. */
export function certificat(secret: string, f: CertificatFields): Certificat {
  const signature = signer(secret, f);
  return { app: APP_NAME, site: SITE_URL, ...f, signature, contenu: contenuDe(f, signature) };
}

/** Protège un texte pour l'insérer dans du HTML. */
const html = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Page HTML de vérification, affichée quand on scanne le Data Matrix. */
export function pageVerification(ok: boolean, f: Partial<CertificatFields>): string {
  const titre = ok ? 'Authentique' : 'Non reconnu';
  const couleur = ok ? '#1f9d55' : '#d64545';
  const texte = ok
    ? 'Ce code a bien été émis par le serveur officiel de l’application.'
    : 'Ce code n’a pas été émis par le serveur officiel, ou il a été modifié. Ne vous fiez pas à la page qui l’affiche.';
  const lignes = ok
    ? [['Application', APP_NAME], ['Site officiel', SITE_URL], ['Version', f.version], ['Build', f.build], ['Mise en service', `${f.date!.slice(6, 8)}/${f.date!.slice(4, 6)}/${f.date!.slice(0, 4)}`]]
    : [['Site officiel', SITE_URL]];
  const table = lignes.map(([k, v]) => `<tr><th>${html(String(k))}</th><td>${html(String(v))}</td></tr>`).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titre} · ${html(APP_NAME)}</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0b1220;color:#e8eefc;display:grid;place-items:center;min-height:100vh}main{max-width:420px;padding:28px}h1{margin:0 0 8px;color:${couleur};font-size:28px}p{color:#aab6d3;line-height:1.5}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{text-align:left;padding:8px 0;border-bottom:1px solid #22304d;font-size:14px}th{color:#8494b8;font-weight:500;width:45%}a{color:#6fa8ff}</style></head>
<body><main><h1>${ok ? '✓' : '✗'} ${titre}</h1><p>${texte}</p><table>${table}</table><p><a href="${SITE_URL}/">Ouvrir ${html(APP_NAME)}</a></p></main></body></html>`;
}
