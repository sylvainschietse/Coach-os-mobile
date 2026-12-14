// Les 6 menus batch cooking : quantités justes, déroulé faisable par une seule personne, conservation sûre.
import { describe, expect, it } from 'vitest';

import { MENUS_BATCH, heure, planDuMenu, rangement, seanceBatch } from '../src/domain/nutrition/batch';
import { grocery, recipes } from '../src/domain/nutrition/recettes';

const recette = (id: string) => recipes.find((r) => r.id === id)!;

describe('menus batch cooking', () => {
  it('6 menus, recettes existantes, juste assez de portions pour les repas annoncés', () => {
    expect(MENUS_BATCH).toHaveLength(6);
    expect(new Set(MENUS_BATCH.map((m) => m.id)).size).toBe(6);
    for (const m of MENUS_BATCH) {
      expect(m.nom).toMatch(/^Batch cooking/);
      for (const x of m.recettes) expect(recette(x.id), x.id).toBeDefined();
      expect(
        m.recettes.reduce((s, x) => s + x.portions, 0),
        m.id,
      ).toBe(m.personnes * m.repasParJour * m.jours);
    }
  });

  it('le régime annoncé est respecté', () => {
    for (const m of MENUS_BATCH.filter((m) => m.regime !== 'omnivore'))
      for (const x of m.recettes) {
        const v = recette(x.id).variants[0];
        expect(
          v.ingredients.some((i) => i.animal === 'meat'),
          `${m.id}/${x.id}`,
        ).toBe(false);
        if (m.regime === 'vegan')
          expect(
            v.ingredients.some((i) => i.animal),
            `${m.id}/${x.id}`,
          ).toBe(false);
      }
  });

  it('conservation sûre : au-delà de sa durée au frigo, une portion va au congélateur, et seulement si le plat se congèle', () => {
    for (const m of MENUS_BATCH) {
      const plan = rangement(m);
      expect(
        plan.reduce((s, x) => s + x.portions, 0),
        m.id,
      ).toBe(m.personnes * m.repasParJour * m.jours);
      for (const x of plan) {
        const r = recipes.find((r) => r.name === x.recette)!;
        if (x.ou === 'frigo') expect(x.jour, `${m.id} ${x.recette}`).toBeLessThanOrEqual(r.conservation!.frigo);
        else expect(r.conservation!.congel, `${m.id} ${x.recette}`).toBe(true);
      }
      for (let j = 1; j <= m.jours; j++) expect(plan.filter((x) => x.jour === j).reduce((s, x) => s + x.portions, 0)).toBe(m.personnes * m.repasParJour);
    }
  });

  it('déroulé : toutes les étapes dans l’ordre, jamais deux tâches actives en même temps, pas plus de 4 feux, un seul four à la fois', () => {
    for (const m of MENUS_BATCH) {
      const s = seanceBatch(m);
      expect(s.conflitsFour, m.id).toEqual([]);
      for (const x of m.recettes) {
        const r = recette(x.id);
        const siens = s.moments.filter((mo) => mo.recette === r.name);
        expect(siens.length, `${m.id}/${x.id}`).toBe(r.etapes!.length);
        for (let i = 1; i < siens.length; i++) expect(siens[i].debut).toBeGreaterThanOrEqual(siens[i - 1].debut);
      }
      const actifs = s.moments.filter((mo) => !mo.attente).sort((a, b) => a.debut - b.debut);
      for (let i = 1; i < actifs.length; i++)
        expect(actifs[i].debut, `${m.id} ${actifs[i].texte}`).toBeGreaterThanOrEqual(actifs[i - 1].debut + actifs[i - 1].min);
      const feux = s.moments.filter((mo) => mo.detail.includes('feu '));
      for (const f of feux) expect(feux.filter((g) => g.debut <= f.debut && f.debut < g.debut + g.min).length, m.id).toBeLessThanOrEqual(4);
      expect(s.dureeTotale, m.id).toBeLessThanOrEqual(m.id === 'batch-express' ? 90 : 210);
      expect(s.aCouper.length, m.id).toBeGreaterThan(3);
      expect(s.aCouper.map((a) => a.libelle).join(' '), m.id).not.toMatch(/conserve|Bœuf|Poulet|Parmesan/);
    }
  });

  it('la liste de courses du menu se calcule comme celle de la semaine', () => {
    for (const m of MENUS_BATCH) expect(grocery(planDuMenu(m)).length, m.id).toBeGreaterThan(8);
    expect(heure(75)).toBe('1:15');
  });
});

describe('ma séance batch cooking à partir de ma semaine', () => {
  it('regroupe les plats, compte le foyer, range frigo puis congélateur, et laisse de côté ce qui ne se garde pas', async () => {
    const { seanceDeLaSemaine } = await import('../src/domain/nutrition/batch');
    const repas = (id: string, slot: 'lunch' | 'dinner' | 'breakfast' = 'dinner') => ({
      recipeId: id,
      variantId: recette(id).variants[0].id,
      portions: 1,
      slot,
    });
    const plan = [
      [repas('overnight-oats', 'breakfast'), repas('chunky-chilli')],
      [repas('chunky-chilli')],
      [repas('chicken-korma')],
      [repas('chicken-korma')],
      [repas('chunky-chilli')],
      [repas('cod-cucumber-avocado-mango-salsa-salad')],
      [],
    ];
    const { seance, plats, auMoment } = seanceDeLaSemaine(plan, 1);
    expect(plats).toBe(2);
    expect(seance!.rangement.reduce((s, x) => s + x.portions, 0)).toBe(10);
    expect(seance!.rangement.find((x) => x.jour === 5)!.ou).toBe('congelateur');
    expect(seance!.rangement.find((x) => x.jour === 1)!.ou).toBe('frigo');
    expect(auMoment).toEqual([expect.objectContaining({ jour: 6, raison: 'se mange le jour même' })]);
    expect(seance!.moments.some((m) => /petit|Overnight/i.test(m.recette || ''))).toBe(false);
    expect(seanceDeLaSemaine([[], [repas('overnight-oats', 'breakfast')]]).seance).toBeNull();
  });
});
