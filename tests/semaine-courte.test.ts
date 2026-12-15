// La semaine proposée réutilise peu de recettes (batch cooking) pour une liste de courses courte, sans perdre les objectifs.
import { describe, expect, it } from 'vitest';

import { blankPreferences, calculate } from '../src/domain/nutrition/calcul';
import { estPlacard, lireFoyer, partDuPlat, portionsFoyer, separerPlacard, texteFoyer, texteListeCourses } from '../src/domain/nutrition/courses';
import { generateWeek, grocery, total } from '../src/domain/nutrition/recettes';

const prefs = { ...blankPreferences(), sexe: 'femme' as const, age: 34, poids: 62, taille: 168, activite: 'moderee' as const, preparation: 60 };

describe('semaine proposée et liste de courses courte', () => {
  it('peu de recettes différentes, jamais deux fois la même le même jour, calories proches', () => {
    const c = calculate(prefs).cible!;
    for (const repas of [3, 4]) {
      const { plan } = generateWeek({ ...prefs, repas }, c, '2026-12-14');
      expect(new Set(plan.flat().map((m) => m.recipeId)).size).toBeLessThanOrEqual(repas === 3 ? 9 : 11);
      for (const jour of plan) expect(new Set(jour.map((m) => m.recipeId)).size).toBe(jour.length);
      for (const jour of plan) expect(Math.abs(total(jour).kcal - c.calories) / c.calories).toBeLessThan(0.15);
      expect(separerPlacard(grocery(plan)).aAcheter.length).toBeLessThan(75);
    }
  });

  it('range épices, huiles et sauces dans le placard, pas les produits frais', () => {
    expect(estPlacard({ label: 'Huile d’olive' })).toBe(true);
    expect(estPlacard({ label: 'Cumin' })).toBe(true);
    expect(estPlacard({ label: 'feuilles de laurier' })).toBe(true);
    expect(estPlacard({ label: 'Poivrons rouges', product: { id: 'pepperRed' } })).toBe(false);
    expect(estPlacard({ label: 'Whey vanille' })).toBe(false);
    expect(estPlacard({ label: 'Poulet cru' })).toBe(false);
  });

  it('le message met le placard à la fin', () => {
    const texte = texteListeCourses(
      [
        { key: 'a', label: 'Huile d’olive', purchase: '1 bouteille' },
        { key: 'b', label: 'Courgettes', purchase: '3 courgettes' },
      ],
      [],
      '2026-12-14',
    );
    expect(texte.split('\n').slice(2)).toEqual(['🥕 *Fruits et légumes*', '☐ Courgettes : *3 courgettes*', '', '🧂 *Placard : à vérifier chez toi*', '☐ Huile d’olive : *1 bouteille*']);
  });

  it('foyer : chaque adulte ajoute une portion par repas, un enfant une demi', () => {
    expect(portionsFoyer({ adultes: 1, enfants: 2 })).toBe(2);
    expect(partDuPlat(1.5, 1)).toBe(60);
    expect(partDuPlat(1, 0)).toBe(100);
    expect(texteFoyer({ adultes: 1, enfants: 0 })).toBe('Pour toi + 1 adulte');
    expect(texteFoyer({ adultes: 0, enfants: 0 })).toBe('Pour toi seul');
    expect(lireFoyer('{"adultes":3,"enfants":-2}')).toEqual({ adultes: 3, enfants: 0 });
    expect(lireFoyer('n’importe quoi')).toEqual({ adultes: 0, enfants: 0 });
  });

  it('foyer : la liste de courses grossit, pas les portions du client', () => {
    const c = calculate(prefs).cible!;
    const { plan } = generateWeek({ ...prefs, repas: 3 }, c, '2026-12-14');
    const seul = grocery(plan),
      deux = grocery(plan, {}, 1);
    const produit = (l: typeof seul) => l.find((i) => i.quantity > 0 && !estPlacard(i))!;
    const a = produit(seul),
      b = deux.find((i) => i.key === a.key)!;
    expect(b.quantity).toBeGreaterThan(a.quantity);
    expect(plan.flat().every((m) => m.portions <= 2.5)).toBe(true);
  });
});
