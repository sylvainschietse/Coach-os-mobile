// Progrès › Ma force (client) et Fiche client › Suivi › Force (coach) : une même lecture des courbes par exercice.
import { describe, expect, it } from 'vitest';

import { chargeEtReps, meilleurRm, depuisLeDebut, exercicesDeLaPeriode, forceSurPeriode, phraseProgres, serieForce, signeForce } from '../src/domain/force';
import { dateCourte } from '../src/domain/suivi-periode';

const squat = serieForce({
  exerciceId: 'squat',
  nom: 'Squat',
  points: [
    { date: '2026-11-20', chargeMax: 50 },
    { date: '2026-09-03', chargeMax: 40 },
    { date: '2026-10-08', chargeMax: 45, repsChargeMax: 6, rm: 54, repetitions: 8 },
    { date: '2026-11-05', repetitions: 10 },
  ],
});

describe('série de force', () => {
  it('charge max dès qu’une charge est notée, points triés, jours sans charge écartés', () => {
    expect([squat.mesure, squat.unite, squat.libelle]).toEqual(['charge', 'kg', 'charge max']);
    expect(squat.points.map((p) => p.valeur)).toEqual([40, 45, 50]);
  });
  it('garde les répétitions faites à la charge max et le max estimé du jour', () => {
    expect(squat.points[1]).toEqual({ date: '2026-10-08', valeur: 45, repetitions: 6, rm: 54 });
    expect(chargeEtReps(85, 'kg', 6)).toBe('85 kg × 6');
    expect(chargeEtReps(42.5, 'kg')).toBe('42,5 kg');
    expect(meilleurRm(squat.points)?.rm).toBe(54);
  });
  it('sans charge : la meilleure série en répétitions, sinon la durée', () => {
    const pompes = serieForce({ exerciceId: 'p', nom: 'Pompes', points: [{ date: '2026-11-01', repetitions: 12 }] });
    const gainage = serieForce({ exerciceId: 'g', nom: 'Gainage', points: [{ date: '2026-11-01', duree: 60 }] });
    expect([pompes.unite, pompes.libelle, gainage.unite]).toEqual(['reps', 'meilleure série', 's']);
  });
});

describe('sur une période', () => {
  it('le meilleur de la période et l’écart avec la fois d’avant', () => {
    const r = forceSurPeriode(squat.points, '2026-11-01', '2026-11-30');
    expect([r.dedans.length, r.meilleur, r.avant?.valeur, r.ecart]).toEqual([1, 50, 45, 5]);
  });
  it('rien avant : l’écart part du premier point de la période', () => {
    const r = forceSurPeriode(squat.points, '2026-01-01', '2026-12-31');
    expect([r.avant, r.ecart]).toEqual([undefined, 10]);
  });
  it('rien sur la période : pas de meilleur, la fois d’avant reste connue', () => {
    const r = forceSurPeriode(squat.points, '2026-12-01', '2026-12-31');
    expect([r.meilleur, r.avant?.date, r.ecart]).toEqual([undefined, '2026-11-20', undefined]);
  });
  it('les exercices faits sur la période passent devant', () => {
    const vieux = { ...squat, exerciceId: 'vieux', points: [{ date: '2026-01-10', valeur: 20 }] };
    expect(exercicesDeLaPeriode([vieux, squat], '2026-11-01', '2026-11-30').map((s) => s.exerciceId)).toEqual(['squat', 'vieux']);
  });
});

describe('depuis le début', () => {
  it('le gain entre la première fois et la meilleure', () => {
    const d = depuisLeDebut(squat.points)!;
    expect([d.premier.valeur, d.meilleur.valeur, d.gain, d.seances]).toEqual([40, 50, 10, 3]);
    expect(phraseProgres(squat, d, dateCourte)).toBe('+10 kg depuis ta première fois, le 3 sept. : de 40 à 50 kg.');
  });
  it('une seule fois : on invite à refaire l’exercice', () => {
    const d = depuisLeDebut([{ date: '2026-11-02', valeur: 30 }])!;
    expect(phraseProgres(squat, d, dateCourte)).toBe('Première fois notée le 2 nov. Refais-le pour voir ta courbe monter.');
  });
  it('pour le coach : à la troisième personne', () => {
    const d = depuisLeDebut(squat.points)!;
    expect(phraseProgres(squat, d, dateCourte, 'Emilie')).toBe('+10 kg depuis sa première fois, le 3 sept. : de 40 à 50 kg.');
    const une = depuisLeDebut([{ date: '2026-11-29', valeur: 8 }])!;
    expect(phraseProgres(squat, une, dateCourte, 'Emilie')).toBe('Noté une seule fois, le 29 nov. La courbe apparaîtra quand Emilie le refera.');
  });
  it('signe : + , − et = quand rien ne bouge', () => {
    expect([signeForce(2.5, 'kg'), signeForce(-1, 'reps'), signeForce(0.01, 'kg')]).toEqual(['+2,5 kg', '−1 reps', '=']);
  });
});
