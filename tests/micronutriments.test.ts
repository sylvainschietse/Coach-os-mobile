import { describe, expect, it } from 'vitest';

import table from '@/data/nutrition/micronutriments.json';
import ciqual from '@/data/nutrition/ciqual.json';
import { bilanMicros, partDetaillee, pointsASurveiller, repere, totalMicros, type TableMicros } from '@/domain/nutrition/micronutriments';
import type { Entry } from '@/domain/nutrition/personnel';

const t = table as unknown as TableMicros;

const ligne = (reference: string, amount: number, extra: Partial<Entry['food']> = {}): Entry => ({
  id: `${reference}-${amount}`,
  amount,
  meal: 'Déjeuner',
  food: { name: reference, barcode: '', source: 'ciqual', reference, note: '', basis: 'g', kcal: 100, protein: 0, carbs: 0, fat: 0, ...extra },
});

describe('micronutriments', () => {
  it('a une ligne pour chaque aliment Ciqual de l’app, dans l’ordre des colonnes', () => {
    expect(Object.keys(t.aliments)).toHaveLength(ciqual.foods.length);
    expect(t.colonnes).toEqual(['fibres', 'sucres', 'ags', 'sel', 'calcium', 'fer', 'magnesium', 'potassium', 'zinc', 'vitD', 'vitC', 'b9', 'b12']);
    for (const v of Object.values(t.aliments)) expect(v).toHaveLength(t.colonnes.length);
  });

  it('additionne au prorata des grammes et garde l’inconnu à part', () => {
    const fake: TableMicros = { colonnes: ['fibres', 'calcium'], aliments: { a: [10, 200], b: [null, 50] } };
    const tot = totalMicros([ligne('a', 150), ligne('b', 200)], fake);
    expect(tot.valeurs.fibres).toBe(15);
    expect(tot.valeurs.calcium).toBe(400);
    expect(tot.inconnus.fibres).toBe(1);
    expect(tot.inconnus.calcium).toBe(0);
  });

  it('ne détaille pas un produit scanné ni une portion, et le dit', () => {
    const fake: TableMicros = { colonnes: ['fibres'], aliments: { a: [10] } };
    const tot = totalMicros(
      [ligne('a', 100), ligne('3017620422003', 50, { source: 'off', name: 'Pâte à tartiner' }), ligne('a', 1, { basis: 'portion', name: 'Recette' })],
      fake,
    );
    expect(tot.valeurs.fibres).toBe(10);
    expect(tot.nonDetailles).toEqual(['Pâte à tartiner', 'Recette']);
    expect(partDetaillee(tot)).toBe(100 / (100 + 50 + 100) * 100);
  });

  it('compare aux repères selon le sexe et signale le manque et le trop', () => {
    expect(repere('magnesium', 'homme', 2000)).toBe(420);
    expect(repere('magnesium', 'femme', 2000)).toBe(360);
    // 12 % de 2 000 kcal = 240 kcal de graisses saturées, soit 26,7 g.
    expect(repere('ags', 'femme', 2000)).toBe(26.7);
    const fake: TableMicros = { colonnes: ['fibres', 'sel'], aliments: { a: [10, 4] } };
    const lignes = bilanMicros(totalMicros([ligne('a', 150)], fake), 'femme', 2000);
    const fibres = lignes.find((l) => l.cle === 'fibres')!;
    const sel = lignes.find((l) => l.cle === 'sel')!;
    expect(fibres).toMatchObject({ valeur: 15, pourcentage: 50, statut: 'bas' });
    expect(sel).toMatchObject({ valeur: 6, pourcentage: 120, statut: 'haut' });
    expect(pointsASurveiller(lignes)[0]).toBe('Sel : au-dessus du plafond (120 %)');
    const incomplet = bilanMicros(totalMicros([ligne('b', 100)], { colonnes: ['fibres', 'calcium'], aliments: { b: [null, 50] } }), 'femme', 2000);
    expect(pointsASurveiller(incomplet, 20)).toContain('Fibres : au moins 0 % du repère (valeur incomplète)');
    const points = pointsASurveiller(incomplet, 20);
    expect(points).toContain('Calcium : 5 % du repère');
    expect(points.at(-1)).toMatch(/valeur incomplète/);
  });

  it('lit de vraies valeurs Ciqual (lentilles vertes cuites)', () => {
    const lentilles = ciqual.foods.find((f) => /^Lentille verte, bouillie/.test(f.name));
    expect(lentilles).toBeDefined();
    const tot = totalMicros([ligne(lentilles!.code, 200)], t);
    expect(tot.valeurs.fibres).toBeGreaterThan(10);
    expect(tot.valeurs.fer).toBeGreaterThan(3);
  });
});
