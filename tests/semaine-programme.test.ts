import { describe, expect, it } from 'vitest';

import { chronoDeLigne, ligneDeLaSemaine, lirePrescription, morceauxSemaines, seanceDeLaSemaine, semaineDuProgramme } from '@/domain/semaine-programme';
import type { LignePrescription, Seance } from '@/domain/types';

const ligne = (p: Partial<LignePrescription>): LignePrescription => ({
  id: 'l1',
  exercice: { id: 'e1', nom: 'Course à pied', mesures: ['duree'] } as LignePrescription['exercice'],
  series: 1,
  ...p,
});
const seance = (lignes: LignePrescription[]): Seance => ({ id: 's1', titre: 'Course', blocs: [{ id: 'b1', titre: 'Corps', lignes }] }) as Seance;

const SEUIL = ligne({
  series: 3,
  repetitions: '6–8 min',
  recuperationS: 120,
  chargeIntensite: 'Seuil 85–90 % VMA',
  consignes: 'Récupération 2 min en trottinant. Semaine 5 : 3 × 6 min. Semaine 6 : 3 × 7 min. Semaine 7 : 3 × 8 min. Semaine 8 (plus légère) : 2 × 6 min.',
});
const LONGUE = ligne({
  repetitions: '85–95 min',
  consignes: 'Semaine 5 : 85 min. Semaine 6 : 90 min. Semaine 7 : 95 min. Semaine 8 (plus légère) : 75 min. Au-delà de 75 min : prendre de l’eau.',
});

describe('programme écrit semaine par semaine', () => {
  it('découpe les consignes en semaines, avec « et », « à » et les mentions entre parenthèses', () => {
    const m = morceauxSemaines('Semaine 1 : 40 min. Semaines 2 et 3 : 45 min. Semaine 4 (plus légère) : 35 min. Semaines 5 à 7. Fin.');
    expect(m.map((x) => x.semaines)).toEqual([[1], [2, 3], [4], [5, 6, 7]]);
    expect(m[1].texte).toBe('45 min');
    expect(m[2].texte).toBe('35 min');
    expect(m[3].texte).toBe('');
  });

  it('le cycle 2 d’un plan de 16 semaines commence à la semaine 5 citée', () => {
    expect(semaineDuProgramme([seance([SEUIL, LONGUE])], 1)).toBe(5);
    expect(semaineDuProgramme([seance([SEUIL, LONGUE])], 3)).toBe(7);
    expect(semaineDuProgramme([seance([ligne({ consignes: 'Pas de semaines ici.' })])], 2)).toBeNull();
    expect(semaineDuProgramme([seance([SEUIL])], null)).toBeNull();
  });

  it('remplace séries et répétitions par celles de la semaine', () => {
    const l = ligneDeLaSemaine(SEUIL, 6);
    expect(l.series).toBe(3);
    expect(l.repetitions).toBe('7 min');
    expect(l.semaine).toEqual({ numero: 6, texte: '3 × 7 min' });
    expect(ligneDeLaSemaine(SEUIL, 8).series).toBe(2);
    expect(ligneDeLaSemaine(LONGUE, 7).repetitions).toBe('95 min');
    // Semaine non citée : la ligne reste telle quelle.
    expect(ligneDeLaSemaine(SEUIL, 9)).toBe(SEUIL);
  });

  it('lit les formats courants sans rien inventer', () => {
    expect(lirePrescription('2 × 8 × 30/30', { series: 2, repetitions: '8 × 30 s / 30 s' })).toEqual({ series: 2, repetitions: '8 × 30/30' });
    expect(lirePrescription('10 × 1 min / 1 min à 95–100 % VMA', { series: 2, repetitions: '8 × 30 s / 30 s' })).toEqual({ series: 1, repetitions: '10 × 1 min / 1 min' });
    expect(lirePrescription('4 × 3 min', { series: 1, repetitions: '6 × 3 min' })).toEqual({ series: 1, repetitions: '4 × 3 min' });
    expect(lirePrescription('2 × 6 à 60 kg', { series: 3, repetitions: '6' })).toEqual({ series: 2, repetitions: '6' });
    expect(lirePrescription('2 séries', { series: 3, repetitions: '8' })).toEqual({ series: 2 });
    expect(lirePrescription('100 min, dont 2 × 10 min à allure semi', { series: 1, repetitions: '100–110 min' })).toEqual({ series: 1, repetitions: '100 min' });
    expect(lirePrescription('c’est la course !', { series: 1 })).toBeNull();
    expect(lirePrescription('TEST, max de tractions strictes', { series: 3 })).toBeNull();
  });

  it('montre le texte de la semaine même quand il n’y a pas de chiffres à lire', () => {
    const l = ligneDeLaSemaine(ligne({ series: 3, repetitions: '1–3', consignes: 'Semaine 16 : TEST, max de tractions strictes.' }), 16);
    expect(l.series).toBe(3);
    expect(l.semaine?.texte).toBe('TEST, max de tractions strictes');
  });

  it('applique la semaine à toute une séance', () => {
    const s = seanceDeLaSemaine(seance([SEUIL, LONGUE]), 5);
    expect(s.blocs[0].lignes.map((l) => l.repetitions)).toEqual(['6 min', '85 min']);
  });
});

