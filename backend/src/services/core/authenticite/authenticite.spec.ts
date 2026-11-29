// Tests du certificat d'authenticité.
import { certificat, contenuDe, fieldsValid, pageVerification, signer, verifier, SIGNATURE_LENGTH } from './authenticite';

const SECRET = 'x'.repeat(64);
const F = { version: '2.0.0', build: '360362e', date: '20261129' };

describe('authenticite', () => {
  it('signe de façon stable, avec la longueur attendue', () => {
    const s = signer(SECRET, F);
    expect(s).toHaveLength(SIGNATURE_LENGTH);
    expect(signer(SECRET, F)).toBe(s);
  });

  it('accepte la bonne signature et refuse toute modification', () => {
    const s = signer(SECRET, F);
    expect(verifier(SECRET, F, s)).toBe(true);
    expect(verifier(SECRET, { ...F, version: '2.0.1' }, s)).toBe(false);
    expect(verifier(SECRET, { ...F, date: '20261130' }, s)).toBe(false);
    expect(verifier('y'.repeat(64), F, s)).toBe(false);
    expect(verifier(SECRET, F, s.slice(1))).toBe(false);
    expect(verifier(SECRET, F, undefined)).toBe(false);
  });

  it('refuse les champs mal formés', () => {
    expect(fieldsValid({ ...F, build: '<script>' })).toBe(false);
    expect(fieldsValid({ ...F, date: '2026-11-29' })).toBe(false);
    expect(fieldsValid(F)).toBe(true);
  });

  it('encode une adresse de vérification complète', () => {
    const c = certificat(SECRET, F);
    expect(c.contenu).toBe(contenuDe(F, c.signature));
    expect(c.contenu).toMatch(/^https:\/\/www\.gobaispace\.com\/api\/v1\/authenticite\/verifier\?v=2\.0\.0&b=360362e&d=20261129&s=/);
  });

  it('échappe le HTML de la page', () => {
    expect(pageVerification(false, { version: '<b>' })).not.toContain('<b>');
    expect(pageVerification(true, F)).toContain('Authentique');
  });
});
