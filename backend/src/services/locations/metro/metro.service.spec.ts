// Service du métro : réseau envoyé allégé et compressé, avec son empreinte.
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { MetroService } from './metro.service';

describe('MetroService.payload', () => {
  it('envoie le réseau sans kilomètres de tracé, arrondi au mètre, compressé une seule fois', async () => {
    const svc = new MetroService();
    const data = {
      source: 'test', updatedAt: new Date().toISOString(), stations: [],
      lines: [{ id: '1', name: 'Ligne 1', mode: 'metro', color: '#FFCE00', patterns: [{ id: 'r1', line: '1', from: 'A', to: 'B', lengthKm: 1, path: [[2.1234567, 48.7654321, -18], [2.2, 48.8, -18]], pathKm: [0, 1], stops: [] }] }],
    };
    (svc as any).cache = { at: Date.now(), data };
    const p = await svc.payload();
    const json = JSON.parse(gunzipSync(p.gzip).toString());
    expect(json.lines[0].patterns[0].pathKm).toBeUndefined();
    expect(json.lines[0].patterns[0].path[0]).toEqual([2.12346, 48.76543, -18]);
    expect(brotliDecompressSync(p.br).toString()).toBe(p.raw.toString());
    expect(p.gzip.length).toBeLessThan(p.raw.length + 50);
    expect(p.etag).toMatch(/^"m-/);
    // Même réseau : même envoi (pas de nouvelle compression).
    expect(await svc.payload()).toBe(p);
  });
});
