// Ce qui est testé.
import { AddressSearchService, fromGeopf, fromPhoton, looksLikeAddress, mergeResults } from './address-search';

// Groupe de tests.
describe('recherche d’adresses', () => {
  // Réponse BAN : un numéro, une rue, une commune.
  const geopf = { features: [
    { geometry: { coordinates: [2.0963, 48.9905] }, properties: { label: '12 Rue Maurice Berteaux 78700 Conflans-Sainte-Honorine', name: '12 Rue Maurice Berteaux', city: 'Conflans-Sainte-Honorine', context: '78, Yvelines, Île-de-France', type: 'housenumber' } },
    { geometry: { coordinates: [2.35, 48.86] }, properties: { label: 'Paris', city: 'Paris', context: '75, Paris, Île-de-France', type: 'municipality' } },
    { geometry: { coordinates: [NaN, 0] }, properties: { label: 'cassé' } },
  ] };
  // Réponse Photon : une adresse de Londres et une ville.
  const photon = { features: [
    { geometry: { coordinates: [-0.1276, 51.5034] }, properties: { type: 'house', housenumber: '10', street: 'Downing Street', city: 'London', country: 'United Kingdom', osm_key: 'building' } },
    { geometry: { coordinates: [4.83, 45.76] }, properties: { name: 'Lyon', osm_key: 'place', osm_value: 'city', state: 'Auvergne-Rhône-Alpes', country: 'France' } },
  ] };

  it('lit les adresses de la BAN : numéro et rue en adresse, commune en ville', () => {
    const out = fromGeopf(geopf);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ name: '12 Rue Maurice Berteaux', context: 'Conflans-Sainte-Honorine, 78, Yvelines, Île-de-France, France', lon: 2.0963, lat: 48.9905, kind: 'address' });
    expect(out[1].kind).toBeUndefined();
    expect(fromGeopf(null)).toEqual([]);
  });

  it('lit les adresses de Photon : « numéro rue » et villes', () => {
    const out = fromPhoton(photon);
    expect(out[0]).toMatchObject({ name: '10 Downing Street', context: 'London, United Kingdom', kind: 'address' });
    expect(out[1]).toMatchObject({ name: 'Lyon', context: 'Auvergne-Rhône-Alpes, France' });
    expect(out[1].kind).toBeUndefined();
  });

  it('fusionne sans doublon : adresses d’abord pour une saisie d’adresse, villes d’abord sinon', () => {
    const towns = [{ name: 'Conflans-Sainte-Honorine', context: 'Yvelines, France', lon: 2.0967, lat: 48.9992 }];
    const ban = fromGeopf(geopf), ph = fromPhoton(photon);
    expect(looksLikeAddress('12 rue Maurice Berteaux')).toBe(true);
    expect(looksLikeAddress('Conflans')).toBe(false);
    expect(mergeResults('12 rue Maurice Berteaux', towns, ban, ph, 8)[0].kind).toBe('address');
    expect(mergeResults('Conflans', towns, ban, ph, 8)[0].name).toBe('Conflans-Sainte-Honorine');
    // Doublon (même nom, même position) écarté ; limite respectée.
    expect(mergeResults('x', towns, [...ban, ...ban], [], 8)).toHaveLength(3);
    expect(mergeResults('x', towns, ban, ph, 2)).toHaveLength(2);
  });

  it('interroge la BAN et Photon, garde la réponse en mémoire, ne lève jamais d’erreur', async () => {
    const urls: string[] = [];
    const ok = new AddressSearchService((async (url: string) => { urls.push(String(url)); return { ok: true, json: async () => (String(url).includes('geopf') ? geopf : photon) }; }) as unknown as typeof fetch);
    const r = await ok.find('10 downing street', 5);
    expect(r.ban).toHaveLength(2); expect(r.photon).toHaveLength(2);
    expect(urls.some((u) => u.startsWith('https://data.geopf.fr/geocodage/search?'))).toBe(true);
    expect(urls.some((u) => u.startsWith('https://photon.komoot.io/api/?'))).toBe(true);
    // Même saisie : réponse en mémoire, aucun nouvel appel.
    await ok.find('10 Downing Street', 5); expect(urls).toHaveLength(2);
    // Services en panne : listes vides.
    const down = new AddressSearchService((async () => { throw new Error('réseau'); }) as unknown as typeof fetch);
    expect(await down.find('rue', 5)).toEqual({ ban: [], photon: [] });
  });
});
