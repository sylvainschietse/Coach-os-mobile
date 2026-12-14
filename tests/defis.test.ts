import { describe, expect, it } from 'vitest';

import { classer, erreursDefi, etatDefi, formaterScore, gagnants, messageParticipant, modelesDefi, scoreLocal, texteEtat, texteRecompense } from '@/domain/defis';

const d = { titre: 'Pas', mesure: 'pas' as const, objectif: 20000, debut: '2026-12-14', fin: '2026-12-20' };

describe('défis entre clients', () => {
  it('vérifie le défi avant de le lancer', () => {
    expect(erreursDefi(d, 2)).toEqual([]);
    expect(erreursDefi({ ...d, titre: ' ' }, 2)).toContain('Donne un nom au défi.');
    expect(erreursDefi({ ...d, fin: '2026-12-01' }, 2)).toContain('La fin doit venir après le début.');
    expect(erreursDefi({ ...d, fin: '2027-04-01' }, 2)).toContain('Un défi dure au plus 3 mois.');
    expect(erreursDefi({ ...d, objectif: -5 }, 2)).toContain('L’objectif doit être un nombre positif, ou vide.');
    expect(erreursDefi(d, 1)).toContain('Choisis au moins deux participants.');
  });

  it('propose des idées valides à partir d’aujourd’hui', () => {
    for (const m of modelesDefi('2026-12-14')) expect(erreursDefi(m, 2)).toEqual([]);
  });

  it('dit où en est le défi', () => {
    expect(texteEtat(etatDefi(d, '2026-12-13'))).toBe('Commence demain');
    expect(texteEtat(etatDefi(d, '2026-12-14'))).toBe('Encore 7 jours');
    expect(texteEtat(etatDefi(d, '2026-12-20'))).toBe('Dernier jour');
    expect(texteEtat(etatDefi(d, '2026-12-21'))).toBe('Terminé');
  });

  it('classe avec les ex aequo au même rang et marque l’objectif atteint', () => {
    const r = classer(
      [
        { clientId: 'a', nom: 'Inès', score: 15000, moi: false },
        { clientId: 'b', nom: 'Bruno', score: 21000, moi: true },
        { clientId: 'c', nom: 'Chloé', score: 15000, moi: false },
        { clientId: 'd', nom: 'Dan', score: 3000, moi: false },
      ],
      20000,
    );
    expect(r.map((x) => [x.nom, x.rang])).toEqual([
      ['Bruno', 1],
      ['Chloé', 2],
      ['Inès', 2],
      ['Dan', 4],
    ]);
    expect(r[0]).toMatchObject({ atteint: true, progression: 100 });
    expect(r[1]).toMatchObject({ atteint: false, progression: 75 });
    expect(messageParticipant(r[0], 4, etatDefi(d, '2026-12-15'))).toBe('Objectif atteint, bravo !');
    expect(messageParticipant(r[3], 4, etatDefi(d, '2026-12-15'))).toBe('Tu es 4e sur 4 : chaque jour compte.');
  });

  it('calcule les scores comme la base (démo)', () => {
    const releves = [
      { jour: '2026-12-13', indicateur: 'pas', valeur: 99999 },
      { jour: '2026-12-14', indicateur: 'pas', valeur: 8000 },
      { jour: '2026-12-15', indicateur: 'pas', valeur: 9000 },
      { jour: '2026-12-15', indicateur: 'eau', valeur: 1.5 },
    ];
    const seances = [{ jour: '2026-12-14' }, { jour: '2026-12-14' }, { jour: '2026-12-16' }, { jour: '2026-12-25' }];
    expect(scoreLocal(d, releves, seances)).toBe(17000);
    expect(scoreLocal({ ...d, mesure: 'eau' }, releves, seances)).toBe(1.5);
    expect(scoreLocal({ ...d, mesure: 'seances' }, releves, seances)).toBe(3);
    expect(scoreLocal({ ...d, mesure: 'jours_actifs' }, releves, seances)).toBe(2);
  });

  it('écrit les scores lisiblement', () => {
    expect(formaterScore(70000, 'pas')).toBe('70\u202f000 pas');
    expect(formaterScore(1, 'seances')).toBe('1 séance');
    expect(formaterScore(12, 'jours_actifs')).toBe('12 jours');
    expect(formaterScore(27.46, 'eau')).toBe('27,5 L');
  });

  it('récompense : le premier (ex aequo compris) ou chaque objectif atteint', () => {
    const rangs = classer(
      [
        { clientId: 'a', nom: 'Léa M.', score: 25000, moi: false },
        { clientId: 'b', nom: 'Tom R.', score: 25000, moi: false },
        { clientId: 'c', nom: 'Zoé B.', score: 21000, moi: true },
        { clientId: 'd', nom: 'Max P.', score: 9000, moi: false },
      ],
      20000,
    );
    const r = { ...d, recompense: '1 séance offerte' };
    expect(gagnants(r, rangs).map((g) => g.clientId)).toEqual(['a', 'b']);
    expect(gagnants({ ...r, recompensePour: 'objectif' }, rangs).map((g) => g.clientId)).toEqual(['a', 'b', 'c']);
    expect(gagnants({ ...d }, rangs)).toEqual([]);
    expect(texteRecompense(r)).toBe('À gagner : 1 séance offerte (pour le premier)');
    expect(erreursDefi({ ...r, objectif: null, recompensePour: 'objectif' }, 2)).toContain('Pour récompenser l’objectif atteint, fixe un objectif.');
  });
});
