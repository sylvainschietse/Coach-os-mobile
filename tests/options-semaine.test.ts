// Options de « Ma semaine » : goût du petit-déjeuner et des collations, régimes « sans … » et style de la semaine.
import { describe, expect, it } from 'vitest';

import { blankPreferences, calculate } from '../src/domain/nutrition/calcul';
import { lireOptionsSemaine } from '../src/domain/nutrition/options-semaine';
import { generateWeek, goutDe, recipeOptions, recipes, richeEnFodmap, sansFits, variantOf } from '../src/domain/nutrition/recettes';

const prefs = { ...blankPreferences(), sexe: 'femme' as const, age: 34, poids: 62, taille: 168, activite: 'moderee' as const, preparation: 60 };
const cible = calculate(prefs).cible!;
const recette = (id: string) => recipes.find((r) => r.id === id)!;
const du = (plan: ReturnType<typeof generateWeek>['plan'], slot: string) => plan.flatMap((j) => j.filter((m) => m.slot === slot));

describe('options de la semaine', () => {
  it('les anciens profils gardent leur comportement', () => {
    const p = blankPreferences();
    expect([p.petitDej, p.collation, p.style, p.sans]).toEqual(['les2', 'les2', 'economique', []]);
  });

  it('petit-déjeuner et collation salés ou sucrés', () => {
    expect(goutDe(recette('overnight-oats'))).toBe('sucre');
    expect(goutDe(recette('healthy-shakshuka'))).toBe('sale');
    expect(goutDe(recette('classic-guacamole'))).toBe('sale');
    expect(goutDe(recette('energy-bites'))).toBe('sucre');
    const { plan } = generateWeek({ ...prefs, repas: 4, petitDej: 'sale', collation: 'sucre' }, cible, '2026-12-14');
    expect(du(plan, 'breakfast').every((m) => goutDe(recette(m.recipeId)) === 'sale')).toBe(true);
    expect(du(plan, 'snack').every((m) => goutDe(recette(m.recipeId)) === 'sucre')).toBe(true);
    const sucre = generateWeek({ ...prefs, petitDej: 'sucre' }, cible, '2026-12-14').plan;
    expect(du(sucre, 'breakfast').every((m) => goutDe(recette(m.recipeId)) === 'sucre')).toBe(true);
  });

  it('régimes « sans … » repérés dans les allergènes et les ingrédients', () => {
    const avoine = recipeOptions(recette('overnight-oats'))[0];
    expect(sansFits(avoine, ['gluten'])).toBe(false);
    expect(sansFits(recipeOptions(recette('healthy-shakshuka'))[0], ['arachide'])).toBe(true);
    // Ail, oignon, pain, lait de vache : riches en FODMAP.
    expect(richeEnFodmap(recipeOptions(recette('smoky-beans-toast'))[0])).toBe(true);
    const { plan } = generateWeek({ ...prefs, sans: ['gluten', 'lactose'] }, cible, '2026-12-14');
    for (const m of plan.flat()) expect(sansFits(variantOf(m)!, ['gluten', 'lactose'])).toBe(true);
    const fodmap = generateWeek({ ...prefs, sans: ['fodmap'] }, cible, '2026-12-14').plan;
    for (const m of fodmap.flat()) expect(richeEnFodmap(variantOf(m)!)).toBe(false);
  });

  it('varié : beaucoup plus de recettes différentes que la semaine économique', () => {
    const distinctes = (style: 'varie' | 'economique') => {
      const { plan } = generateWeek({ ...prefs, style }, cible, '2026-12-14');
      return new Set([...du(plan, 'lunch'), ...du(plan, 'dinner')].map((m) => m.recipeId)).size;
    };
    expect(distinctes('varie')).toBeGreaterThanOrEqual(9);
    expect(distinctes('economique')).toBeLessThanOrEqual(5);
  });

  it('anti-gaspi : le déjeuner reprend le dîner de la veille', () => {
    const { plan, note } = generateWeek({ ...prefs, style: 'antigaspi' }, cible, '2026-12-14');
    for (let d = 1; d < 7; d++) expect(plan[d].find((m) => m.slot === 'lunch')!.recipeId).toBe(plan[d - 1].find((m) => m.slot === 'dinner')!.recipeId);
    expect(new Set(du(plan, 'dinner').map((m) => m.recipeId)).size).toBeGreaterThanOrEqual(6);
    for (const jour of plan) expect(new Set(jour.map((m) => m.recipeId)).size).toBe(jour.length);
    expect(note).toContain('anti-gaspi');
  });
});

describe('options gardées sur le téléphone', () => {
  it('relit les choix valides et ignore le reste', () => {
    expect(lireOptionsSemaine(null)).toEqual({ petitDej: 'les2', collation: 'les2', style: 'economique' });
    expect(lireOptionsSemaine('{"petitDej":"sale","style":"antigaspi","collation":"x"}')).toEqual({ petitDej: 'sale', collation: 'les2', style: 'antigaspi' });
    expect(lireOptionsSemaine('pas du json', { style: 'varie' })).toEqual({ petitDej: 'les2', collation: 'les2', style: 'varie' });
  });
});
