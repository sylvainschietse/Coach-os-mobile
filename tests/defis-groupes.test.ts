import { describe, expect, it } from 'vitest';

import { basculerGroupe, groupeCoche, groupesDesDefis } from '@/domain/defis';

const clients = ['a', 'b', 'c', 'd'];

describe('choisir vite les participants d’un défi', () => {
  it('toucher un groupe coche ses membres, le retoucher les décoche', () => {
    const s1 = basculerGroupe(['d'], ['b', 'a'], clients);
    expect(s1).toEqual(['a', 'b', 'd']);
    expect(groupeCoche(s1, ['a', 'b'], clients)).toBe(true);
    expect(basculerGroupe(s1, ['a', 'b'], clients)).toEqual(['d']);
  });

  it('ignore les anciens clients du groupe', () => {
    expect(basculerGroupe([], ['a', 'parti'], clients)).toEqual(['a']);
    expect(groupeCoche(['a'], ['a', 'parti'], clients)).toBe(true);
    expect(groupeCoche([], ['parti'], clients)).toBe(false);
  });

  it('propose les participants des derniers défis, sans doublon', () => {
    const g = groupesDesDefis([
      {
        id: '1',
        titre: 'Pas d’octobre',
        fin: '2026-10-31',
        participants: ['a', 'b'],
      },
      {
        id: '2',
        titre: 'Eau de novembre',
        fin: '2026-11-30',
        participants: ['b', 'a'],
      },
      { id: '3', titre: 'Vide', fin: '2026-12-01', participants: [] },
      { id: '4', titre: 'Séances', fin: '2026-09-30', participants: ['c'] },
    ]);
    expect(g.map((x) => x.nom)).toEqual(['Comme « Eau de novembre »', 'Comme « Séances »']);
  });
});
