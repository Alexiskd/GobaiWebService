/**
 * Service du métro : réseau lu dans OpenStreetMap (Overpass, sans clé), gardé 24 heures en mémoire et sur le disque ;
 * prochains passages en temps réel par l'API PRIM d'Île-de-France Mobilités si la clé PRIM_API_KEY est réglée.
 */
import { Injectable } from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MetroNetwork, OVERPASS_QUERY, parseOverpass, parsePassages } from './metro';

/** Serveurs Overpass, essayés dans l'ordre. */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
/** Garde du réseau : 24 heures. */
const TTL_MS = 24 * 3600 * 1000;
/** Fichier de garde sur le disque (survit aux redémarrages de l'instance tant que le disque reste). */
const CACHE_FILE = join(tmpdir(), 'gobai-metro', 'reseau.json');
/** API PRIM : prochains passages (SIRI Lite). */
const PRIM = 'https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring';

@Injectable()
export class MetroService {
  private cache: { at: number; data: MetroNetwork } | null = null;
  private loading: Promise<MetroNetwork> | null = null;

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

  /** Le temps réel est-il réglé (clé PRIM) ? */
  get realtime(): boolean {
    return Boolean(process.env.PRIM_API_KEY);
  }

  /** Prochains passages d'une station (identifiant IDFM de zone d'arrêt), ou null sans clé. */
  async passages(ref: string): Promise<{ line: string; destination: string; at: string }[] | null> {
    const key = process.env.PRIM_API_KEY;
    if (!key || !/^\d{1,8}$/.test(ref)) return null;
    const url = `${PRIM}?MonitoringRef=${encodeURIComponent(`STIF:StopArea:SP:${ref}:`)}`;
    const res = await fetch(url, { headers: { apikey: key, Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    return parsePassages(await res.json());
  }
}
