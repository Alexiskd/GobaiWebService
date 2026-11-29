/**
 * Recherche d'adresses : rues, avenues, grands axes, numéros, lieux-dits, en plus des villes de l'index interne.
 *
 *  - France : géocodeur de la Géoplateforme IGN (Base Adresse Nationale, ex-api-adresse.data.gouv.fr), chaque
 *    numéro de chaque rue de France, sans clé.
 *  - Reste du monde : Photon (komoot, données OpenStreetMap), rues et numéros du monde entier, sans clé.
 *
 * Les deux sont interrogés en parallèle avec un délai court ; une panne ou un délai dépassé ne bloque jamais la
 * recherche : il reste les villes de l'index interne. Les réponses sont gardées en mémoire (mêmes saisies
 * fréquentes, quota des services respecté).
 */
import { Injectable, Logger } from '@nestjs/common';
import type { PlaceDto } from '../../../dto/places.dto';

/** Délai maximal d'un service (ms) : au-delà, la recherche répond sans lui. */
export const ADDRESS_TIMEOUT_MS = 1500;
/** Réponses gardées en mémoire. */
const CACHE_MAX = 500;
/** Géocodeur de la Géoplateforme (France). */
export const GEOPF_URL = 'https://data.geopf.fr/geocodage/search';
/** Photon (monde, OpenStreetMap). */
export const PHOTON_URL = 'https://photon.komoot.io/api/';
/** Mention des sources d'adresses. */
export const ADDRESS_ATTRIBUTION = 'Adresses : BAN / IGN Géoplateforme · Photon © OpenStreetMap';

/** Une saisie qui ressemble à une adresse (numéro, ou mot de voie) : les adresses passent avant les villes. */
export function looksLikeAddress(q: string): boolean {
  return /\d/.test(q) || /\b(rue|avenue|av|bd|boulevard|chemin|allée|allee|impasse|place|quai|route|cours|street|st|road|rd|avenue|ave|strasse|straße|via|calle)\b/i.test(q);
}

/** Réponse de la Géoplateforme (GeoJSON BAN) → adresses. */
export function fromGeopf(body: any): PlaceDto[] {
  const out: PlaceDto[] = [];
  for (const f of body?.features ?? []) {
    const p = f?.properties ?? {}, c = f?.geometry?.coordinates;
    if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || !p.label) continue;
    // Ville ou commune : contexte du département ; rue ou numéro : la ville et le département.
    const isTown = p.type === 'municipality';
    out.push({
      name: isTown ? p.city || p.label : p.name || p.label,
      context: [isTown ? null : p.city, p.context].filter(Boolean).join(', ') + ', France',
      lon: c[0], lat: c[1],
      ...(isTown ? {} : { kind: 'address' as const }),
    });
  }
  return out;
}

/** Réponse de Photon (GeoJSON OpenStreetMap) → adresses. */
export function fromPhoton(body: any): PlaceDto[] {
  const out: PlaceDto[] = [];
  for (const f of body?.features ?? []) {
    const p = f?.properties ?? {}, c = f?.geometry?.coordinates;
    if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    // Nom : « numéro rue » pour une adresse, sinon le nom du lieu.
    const street = p.street && p.housenumber ? `${p.housenumber} ${p.street}` : null;
    const name = p.type === 'house' || (!p.name && street) ? street || p.name : p.name || street;
    if (!name) continue;
    // Ville, pays : villes et régions, ou rues et numéros.
    const isTown = p.osm_key === 'place' && ['city', 'town', 'village', 'hamlet', 'suburb'].includes(p.osm_value);
    const context = [isTown ? null : p.city || p.district, p.state, p.country].filter(Boolean).join(', ');
    out.push({ name, context, lon: c[0], lat: c[1], ...(isTown ? {} : { kind: 'address' as const }) });
  }
  return out;
}

/** Clé d'un résultat : nom sans accents et position arrondie (~100 m). */
const keyOf = (p: PlaceDto) => `${p.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()}|${p.lon.toFixed(3)}|${p.lat.toFixed(3)}`;

/**
 * Fusion des résultats : villes de l'index interne et adresses, sans doublon. Saisie d'adresse : adresses d'abord ;
 * sinon villes d'abord. Dans les adresses, la France (BAN, plus précise) passe avant Photon.
 */
export function mergeResults(q: string, towns: PlaceDto[], ban: PlaceDto[], photon: PlaceDto[], limit: number): PlaceDto[] {
  const addresses = [...ban, ...photon];
  const ordered = looksLikeAddress(q) ? [...addresses, ...towns] : [...towns, ...addresses];
  const seen = new Set<string>(), out: PlaceDto[] = [];
  for (const p of ordered) {
    const k = keyOf(p);
    if (seen.has(k)) continue;
    seen.add(k); out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

@Injectable()
export class AddressSearchService {
  private readonly logger = new Logger(AddressSearchService.name);
  private readonly cache = new Map<string, Promise<{ ban: PlaceDto[]; photon: PlaceDto[] }>>();

  constructor(private readonly fetchFn: typeof fetch = (...args) => fetch(...args)) {}

  /** Adresses de la France (BAN) et du monde (Photon) pour une saisie ; jamais d'erreur (listes vides en cas d'échec). */
  find(q: string, limit = 8): Promise<{ ban: PlaceDto[]; photon: PlaceDto[] }> {
    const key = `${q.trim().toLowerCase()}|${limit}`;
    let p = this.cache.get(key);
    if (p) { this.cache.delete(key); this.cache.set(key, p); return p; }
    p = Promise.all([
      this.get(`${GEOPF_URL}?${new URLSearchParams({ q, limit: String(limit), autocomplete: '1' })}`).then(fromGeopf),
      this.get(`${PHOTON_URL}?${new URLSearchParams({ q, limit: String(limit), lang: 'fr' })}`).then(fromPhoton),
    ]).then(([ban, photon]) => ({ ban, photon }));
    this.cache.set(key, p);
    while (this.cache.size > CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string);
    return p;
  }

  /** JSON d'un service, ou null (panne, délai, réponse illisible). */
  private async get(url: string): Promise<any> {
    try {
      const res = await this.fetchFn(url, { signal: AbortSignal.timeout(ADDRESS_TIMEOUT_MS), headers: { 'User-Agent': 'Gobai (www.gobaispace.com)' } });
      return res.ok ? await res.json() : null;
    } catch (e) {
      this.logger.debug?.(`Adresses indisponibles (${new URL(url).host}) : ${(e as Error).message}`);
      return null;
    }
  }
}
