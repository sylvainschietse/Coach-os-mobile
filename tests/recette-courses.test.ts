// Recette REC-081 / REC-082 : la liste de courses ne fusionne pas des produits différents et distingue le besoin de l'achat.
import { describe, expect, it } from 'vitest';

import { buildGrocery } from '../src/domain/nutrition/operations';
import type { Ingredient, Variant } from '../src/domain/nutrition/recettes';

const ing = (foodKey: string, foodName: string, amount: number, amountUnit: string): Ingredient =>
  ({ label: foodName, quantity: amount, unit: amountUnit, original: foodName, animal: '', allergens: [], foodKey, foodName, amount, amountUnit, amountApprox: false }) as Ingredient;
const variante = (ingredients: Ingredient[]): Variant => ({ id: 'v', label: 'Base', diet: '', macros: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, ingredients, notes: [], adapted: false });

describe('liste de courses', () => {
  it('tomates fraîches, concassées et pelées restent trois lignes', () => {
    const liste = buildGrocery([
      { variant: variante([ing('tomatoFresh', 'Tomates fraîches', 240, 'g'), ing('tomatoCanCrushed', 'Tomates concassées en conserve', 200, 'g')]), portions: 1, recipe: 'A' },
      { variant: variante([ing('tomatoCanWhole', 'Tomates entières en conserve', 400, 'g')]), portions: 1, recipe: 'B' },
    ]);
    expect(liste.map((l) => l.label).sort()).toEqual(['Tomates concassées en conserve', 'Tomates entières en conserve', 'Tomates fraîches']);
  });

  it('700 ml de lait : besoin exact et brique de 1 L distincts', () => {
    const [lait] = buildGrocery([
      { variant: variante([ing('milkSemi', 'Lait demi-écrémé', 350, 'ml')]), portions: 2, recipe: 'A' },
    ]);
    expect(lait.quantity).toBe(700);
    expect(lait.needed).toMatch(/700\s?ml/);
    expect(lait.purchase).toMatch(/1 brique/);
    expect(lait.purchase).not.toMatch(/700/);
  });

  it('un même produit noté dans plusieurs recettes et plusieurs unités donne une seule ligne au total cumulé', () => {
    const liste = buildGrocery([
      { variant: variante([ing('oil', 'Huile végétale', 30, 'ml'), ing('riceWhiteRaw', 'Riz blanc cru', 150, 'g')]), portions: 1, recipe: 'A' },
      { variant: variante([ing('oil', 'Huile végétale', 2, 'c. à soupe'), ing('riceWhiteRaw', 'Riz blanc cru', 200, 'g')]), portions: 1, recipe: 'B' },
      { variant: variante([ing('oil', 'Huile végétale', 1, 'c. à café')]), portions: 2, recipe: 'C' },
    ]);
    expect(liste.map((l) => l.label)).toEqual(['Huile végétale', 'Riz blanc cru']);
    const [huile, riz] = liste;
    expect(huile.quantity).toBe(30 + 30 + 10);
    expect(riz.quantity).toBe(350);
    expect(riz.contributions.map((c) => c.recipe)).toEqual(['A', 'B']);
  });

  it('singulier et pluriel du même ingrédient sont cumulés', () => {
    const liste = buildGrocery([
      { variant: variante([ing('other:feuille de laurier', 'feuille de laurier', 1, 'pièce')]), portions: 1, recipe: 'A' },
      { variant: variante([ing('other:feuilles de laurier', 'feuilles de laurier', 2, 'pièce')]), portions: 1, recipe: 'B' },
    ]);
    expect(liste).toHaveLength(1);
    expect(liste[0].quantity).toBe(3);
  });

  it('une quantité impossible à convertir reste sur la ligne du produit', () => {
    const liste = buildGrocery([
      { variant: variante([ing('lemon', 'Citrons', 2, 'pièce')]), portions: 1, recipe: 'A' },
      { variant: variante([ing('lemon', 'Citrons', 0.25, 'tasse (240 ml)')]), portions: 1, recipe: 'B' },
    ]);
    expect(liste).toHaveLength(1);
    expect(liste[0].needed).toMatch(/^2 pièce \+ 0\.3 tasse/);
  });
});
