// Chaque recette a une vraie fiche pas à pas : durées, feu ou four, repères de cuisson et conservation.
import { describe, expect, it } from 'vitest';

import { detailEtape, duree, tempsFiche, texteConservation } from '../src/domain/nutrition/fiche';
import { preparationFor, recipes } from '../src/domain/nutrition/recettes';

const TYPES = ['prep', 'cuisson', 'four', 'repos', 'assemblage'];

describe('fiches recettes pas à pas', () => {
  it('toutes les recettes ont des étapes typées et chronométrées, identiques au texte affiché', () => {
    expect(recipes.filter((r) => !r.id.startsWith('maison-'))).toHaveLength(200);
    for (const r of recipes) {
      expect(r.etapes?.length, r.id).toBeGreaterThanOrEqual(2);
      expect(r.steps, r.id).toEqual(r.etapes!.map((e) => e.t));
      for (const e of r.etapes!) {
        expect(TYPES, r.id).toContain(e.type);
        expect(e.min, r.id).toBeGreaterThanOrEqual(0);
        expect(e.t.length, r.id).toBeGreaterThan(10);
      }
    }
  });

  it('chaque passage au four donne la température', () => {
    for (const r of recipes)
      for (const e of r.etapes!.filter((e) => e.type === 'four' && e.min > 0 && !/gril/i.test(e.t)))
        expect(e.four, `${r.id} : ${e.t}`).toBeGreaterThanOrEqual(140);
  });

  it('la volaille crue a toujours un repère de cuisson à cœur', () => {
    const crue = recipes.filter((r) =>
      r.variants[0].ingredients.some((i) => /chicken|turkey/i.test(i.original) && !/cooked|stock|leftover|roast/i.test(i.original)),
    );
    expect(crue.length).toBeGreaterThan(20);
    for (const r of crue) expect(r.steps.join(' '), r.id).toMatch(/cuite?s? à cœur|cuisson à cœur|74 °C|plus de rose|jus clair/);
  });

  it('chaque recette dit combien de temps elle se garde et comment la réchauffer', () => {
    for (const r of recipes) {
      expect(r.conservation, r.id).toBeDefined();
      expect(r.conservation!.frigo, r.id).toBeGreaterThanOrEqual(0);
      // Plats cuisinés : 3 à 4 jours au frigo au plus (recommandation sanitaire courante).
      expect(r.conservation!.frigo, r.id).toBeLessThanOrEqual(r.meals.includes('plat') ? 4 : 14);
      expect(r.conservation!.rechauffer.length, r.id).toBeGreaterThan(5);
    }
  });

  it('les quantités d’eau se recalculent pour les portions demandées', () => {
    for (const r of recipes) for (const v of r.variants) for (const s of preparationFor(r, v, 3)) expect(s, `${r.id}/${v.id}`).not.toMatch(/\{|\}/);
    const r = recipes.find((x) => x.id === 'tomato-pepper-bean-one-pot')!;
    expect(preparationFor(r, r.variants[0], 3).join(' ')).toContain('100 ml');
  });

  it('une adaptation sans viande ne garde pas les températures à cœur de la viande', () => {
    const r = recipes.find((x) => x.id === 'chicken-tikka')!;
    const vegan = r.variants.find((v) => v.adapted && v.diet !== 'omnivore' && !v.steps);
    if (vegan) expect(preparationFor(r, vegan).join(' ')).not.toMatch(/74 °C|plus de rose/);
  });

  it('textes de temps, de feu et de conservation', () => {
    expect(duree(45)).toBe('45 min');
    expect(duree(90)).toBe('1 h 30');
    expect(duree(120)).toBe('2 h');
    expect(detailEtape({ t: 'x', type: 'cuisson', min: 10, feu: 'moyen' })).toBe('10 min · feu moyen');
    expect(detailEtape({ t: 'x', type: 'four', min: 30, four: 200, actif: false })).toBe('30 min · four 200 °C · sans surveillance');
    expect(
      tempsFiche([
        { t: 'a', type: 'prep', min: 10 },
        { t: 'b', type: 'four', min: 40, actif: false },
      ]),
    ).toEqual({ actif: 10, attente: 40 });
    expect(texteConservation({ frigo: 4, congel: true, rechauffer: 'Réchauffer à couvert.' })).toContain('4 jours au frigo');
  });
});
