/**
 * Service du métro, du RER et du Transilien : réseau lu dans OpenStreetMap (Overpass, sans clé), gardé 24 heures en mémoire et sur le disque ;
 * prochains passages en direct par l'API RATP communautaire, sans clé (métro et RER). Aucune clé d'API nulle part : sans
 * réponse en direct, l'app calcule elle-même les horaires de passage (metro.live.js).
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROAD_MAX_KM, RoadProfile, osrmUrl, parseOsrm } from './road';
import { MetroNetwork, OVERPASS_QUERY, OVERPASS_TRAIN_QUERY, matchRatpStation, parseOverpass, parseRatpSchedules, ratpLineCode, ratpLineType } from './metro';

export type Passage = { line: string; destination: string; at: string };

/** Serveurs Overpass, essayés dans l'ordre. */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
/** Garde du réseau : 24 heures. */
const TTL_MS = 24 * 3600 * 1000;
/** Fichier de garde sur le disque (survit aux redémarrages de l'instance tant que le disque reste). */
const CACHE_FILE = join(tmpdir(), 'gobai-metro', 'reseau-v2.json');
/** API RATP communautaire (sans clé). */
const RATP = 'https://api-ratp.pierre-grimaud.fr/v4';
/** Garde des passages d'une station : 30 s (ménage l'API bénévole). */
const PASSAGES_TTL_MS = 30_000;

@Injectable()
export class MetroService implements OnModuleInit {
  private cache: { at: number; data: MetroNetwork } | null = null;
  /** Réseau prêt à envoyer : JSON allégé, compressé une fois (gzip et Brotli), avec son empreinte (ETag). */
  private payloadCache: { data: MetroNetwork; etag: string; raw: Buffer; gzip: Buffer; br: Buffer } | null = null;
  private loading: Promise<MetroNetwork> | null = null;
  /** Trajets par la route récents (10 minutes), par profil et points arrondis. */
  private roadCache = new Map<string, { at: number; data: { km: number; minutes: number; path: [number, number][] } | null }>();
  /** Stations RATP de chaque ligne ([{ name, slug }]), gardées 24 h. */
  private ratpStations = new Map<string, { at: number; list: { name?: string; slug?: string }[] }>();
  /** Passages récents par station. */
  private passagesCache = new Map<string, { at: number; data: { source: string; items: Passage[] } | null }>();