describe('chrono de fractionné déduit de la ligne', () => {
  it('« 8 × 30 s / 30 s » en 2 séries : 8 intervalles, 2 tours, récup entre les tours', () => {
    expect(chronoDeLigne({ series: 2, repetitions: '8 × 30 s / 30 s', recuperationS: 180 })).toEqual({
      exercices: 8,
      travailS: 30,
      reposS: 30,
      tours: 2,
      reposEntreToursS: 180,
      type: 'intervalles',
    });
    expect(chronoDeLigne({ series: 1, repetitions: '10 × 1 min / 1 min' })).toMatchObject({ exercices: 10, travailS: 60, reposS: 60, tours: 1 });
    expect(chronoDeLigne({ series: 2, repetitions: '8 × 30/30', recuperationS: 180 })).toMatchObject({ exercices: 8, travailS: 30, reposS: 30, tours: 2 });
  });

  it('« 6 × 2 min » prend la récupération de la ligne entre les répétitions', () => {
    expect(chronoDeLigne({ series: 1, repetitions: '6 × 2 min', recuperationS: 120 })).toMatchObject({ exercices: 6, travailS: 120, reposS: 120, tours: 1 });
  });

  it('« 7 min » sur 3 séries : 3 tours de 7 min, récup entre', () => {
    expect(chronoDeLigne({ series: 3, repetitions: '7 min', recuperationS: 120 })).toMatchObject({ exercices: 1, travailS: 420, tours: 3, reposEntreToursS: 120 });
  });

  it('pas de chrono pour une distance, une fourchette en plusieurs séries, ou des répétitions', () => {
    expect(chronoDeLigne({ series: 1, repetitions: '5 × 1000 m', recuperationS: 120 })).toBeUndefined();
    expect(chronoDeLigne({ series: 3, repetitions: '6–8 min' })).toBeUndefined();
    expect(chronoDeLigne({ series: 3, repetitions: '10' })).toBeUndefined();
  });

  it('le chrono réglé par le coach passe avant', () => {
    const minuteur = { exercices: 1, travailS: 60, reposS: 0, tours: 12, reposEntreToursS: 0, type: 'emom' as const };
    expect(chronoDeLigne({ series: 2, repetitions: '8 × 30 s / 30 s', minuteur })).toBe(minuteur);
  });
});

describe('résumé du chrono de course', () => {
  it('parle en répétitions et en tours, pas en exercices', async () => {
    const { resumeChronoCourse } = await import('@/domain/semaine-programme');
    expect(resumeChronoCourse({ exercices: 8, travailS: 30, reposS: 30, tours: 2, reposEntreToursS: 180 })).toBe('8 × 30 s / 30 s · 2 tours · 3 min de récup entre');
    expect(resumeChronoCourse({ exercices: 1, travailS: 420, reposS: 0, tours: 3, reposEntreToursS: 120 })).toBe('7 min · 3 fois · 2 min de récup entre');
    expect(resumeChronoCourse({ exercices: 6, travailS: 120, reposS: 90, tours: 1, reposEntreToursS: 0 })).toBe('6 × 2 min / 1 min 30 s');
  });
});

describe('footing sans montre', () => {
  it('un footing de 35 min a son compte à rebours ; une fourchette part sur le bas', async () => {
    const { chronoDeLigne, resumeChronoCourse } = await import('@/domain/semaine-programme');
    const c = chronoDeLigne({ series: 1, repetitions: '35 min' });
    expect(c).toMatchObject({ exercices: 1, travailS: 2100, tours: 1 });
    expect(resumeChronoCourse(c!)).toBe('35 min de course');
    expect(chronoDeLigne({ series: 1, repetitions: '50–55 min' })).toMatchObject({ travailS: 3000 });
    expect(chronoDeLigne({ series: 1, repetitions: '2 min' })).toBeUndefined();
  });

  it('propose le temps et la distance prévus, pour valider sans montre', async () => {
    const { distancePrevue, dureePrevue } = await import('@/domain/semaine-programme');
    expect(dureePrevue({ repetitions: '35 min' })).toBe(2100);
    expect(dureePrevue({ repetitions: '35–40 min' })).toBe(2100);
    expect(dureePrevue({ repetitions: '8 × 30 s / 30 s' })).toBe(240);
    expect(dureePrevue({ repetitions: '6 × 2 min' })).toBe(720);
    expect(dureePrevue({ repetitions: '5 × 1000 m' })).toBeUndefined();
    expect(distancePrevue({ repetitions: '5 × 1000 m' })).toBe(5000);
    expect(distancePrevue({ repetitions: '5 km' })).toBe(5000);
    expect(distancePrevue({ repetitions: '35 min' })).toBeUndefined();
  });
});
