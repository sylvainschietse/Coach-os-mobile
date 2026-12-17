// Progrès : retrouver vite un exercice (suggestions du haut et recherche).
import { describe, expect, it } from 'vitest';

import { chercherExercices, derniereFois, parFrequence, suggestionsExercices } from '../src/domain/recherche-exercices';

const exo = (exerciceId: string, nom: string, dates: string[]) => ({ exerciceId, nom, points: dates.map((date) => ({ date })) });
const squat = exo('squat', 'Squat barre', ['2026-11-01', '2026-11-08', '2026-11-15']);
const dc = exo('dc', 'Développé couché', ['2026-11-02', '2026-12-10']);
const dm = exo('dm', 'Développé militaire', ['2026-12-01']);
const sdt = exo('sdt', 'Soulevé de terre déficit', ['2026-10-12']);
const tous = [sdt, dm, dc, squat];

describe('suggestions', () => {
  it('sans consultation : l’ordre reçu est gardé', () => {
    expect(suggestionsExercices(tous, {}, 3).map((e) => e.exerciceId)).toEqual(['sdt', 'dm', 'dc']);
  });
  it('les exercices les plus consultés passent devant, puis l’ordre reçu', () => {
    expect(suggestionsExercices(tous, { squat: 5, dc: 2 }, 3).map((e) => e.exerciceId)).toEqual(['squat', 'dc', 'sdt']);
  });
  it('par fréquence : les plus faits, puis les plus récents', () => {
    expect(parFrequence(tous).map((e) => e.exerciceId)).toEqual(['squat', 'dc', 'dm', 'sdt']);
  });
});

describe('recherche', () => {
  it('sans accents ni majuscules, les noms qui commencent par la recherche en premier', () => {
    expect(chercherExercices(tous, 'DE').map((e) => e.exerciceId)).toEqual(['dc', 'dm', 'sdt']);
  });
  it('chaque mot tapé doit commencer un mot du nom', () => {
    expect(chercherExercices(tous, 'ficit')).toEqual([]);
    expect(chercherExercices(tous, 'defi').map((e) => e.exerciceId)).toEqual(['sdt']);
    expect(chercherExercices(tous, 'dev mil').map((e) => e.exerciceId)).toEqual(['dm']);
    expect(chercherExercices(tous, 'rowing')).toEqual([]);
  });
  it('à égalité, le plus consulté passe devant', () => {
    expect(chercherExercices(tous, 'développé', { dm: 3 }).map((e) => e.exerciceId)).toEqual(['dm', 'dc']);
  });
  it('sans recherche : tous, de A à Z', () => {
    expect(chercherExercices(tous, '  ').map((e) => e.exerciceId)).toEqual(['dc', 'dm', 'sdt', 'squat']);
  });
  it('dernière fois faite', () => {
    expect(derniereFois(dc)).toBe('2026-12-10');
    expect(derniereFois(exo('x', 'X', []))).toBeUndefined();
  });
});
