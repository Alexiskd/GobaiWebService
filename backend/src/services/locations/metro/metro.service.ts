/**
 * Service du métro : réseau lu dans OpenStreetMap (Overpass, sans clé), gardé 24 heures en mémoire et sur le disque ;
 * prochains passages en temps réel : API PRIM d'Île-de-France Mobilités si la clé PRIM_API_KEY est réglée, sinon (ou
 * si PRIM ne répond pas) l'API RATP communautaire, sans clé.
 */
import { Injectable } from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MetroNetwork, OVERPASS_QUERY, matchRatpStation, parseOverpass, parsePassages, parseRatpSchedules, ratpLineCode } from './metro';

export type Passage = { line: string; destination: string; at: string };

/** Serveurs Overpass, essayés dans l'ordre. */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
/** Garde du réseau : 24 heures. */
const TTL_MS = 24 * 3600 * 1000;
/** Fichier de garde sur le disque (survit aux redémarrages de l'instance tant que le disque reste). */
const CACHE_FILE = join(tmpdir(), 'gobai-metro', 'reseau.json');
/** API PRIM : prochains passages (SIRI Lite). */
const PRIM = 'https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring';
/** API RATP communautaire (sans clé). */
const RATP = 'https://api-ratp.pierre-grimaud.fr/v4';
/** Garde des passages d'une station : 30 s (ménage l'API bénévole). */
const PASSAGES_TTL_MS = 30_000;

@Injectable()
export class MetroService {
  private cache: { at: number; data: MetroNetwork } | null = null;
  private loading: Promise<MetroNetwork> | null = null;
  /** Stations RATP de chaque ligne ([{ name, slug }]), gardées 24 h. */
  private ratpStations = new Map<string, { at: number; list: { name?: string; slug?: string }[] }>();
  /** Passages récents par station. */
  private passagesCache = new Map<string, { at: number; data: { source: string; items: Passage[] } | null }>();

  /** Réseau du métro : en mémoire, sinon sur le disque, sinon lu dans Overpass. */
  async network(): Promise<MetroNetwork> {
    if (this.cache && Date.now() - this.cache.at < TTL_MS) return this.cache.data;
    this.loading ??= this.load().finally(() => { this.loading = null; });
    return this.loading;
  }

  private async load(): Promise<MetroNetwork> {
    // Disque d'abord (si récent).
    try {
      const saved = JSON.parse(await readFile(CACHE_FILE, 'utf8')) as MetroNetwork;
      const age = Date.now() - Date.parse(saved.updatedAt);
      if (saved.lines?.length && age < TTL_MS) { this.cache = { at: Date.now() - age, data: saved }; return saved; }
    } catch { /* pas encore de garde */ }
    let lastError: unknown = null;
    for (const url of OVERPASS) {
      try {
        const res = await fetch(url, {
          method: 'POST', body: new URLSearchParams({ data: OVERPASS_QUERY }),
          headers: { 'User-Agent': 'GobaiSpace/1.0 (+https://www.gobaispace.com)' }, signal: AbortSignal.timeout(150_000),
        });
        if (!res.ok) { lastError = new Error(`Overpass ${res.status}`); continue; }
        const data = parseOverpass(await res.json());
        if (!data.lines.length) { lastError = new Error('Réseau vide'); continue; }
        this.cache = { at: Date.now(), data };
        await mkdir(join(tmpdir(), 'gobai-metro'), { recursive: true }).catch(() => {});
        await writeFile(CACHE_FILE, JSON.stringify(data)).catch(() => {});
        return data;
      } catch (e) { lastError = e; }
    }
    // Ancienne version en mémoire plutôt que rien.
    if (this.cache) return this.cache.data;
    throw lastError instanceof Error ? lastError : new Error('Réseau du métro indisponible');
  }

  /** Temps réel avec la clé PRIM (sinon : API RATP sans clé, au mieux). */
  get realtime(): boolean {
    return Boolean(process.env.PRIM_API_KEY);
  }

  /**
   * Prochains passages d'une station : `key` = identifiant de station du réseau (« chatelet ») ou identifiant IDFM.
   * PRIM d'abord si la clé est réglée, sinon l'API RATP sans clé, ligne par ligne. Null si rien n'a répondu.
   */
  async passages(key: string): Promise<{ source: string; items: Passage[] } | null> {
    if (!/^[a-z0-9-]{1,80}$/.test(key)) return null;
    const hit = this.passagesCache.get(key);
    if (hit && Date.now() - hit.at < PASSAGES_TTL_MS) return hit.data;
    const net = await this.network().catch(() => null);
    const st = net?.stations.find((s) => s.id === key || s.ref === key) ?? null;
    let data: { source: string; items: Passage[] } | null = null;
    const ref = st?.ref ?? (/^\d{1,8}$/.test(key) ? key : null);
    if (process.env.PRIM_API_KEY && ref) {
      const items = await this.prim(ref).catch(() => null);
      if (items?.length) data = { source: 'prim', items };
    }
    if (!data && st) {
      const lists = await Promise.all(st.lines.map((l) => this.ratp(l, st.name).catch(() => [] as Passage[])));
      const items = lists.flat().sort((a, b) => a.at.localeCompare(b.at)).slice(0, 16);
      if (items.length) data = { source: 'ratp', items };
    }
    this.passagesCache.set(key, { at: Date.now(), data });
    if (this.passagesCache.size > 500) this.passagesCache.delete(this.passagesCache.keys().next().value!);
    return data;
  }

  private async prim(ref: string): Promise<Passage[] | null> {
    const url = `${PRIM}?MonitoringRef=${encodeURIComponent(`STIF:StopArea:SP:${ref}:`)}`;
    const res = await fetch(url, { headers: { apikey: process.env.PRIM_API_KEY!, Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    return parsePassages(await res.json());
  }

  /** Passages d'une ligne à une station par l'API RATP (les deux sens). */
  private async ratp(line: string, name: string): Promise<Passage[]> {
    const code = ratpLineCode(line);
    if (!/^[0-9]{1,2}b?$/.test(code)) return [];
    let entry = this.ratpStations.get(code);
    if (!entry || Date.now() - entry.at > TTL_MS) {
      const res = await fetch(`${RATP}/stations/metros/${code}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8_000) });
      if (!res.ok) return [];
      entry = { at: Date.now(), list: (await res.json())?.result?.stations ?? [] };
      this.ratpStations.set(code, entry);
    }
    const slug = matchRatpStation(name, entry.list);
    if (!slug || !/^[a-z0-9+'-]{1,80}$/i.test(slug)) return [];
    const res = await fetch(`${RATP}/schedules/metros/${code}/${slug}/A+R`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return [];
    return parseRatpSchedules(await res.json(), line, Date.now());
  }
}