  /**
   * Préchargement au démarrage du serveur (quelques secondes après) : le premier visiteur n'attend pas Overpass
   * (jusqu'à une ou deux minutes pour le métro, le RER et le Transilien). Pas pendant les tests.
   */
  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) return;
    const timer = setTimeout(() => { this.payload().catch(() => {}); }, 5_000);
    timer.unref?.();
  }

  /**
   * Réseau du métro, du RER et du Transilien : en mémoire, sinon sur le disque, sinon lu dans Overpass. Périmé
   * (plus de 24 h) : l'ancien est rendu tout de suite et le nouveau est lu en arrière-plan.
   */
  async network(): Promise<MetroNetwork> {
    if (this.cache && Date.now() - this.cache.at < TTL_MS) return this.cache.data;
    this.loading ??= this.load().finally(() => { this.loading = null; });
    if (this.cache) { this.loading.catch(() => {}); return this.cache.data; }
    return this.loading;
  }

  /**
   * Réseau prêt à envoyer : sans les kilomètres des tracés (recalculés par l'app), coordonnées arrondies au mètre,
   * compressé une fois en gzip et en Brotli. Recalculé seulement quand le réseau change.
   */
  async payload(): Promise<{ etag: string; raw: Buffer; gzip: Buffer; br: Buffer }> {
    const data = await this.network();
    if (this.payloadCache?.data === data) return this.payloadCache;
    const r5 = (x: number) => Math.round(x * 1e5) / 1e5;
    const json = JSON.stringify(data, (key, value) => {
      if (key === 'pathKm') return undefined;
      if (key === 'path' && Array.isArray(value)) return value.map((p: number[]) => [r5(p[0]), r5(p[1]), p[2]]);
      return value;
    });
    const raw = Buffer.from(json);
    const gzip = gzipSync(raw, { level: 7 });
    const br = brotliCompressSync(raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 8, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
    const etag = `"m-${createHash('sha1').update(raw).digest('base64url').slice(0, 20)}"`;
    this.payloadCache = { data, etag, raw, gzip, br };
    return this.payloadCache;
  }

  private async load(): Promise<MetroNetwork> {
    // Disque d'abord (si récent).
    try {
      const saved = JSON.parse(await readFile(CACHE_FILE, 'utf8')) as MetroNetwork;
      const age = Date.now() - Date.parse(saved.updatedAt);
      if (saved.lines?.length && age < TTL_MS) { this.cache = { at: Date.now() - age, data: saved }; return saved; }
    } catch { /* pas encore de garde */ }
    // Métro d'abord (indispensable), puis RER et Transilien (facultatifs : sans eux, le métro reste affiché).
    let lastError: unknown = null;
    const metro = await this.overpass(OVERPASS_QUERY).catch((e) => { lastError = e; return null; });
    if (metro) {
      const trains = await this.overpass(OVERPASS_TRAIN_QUERY).catch(() => null);
      const data = parseOverpass({ elements: [...metro, ...(trains ?? [])] });
      if (data.lines.length) {
        // Sans RER ni Transilien (Overpass occupé) : nouvel essai dans une heure plutôt que dans 24 heures.
        this.cache = { at: trains ? Date.now() : Date.now() - TTL_MS + 3600_000, data };
        if (!trains) return data;
        await mkdir(join(tmpdir(), 'gobai-metro'), { recursive: true }).catch(() => {});
        await writeFile(CACHE_FILE, JSON.stringify(data)).catch(() => {});
        return data;
      }
      lastError = new Error('Réseau vide');
    }
    // Ancienne version en mémoire plutôt que rien.
    if (this.cache) return this.cache.data;
    throw lastError instanceof Error ? lastError : new Error('Réseau du métro indisponible');
  }

  /**
   * Trajet par la route (OSRM de FOSSGIS, sans clé) : le plus rapide par les rues pour le profil donné, ou null si
   * aucun trajet (trop loin, mer…) ou si le serveur ne répond pas.
   */
  async road(profile: RoadProfile, a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
    const R = 6371, rad = Math.PI / 180;
    const crow = 2 * R * Math.asin(Math.sqrt(Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2));
    if (crow > ROAD_MAX_KM[profile]) return null;
    const key = `${profile}|${a.lat.toFixed(4)},${a.lon.toFixed(4)}|${b.lat.toFixed(4)},${b.lon.toFixed(4)}`;
    const hit = this.roadCache.get(key);
    if (hit && Date.now() - hit.at < 600_000) return hit.data;
    const res = await fetch(osrmUrl(profile, a, b), { headers: { 'User-Agent': 'GobaiSpace/1.0 (+https://www.gobaispace.com)', Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const data = parseOsrm(await res.json());
    this.roadCache.set(key, { at: Date.now(), data });
    if (this.roadCache.size > 500) this.roadCache.delete(this.roadCache.keys().next().value!);
    return data;
  }

  /** Éléments OSM d'une requête Overpass, en essayant les serveurs dans l'ordre. */
  private async overpass(query: string): Promise<any[]> {
    let lastError: unknown = null;
    for (const url of OVERPASS) {
      try {
        const res = await fetch(url, {
          method: 'POST', body: new URLSearchParams({ data: query }),
          headers: { 'User-Agent': 'GobaiSpace/1.0 (+https://www.gobaispace.com)' }, signal: AbortSignal.timeout(200_000),
        });
        if (!res.ok) { lastError = new Error(`Overpass ${res.status}`); continue; }
        const json = await res.json();
        if (Array.isArray(json?.elements) && json.elements.length) return json.elements;
        lastError = new Error('Réponse Overpass vide');
      } catch (e) { lastError = e; }
    }
    throw lastError instanceof Error ? lastError : new Error('Overpass injoignable');
  }

  /**
   * Prochains passages en direct d'une station (`key` = identifiant de station du réseau, « chatelet ») par l'API RATP
   * sans clé, ligne par ligne (métro et RER). Null si rien n'a répondu.
   */
  async passages(key: string): Promise<{ source: string; items: Passage[] } | null> {
    if (!/^[a-z0-9-]{1,80}$/.test(key)) return null;
    const hit = this.passagesCache.get(key);
    if (hit && Date.now() - hit.at < PASSAGES_TTL_MS) return hit.data;
    const net = await this.network().catch(() => null);
    const st = net?.stations.find((s) => s.id === key) ?? null;
    let data: { source: string; items: Passage[] } | null = null;
    if (st) {
      const lists = await Promise.all(st.lines.map((l) => this.ratp(l, st.name).catch(() => [] as Passage[])));
      const items = lists.flat().sort((a, b) => a.at.localeCompare(b.at)).slice(0, 16);
      if (items.length) data = { source: 'ratp', items };
    }
    this.passagesCache.set(key, { at: Date.now(), data });
    if (this.passagesCache.size > 500) this.passagesCache.delete(this.passagesCache.keys().next().value!);
    return data;
  }

  /** Passages d'une ligne (métro ou RER) à une station par l'API RATP (les deux sens). Transilien : pas couvert (horaires calculés par l'app). */
  private async ratp(line: string, name: string): Promise<Passage[]> {
    const type = ratpLineType(line);
    const code = ratpLineCode(line);
    if (!type || !/^([0-9]{1,2}b?|[A-E])$/.test(code)) return [];
    let entry = this.ratpStations.get(`${type}/${code}`);
    if (!entry || Date.now() - entry.at > TTL_MS) {
      const res = await fetch(`${RATP}/stations/${type}/${code}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8_000) });
      if (!res.ok) return [];
      entry = { at: Date.now(), list: (await res.json())?.result?.stations ?? [] };
      this.ratpStations.set(`${type}/${code}`, entry);
    }
    const slug = matchRatpStation(name, entry.list);
    if (!slug || !/^[a-z0-9+'-]{1,80}$/i.test(slug)) return [];
    const res = await fetch(`${RATP}/schedules/${type}/${code}/${slug}/A+R`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return [];
    return parseRatpSchedules(await res.json(), line, Date.now());
  }
}
