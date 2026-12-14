import { describe, expect, it } from 'vitest';

import { etatVersion, libelleVersion, lireDernieresVersions } from '@/domain/version-appli';

describe('version de l’appli', () => {
  const dernieres = lireDernieresVersions({ android: { version: '1.2.0', build: 14 }, ios: null });

  it('lit le fichier publié et ignore ce qui est mal formé', () => {
    expect(dernieres).toEqual({ android: { version: '1.2.0', build: 14 } });
    expect(lireDernieresVersions({ android: { version: '1.2.0', build: 0 } })).toEqual({});
    expect(lireDernieresVersions({ android: { version: '1.2.0', build: '15' } })).toEqual({ android: { version: '1.2.0', build: 15 } });
    expect(lireDernieresVersions('n’importe quoi')).toEqual({});
  });

  it('à jour quand le build installé est le dernier, ou plus récent (testeur en avance)', () => {
    expect(etatVersion('android', '14', dernieres)).toEqual({ etat: 'a-jour' });
    expect(etatVersion('android', 15, dernieres)).toEqual({ etat: 'a-jour' });
  });

  it('propose la mise à jour quand un build plus récent est publié', () => {
    expect(etatVersion('android', '12', dernieres)).toEqual({ etat: 'a-mettre-a-jour', derniere: { version: '1.2.0', build: 14 } });
  });

  it('ne dit rien de faux quand on ne sait pas', () => {
    expect(etatVersion('ios', '3', dernieres)).toEqual({ etat: 'inconnu' });
    expect(etatVersion('android', null, dernieres)).toEqual({ etat: 'inconnu' });
    expect(etatVersion('android', '14', null)).toEqual({ etat: 'inconnu' });
    expect(etatVersion('web', null, null)).toEqual({ etat: 'web' });
  });

  it('affiche la version et le build', () => {
    expect(libelleVersion('1.2.0', '14')).toBe('1.2.0 (14)');
    expect(libelleVersion('1.2.0', null)).toBe('1.2.0');
    expect(libelleVersion(null, null)).toBe('Inconnue');
  });
});
