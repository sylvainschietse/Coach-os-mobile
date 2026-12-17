// Recettes maison CoachGo : écrites pour l'appli, au même niveau que les 200 fiches (pas à pas, conservation, macros Ciqual).
import { describe, expect, it } from 'vitest';

import foods from '../src/data/nutrition/recipeFoods.json';
import { grocery, inSeason, preparationFor, proteinRich, recipes } from '../src/domain/nutrition/recettes';

// Les recettes du guide Nutrition sportive végétale (maison-guide-…) ont leurs propres règles : tests/guide-vegetal.test.ts.
const maison = recipes.filter((r) => r.id.startsWith('maison-') && !r.id.startsWith('maison-guide-'));
const produits = (foods as { products: Record<string, unknown> }).products;

describe('recettes maison CoachGo', () => {
  it('au moins 12 recettes, sans source extérieure, avec macros, fiche et conservation', () => {
    expect(maison.length).toBeGreaterThanOrEqual(12);
    for (const r of maison) {
      expect(r.source, r.id).toBe('');
      expect(r.sourceName, r.id).toBe('CoachGo');
      expect(r.variants, r.id).toHaveLength(1);
      const v = r.variants[0];
      expect(v.macros.kcal, r.id).toBeGreaterThan(150);
      // Cohérence 4/4/9 : les calories collent aux macros (à 12 % près : les fibres comptent aussi).
      const k = v.macros.protein * 4 + v.macros.carbs * 4 + v.macros.fat * 9;
      expect(Math.abs(k - v.macros.kcal) / v.macros.kcal, r.id).toBeLessThan(0.12);
      for (const i of v.ingredients) expect(produits[i.foodKey], `${r.id} : ${i.foodKey}`).toBeDefined();
      expect(r.etapes!.length, r.id).toBeGreaterThanOrEqual(3);
      expect(r.conservation, r.id).toBeDefined();
    }
  });

  it('couvrent le végétarien et les repas riches en protéines, surtout de saison en hiver', () => {
    const vege = maison.filter((r) => r.variants[0].diet !== 'omnivore');
    expect(vege.filter((r) => r.variants[0].diet === 'vegan').length).toBeGreaterThanOrEqual(4);
    expect(vege.length).toBeGreaterThanOrEqual(7);
    expect(maison.filter((r) => proteinRich(r.variants[0])).length).toBeGreaterThanOrEqual(8);
    expect(maison.filter((r) => inSeason(r.variants[0], 12)).length).toBeGreaterThanOrEqual(maison.length - 1);
  });

  it('les liquides se recalculent et la liste de courses se construit', () => {
    const r = maison.find((x) => x.id === 'maison-minestrone-haricots-blancs')!;
    expect(preparationFor(r, r.variants[0], 2).join(' ')).toContain('600 ml');
    const courses = grocery([[{ recipeId: r.id, variantId: 'original', portions: 4 }]]);
    const haricots = courses.find((i) => /Haricots blancs/.test(i.label))!;
    expect(haricots.purchase).toMatch(/2 boîtes/);
  });
});
