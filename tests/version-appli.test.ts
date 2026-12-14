import { describe, expect, it } from 'vitest';

import { etatVersion, libelleVersion } from '@/domain/version-appli';

describe('version de l’appli', () => {
  it('à jour quand le store n’a rien de plus récent', () => {
    expect(etatVersion('android', { updateAvailable: false })).toEqual({ etat: 'a-jour' });
  });

  it('propose la mise à jour quand le store en a une', () => {
    expect(etatVersion('android', { updateAvailable: true, storeVersion: '15' })).toEqual({ etat: 'a-mettre-a-jour', derniere: '15' });
    expect(etatVersion('ios', { updateAvailable: true, storeVersion: null })).toEqual({ etat: 'a-mettre-a-jour', derniere: undefined });
  });

  it('ne dit rien de faux quand le store ne répond pas (APK de test, pas de réseau)', () => {
    expect(etatVersion('android', { erreur: true })).toEqual({ etat: 'hors-store' });
  });

  it('sur le site, toujours la dernière version', () => {
    expect(etatVersion('web', { erreur: true })).toEqual({ etat: 'web' });
  });

  it('affiche la version et le build', () => {
    expect(libelleVersion('1.2.0', '14')).toBe('1.2.0 (14)');
    expect(libelleVersion('1.2.0', null)).toBe('1.2.0');
    expect(libelleVersion(null, null)).toBe('inconnue');
  });
});
