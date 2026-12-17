import { describe, expect, it } from 'vitest';

import { blankPreferences } from '@/domain/nutrition/calcul';
import { compatible, estConvertie, generateWeek, recipeOptions, recipes, variantOf, versionVegetale } from '@/domain/nutrition/recettes';

const cible = { calories: 3000, proteinesPct: 20, lipidesPct: 30, glucidesPct: 50, note: '' };
const POISSON_VIANDE = /\b(salmon|tuna|cod|pollock|sea bass|trout|prawns?|shrimps?|chicken|turkey|beef|pork|ham|bacon|lamb)\b/i;

describe('semaine végétarienne', () => {
  it('aucune variante végétarienne ou vegan ne contient de poisson ni de viande', () => {
    for (const r of recipes)
      for (const v of r.variants)
        if (v.diet !== 'omnivore') expect(v.ingredients.filter((i) => POISSON_VIANDE.test(i.original)).map((i) => `${r.id} : ${i.original}`)).toEqual([]);
  });

  it('la proposition ne sert que des repas sans viande ni poisson, et nomme les remplacements', () => {
    const p = { ...blankPreferences(), regime: 'vegetarien' as const, repas: 5, sans: ['fodmap' as const] };
    for (let k = 0; k < 10; k++)
      for (const jour of generateWeek(p, cible, '2026-12-14').plan)
        for (const m of jour) {
          const r = recipes.find((x) => x.id === m.recipeId)!;
          const v = variantOf(m)!;
          expect(v.ingredients.some((i) => i.animal === 'meat')).toBe(false);
          if (r.variants[0].ingredients.some((i) => i.animal === 'meat')) expect(versionVegetale(r, m, v)).toMatch(/^Version (végétarienne|vegan)/);
        }
  });

  it('privilégie les recettes végétariennes d’origine : aucune recette convertie quand il y en a assez', () => {
    for (const style of ['economique', 'antigaspi', 'varie'] as const) {
      const p = { ...blankPreferences(), regime: 'vegetarien' as const, repas: 5, preparation: 180, style };
      for (let k = 0; k < 5; k++)
        for (const jour of generateWeek(p, cible, '2026-12-14').plan)
          for (const m of jour) expect(estConvertie(recipes.find((x) => x.id === m.recipeId)!, variantOf(m)!)).toBe(false);
    }
  });

  it('végétarien et pauvre en FODMAP : assez de recettes d’origine pour varier la semaine', () => {
    const p = { ...blankPreferences(), regime: 'vegetarien' as const, repas: 5, sans: ['fodmap' as const] };
    const origine = (repas: (m: string[]) => boolean) =>
      recipes.filter((r) => repas(r.meals) && recipeOptions(r).some((v) => compatible(r, v, p) && !estConvertie(r, v))).length;
    expect(origine((m) => m.includes('plat'))).toBeGreaterThanOrEqual(10);
    expect(origine((m) => m.includes('sucre') || m.includes('sale'))).toBeGreaterThanOrEqual(8);
    expect(origine((m) => m.includes('collation'))).toBeGreaterThanOrEqual(8);
  });
});
