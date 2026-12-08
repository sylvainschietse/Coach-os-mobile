import { describe, expect, it } from 'vitest';

import { associerAuSuivant, changerFormatGroupe, deplierGroupes, dissocier, dissocierGroupe, lireGroupe, normaliserGroupes } from '../src/domain/groupes';
import { enchaine } from '../src/domain/seance-blocs';
import type { Bloc, LignePrescription } from '../src/domain/types';

const ligne = (id: string, groupe?: LignePrescription['groupe']): LignePrescription => ({ id, exercice: { id: `e-${id}`, nom: id.toUpperCase(), mesures: ['charge', 'repetitions'] }, series: 3, groupe });
let n = 0;
const id = () => `g${++n}`;
const groupes = (l: LignePrescription[]) => l.map((x) => (x.groupe ? `${x.id}:${x.groupe.id}:${x.groupe.format}` : x.id));

describe('exercices associés dans un bloc', () => {
  it('associe deux exercices en biset, puis un troisième en triset', () => {
    n = 0;
    let l = [ligne('a'), ligne('b'), ligne('c'), ligne('d')];
    l = associerAuSuivant(l, 1, id);
    expect(groupes(l)).toEqual(['a', 'b:g1:Biset', 'c:g1:Biset', 'd']);
    l = associerAuSuivant(l, 2, id);
    expect(groupes(l)).toEqual(['a', 'b:g1:Triset', 'c:g1:Triset', 'd:g1:Triset']);
  });

  it('garde le format choisi par le coach en ajoutant un exercice', () => {
    n = 0;
    let l = associerAuSuivant([ligne('a'), ligne('b'), ligne('c')], 0, id);
    l = changerFormatGroupe(l, 'g1', 'Superset');
    l = associerAuSuivant(l, 1, id);
    expect(groupes(l)).toEqual(['a:g1:Superset', 'b:g1:Superset', 'c:g1:Superset']);
  });

  it('dissocie un exercice : un groupe d’un seul exercice disparaît, un groupe coupé en deux se sépare', () => {
    const l = [ligne('a', { id: 'g', format: 'Circuit' }), ligne('b', { id: 'g', format: 'Circuit' }), ligne('c', { id: 'g', format: 'Circuit' })];
    expect(groupes(dissocier(l, 2))).toEqual(['a:g:Circuit', 'b:g:Circuit', 'c']);
    expect(groupes(dissocier(l, 1))).toEqual(['a', 'b', 'c']);
    expect(groupes(dissocierGroupe(l, 'g'))).toEqual(['a', 'b', 'c']);
    const quatre = [...l, ligne('d', { id: 'g', format: 'Circuit' })];
    expect(groupes(dissocier(quatre, 1))).toEqual(['a', 'b', 'c:g-2:Circuit', 'd:g-2:Circuit']);
  });

  it('un exercice déplacé hors du groupe le casse proprement', () => {
    const l = [ligne('a', { id: 'g', format: 'Biset' }), ligne('c'), ligne('b', { id: 'g', format: 'Biset' })];
    expect(groupes(normaliserGroupes(l))).toEqual(['a', 'c', 'b']);
  });

  it('pour le client, chaque groupe devient un bloc enchaîné entre les exercices seuls', () => {
    const bloc: Bloc = {
      id: 'B',
      titre: 'Renforcement',
      description: 'Descriptif',
      lignes: [ligne('a'), ligne('b', { id: 'g', format: 'Superset' }), ligne('c', { id: 'g', format: 'Superset' }), ligne('d')],
    };
    const pages = deplierGroupes([bloc]);
    expect(pages.map((p) => [p.id, p.format, p.lignes.map((l) => l.id).join('')])).toEqual([
      ['B', 'Classique', 'a'],
      ['B~g', 'Superset', 'bc'],
      ['B~2', 'Classique', 'd'],
    ]);
    expect(pages.map((p) => enchaine(p))).toEqual([false, true, false]);
    expect(pages[1].description).toBeUndefined();
    // Un bloc sans groupe, ou déjà enchaîné en entier, ne change pas.
    expect(deplierGroupes([{ ...bloc, format: 'Circuit' }])).toHaveLength(1);
    const seul = { ...bloc, lignes: [ligne('a'), ligne('b')] };
    expect(deplierGroupes([seul])).toEqual([seul]);
  });

  it('relit le groupe stocké en base et ignore le reste', () => {
    expect(lireGroupe({ id: 'g', format: 'Biset' })).toEqual({ id: 'g', format: 'Biset' });
    expect(lireGroupe({ id: 'g', format: 'Classique' })).toBeUndefined();
    expect(lireGroupe(null)).toBeUndefined();
    expect(lireGroupe('g')).toBeUndefined();
  });
});
