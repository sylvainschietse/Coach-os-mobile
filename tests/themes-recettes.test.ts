import { describe, expect, it } from 'vitest';

import { dansLeTemps, dansLesCalories, parMoment } from '@/domain/nutrition/themes-recettes';

describe('recettes du client rangées par moment du repas', () => {
  it('groupe dans l’ordre de la journée et omet les moments vides', () => {
    const g = parMoment([{ meal: 'collation' }, { meal: 'plat' }, { meal: 'sucre' }, { meal: 'plat' }]);
    expect(g.map((x) => [x.theme.cle, x.recettes.length])).toEqual([
      ['sucre', 1],
      ['plat', 2],
      ['collation', 1],
    ]);
  });

  it('filtre le temps et les calories', () => {
    expect(dansLeTemps(20, '15')).toBe(false);
    expect(dansLeTemps(15, '15')).toBe(true);
    expect(dansLeTemps(0, '15')).toBe(true);
    expect(dansLesCalories(299, '0-300')).toBe(true);
    expect(dansLesCalories(300, '0-300')).toBe(false);
    expect(dansLesCalories(300, '300-500')).toBe(true);
    expect(dansLesCalories(900, '700-')).toBe(true);
    expect(dansLesCalories(900, '')).toBe(true);
  });
});
