// Séance en direct : lier deux exercices en biset (ou plus) pendant la séance, et le repos qui va avec.
import { describe, expect, it } from 'vitest';

import { ajouterExercice, cocher, construireEnvoi, enregistrerDirect, horaires, type SeanceDirecte, delierDuSuivant, depuisSeance, derniereFaite, lierAuSuivant, placeDansGroupe, retirerExercice, seanceVierge } from '../src/domain/seance-direct';
import type { Etat } from '../src/domain/entrainement-etat';
import type { Exercice, Seance } from '../src/domain/types';

let n = 0;
const id = () => `id-${++n}`;
const ex = (nom: string): Exercice => ({ id: `ex-${nom}`, nom, mesures: ['charge', 'repetitions'] });
const [hip, fente, gainage] = [ex('Hip thrust'), ex('Fente latérale'), ex('Gainage')];
const T0 = Date.parse('2026-12-29T13:00:00Z');

const troisExercices = () => [hip, fente, gainage].reduce((s, e) => ajouterExercice(s, e, id), seanceVierge('jy', T0));

describe('lier des exercices en direct', () => {
  it('lie deux exercices en biset, puis un troisième en triset', () => {
    let s = troisExercices();
    const [a, b, c] = s.exercices.map((e) => e.ligneId);
    s = lierAuSuivant(s, a, id);
    expect(placeDansGroupe(s, a)).toEqual({ format: 'Biset', rang: 1, total: 2 });
    expect(placeDansGroupe(s, b)).toEqual({ format: 'Biset', rang: 2, total: 2 });
    expect(placeDansGroupe(s, c)).toBeUndefined();
    s = lierAuSuivant(s, b, id);
    expect(placeDansGroupe(s, c)).toEqual({ format: 'Triset', rang: 3, total: 3 });
  });

  it('sépare au milieu : chaque morceau de deux reste lié, un exercice seul redevient libre', () => {
    let s = troisExercices();
    const [a, b, c] = s.exercices.map((e) => e.ligneId);
    s = lierAuSuivant(lierAuSuivant(s, a, id), b, id);
    s = delierDuSuivant(s, a, id);
    expect(placeDansGroupe(s, a)).toBeUndefined();
    expect(placeDansGroupe(s, b)).toEqual({ format: 'Biset', rang: 1, total: 2 });
    expect(placeDansGroupe(s, c)?.rang).toBe(2);
  });

  it('retirer un exercice du biset rend l’autre libre', () => {
    let s = troisExercices();
    const [a, b] = s.exercices.map((e) => e.ligneId);
    s = retirerExercice(lierAuSuivant(s, a, id), b);
    expect(s.exercices[0].groupe).toBeUndefined();
  });

  it('pas de repos entre les deux exercices du biset ; le repos du tour part de la fin du tour précédent', () => {
    let s = troisExercices();
    s = lierAuSuivant(s, s.exercices[0].ligneId, id);
    s = s.exercices.slice(0, 2).reduce((acc, e) => ({ ...acc, exercices: acc.exercices.map((x) => (x.ligneId === e.ligneId ? { ...x, series: [x.series[0], { id: id(), valeurs: {}, faite: false }] } : x)) }), s);
    const [a, b] = s.exercices;
    s = cocher(s, a.ligneId, a.series[0].id, T0);
    expect(derniereFaite(s)?.enchaine).toBe('Fente latérale');
    s = cocher(s, b.ligneId, b.series[0].id, T0 + 40_000);
    expect(derniereFaite(s)?.enchaine).toBeUndefined();
    expect(derniereFaite(s)?.tour).toBe(true);
    s = cocher(s, a.ligneId, a.series[1].id, T0 + 130_000);
    s = cocher(s, b.ligneId, b.series[1].id, T0 + 170_000);
    expect(s.exercices[0].series[1].reposS).toBe(90);
    expect(s.exercices[1].series[1].reposS).toBeUndefined();
  });

  it('garde les bisets de la séance du programme', () => {
    const seance: Seance = {
      id: 's1',
      titre: 'Bas du corps',
      blocs: [
        { id: 'b1', titre: 'A', format: 'Biset', lignes: [{ id: 'l1', exercice: hip, series: 3 }, { id: 'l2', exercice: fente, series: 3 }] },
        {
          id: 'b2',
          titre: 'B',
          lignes: [
            { id: 'l3', exercice: gainage, series: 2 },
            { id: 'l4', exercice: hip, series: 2, groupe: { id: 'g', format: 'Superset' } },
            { id: 'l5', exercice: fente, series: 2, groupe: { id: 'g', format: 'Superset' } },
          ],
        },
      ],
    } as Seance;
    const s = depuisSeance('jy', seance, T0, id);
    expect(placeDansGroupe(s, 'l1')).toEqual({ format: 'Biset', rang: 1, total: 2 });
    expect(placeDansGroupe(s, 'l3')).toBeUndefined();
    expect(placeDansGroupe(s, 'l5')).toEqual({ format: 'Superset', rang: 2, total: 2 });
  });

  it('le lien part avec la séance et reste dans la séance enregistrée ; un exercice lié sans série redevient seul', () => {
    let s = troisExercices();
    const [a, b, c] = s.exercices.map((e) => e.ligneId);
    s = lierAuSuivant(lierAuSuivant(s, a, id), b, id);
    s = cocher(cocher(s, a, s.exercices[0].series[0].id, T0), b, s.exercices[1].series[0].id, T0 + 30_000);
    const envoi = construireEnvoi(s, { id: 'r1', fin: T0 + 600_000, seanceDirecteId: 'sd', blocId: 'bd' });
    expect(envoi.exercices.map((e) => e.ligneId)).toEqual([a, b]);
    expect(envoi.exercices[0].groupe).toEqual(envoi.exercices[1].groupe);
    expect(envoi.exercices.find((e) => e.ligneId === c)).toBeUndefined();
    const etat = { realisations: [], planifications: [], seances: [], cycles: [], programmes: [] } as unknown as Etat;
    const { etat: suite } = enregistrerDirect(etat, envoi, 'coach');
    const lignes = suite.seances[0].blocs[0].lignes;
    expect(lignes[0].groupe?.format).toBe('Triset');
    expect(lignes[0].groupe?.id).toBe(lignes[1].groupe?.id);
  });

  it('après coup (hier) : pas de repos mesuré, midi ce jour-là plus la durée dite', () => {
    let s: SeanceDirecte = { ...ajouterExercice(seanceVierge('jy', T0), hip, id), jour: '2026-12-28' };
    s = { ...s, exercices: s.exercices.map((e) => ({ ...e, series: [e.series[0], { id: 'x2', valeurs: {}, faite: false }] })) };
    s = cocher(s, s.exercices[0].ligneId, s.exercices[0].series[0].id, T0);
    s = cocher(s, s.exercices[0].ligneId, 'x2', T0 + 20_000);
    expect(s.exercices[0].series[1].reposS).toBeUndefined();
    const midi = Date.parse('2026-12-28T11:00:00Z');
    expect(horaires(s, T0, 45, midi)).toEqual({ debut: midi, fin: midi + 45 * 60000 });
    expect(horaires({ debut: T0 }, T0 + 1000, 45)).toEqual({ debut: T0, fin: T0 + 1000 });
  });
});
