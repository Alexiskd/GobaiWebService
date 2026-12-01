/**
 * Service du métro, du RER et du Transilien : réseau lu dans OpenStreetMap (Overpass, sans clé), gardé 24 heures en mémoire et sur le disque ;
 * trajets par la route (OSRM, sans clé). Aucune API de temps réel : l'app calcule elle-même les horaires de passage
 * (metro.live.js).
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROAD_MAX_KM, RoadProfile, RoadRoute, osrmUrl, parseOsrmAll, routeCount } from './road';
import { MetroNetwork, OVERPASS_QUERY, OVERPASS_TRAIN_QUERY, parseOverpass } from './metro';


/** Serveurs Overpass, essayés dans l'ordre. */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
/** Garde du réseau : 24 heures. */
const TTL_MS = 24 * 3600 * 1000;
/** Fichier de garde sur le disque (survit aux redémarrages de l'instance tant que le disque reste). */
const CACHE_FILE = join(tmpdir(), 'gobai-metro', 'reseau-v2.json');

@Injectable()
export class MetroService implements OnModuleInit {
  private cache: { at: number; data: MetroNetwork } | null = null;
  /** Réseau prêt à envoyer : JSON allégé, compressé une fois (gzip et Brotli), avec son empreinte (ETag). */
  private payloadCache: { data: MetroNetwork; etag: string; raw: Buffer; gzip: Buffer; br: Buffer } | null = null;
  private loading: Promise<MetroNetwork> | null = null;
  /** Trajets par la route récents (10 minutes), par profil et points arrondis. */
  private roadCache = new Map<string, { at: number; data: (RoadRoute & { alternatives: RoadRoute[] }) | null }>();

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
   * aucun trajet (trop loin, mer…) ou si le serveur ne répond pas. `routes` (1 à 4) : nombre de trajets voulus ; les
   * variantes trouvées sont dans `alternatives`, de la plus courte à la plus longue en durée.
   */
  async road(profile: RoadProfile, a: { lat: number; lon: number }, b: { lat: number; lon: number }, routes = 1) {
    const n = routeCount(routes);
    const R = 6371, rad = Math.PI / 180;
    const crow = 2 * R * Math.asin(Math.sqrt(Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2));
    if (crow > ROAD_MAX_KM[profile]) return null;
    const key = `${profile}|${n}|${a.lat.toFixed(4)},${a.lon.toFixed(4)}|${b.lat.toFixed(4)},${b.lon.toFixed(4)}`;
    const hit = this.roadCache.get(key);
    if (hit && Date.now() - hit.at < 600_000) return hit.data;
    const res = await fetch(osrmUrl(profile, a, b, n), { headers: { 'User-Agent': 'GobaiSpace/1.0 (+https://www.gobaispace.com)', Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const [first, ...alternatives] = parseOsrmAll(await res.json(), n);
    const data = first ? { ...first, alternatives } : null;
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
}
