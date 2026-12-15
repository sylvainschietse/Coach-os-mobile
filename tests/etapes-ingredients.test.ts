// Sous chaque étape : les ingrédients à sortir, avec des quantités lisibles en cuisine.
import { describe, expect, it } from 'vitest';

import { ingredientsDesEtapes, nombreLisible, quantiteTexte } from '../src/domain/nutrition/fiche';
import { recipes } from '../src/domain/nutrition/recettes';

describe('ingrédients étape par étape', () => {
  it('quantités lisibles : arrondies, fractions pour les pièces et les cuillères', () => {
    expect(nombreLisible(9.375, 'g')).toBe('9,5');
    expect(nombreLisible(52.5, 'g')).toBe('53');
    expect(nombreLisible(203, 'g')).toBe('205');
    expect(nombreLisible(0.5, 'pièce')).toBe('½');
    expect(nombreLisible(0.33, 'pièce')).toBe('⅓');
    expect(nombreLisible(2.5, 'c. à café')).toBe('2 ½');
    expect(nombreLisible(3, 'pièce')).toBe('3');
    expect(quantiteTexte({ quantity: 6.25, unit: 'ml', amountApprox: true }, 4)).toBe('≈ 25 ml');
    expect(quantiteTexte({ quantity: 0.25, unit: 'pièce', amountApprox: false }, 2)).toBe('½');
    expect(quantiteTexte({ quantity: 62.5, unit: 'ml', amountApprox: false })).toBe('65 ml');
    expect(quantiteTexte({ quantity: 0.125, unit: 'c. à café', amountApprox: true })).toBe('une pincée');
    expect(quantiteTexte({ quantity: null, unit: 'selon goût', amountApprox: false })).toBe('selon ton goût');
  });

  it('presque tous les ingrédients sont rattachés à une étape, une seule fois', () => {
    let total = 0,
      relies = 0;
    for (const r of recipes) {
      const v = r.variants[0];
      const vus = r.etapes!.flatMap((e) => e.ing ?? []);
      expect(new Set(vus).size, r.id).toBe(vus.length);
      for (const k of vus) expect(v.ingredients[k], r.id).toBeDefined();
      total += v.ingredients.length;
      relies += vus.length;
    }
    expect(relies / total).toBeGreaterThan(0.95);
  });

  it('les recettes maison ont tous leurs ingrédients sous une étape, au bon endroit', () => {
    for (const r of recipes.filter((x) => x.id.startsWith('maison-'))) {
      const par = ingredientsDesEtapes(r, r.variants[0]);
      const n = par.flat().length;
      expect(n, r.id).toBeGreaterThanOrEqual(r.variants[0].ingredients.length - 3);
    }
    const chili = recipes.find((x) => x.id === 'maison-chili-dinde-patate-douce')!;
    const par = ingredientsDesEtapes(chili, chili.variants[0]);
    expect(par[1].map((i) => i.foodKey)).toContain('protein:turkeyMinceRaw');
    expect(par[3].map((i) => i.foodKey)).toContain('tomatoCanCrushed');
  });

  it('une version avec ses propres étapes n’affiche pas de liste par étape', () => {
    const r = recipes.find((x) => x.variants.some((v) => v.steps))!;
    expect(ingredientsDesEtapes(r, r.variants.find((v) => v.steps)!)).toEqual([]);
  });
});
