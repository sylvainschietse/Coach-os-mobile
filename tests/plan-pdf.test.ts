import { describe, expect, it } from 'vitest';

import { joursDuPlan, joursDuPlanCoach, periodeSemaine, planRepasHtml } from '@/domain/nutrition/plan-pdf';
import { recipes, type Plan } from '@/domain/nutrition/recettes';
import type { PlanRepas } from '@/domain/plan-repas';

const oats = recipes.find((r) => r.id === 'overnight-oats')!;

describe('plan de repas en PDF', () => {
  it('écrit la période en toutes lettres', () => {
    expect(periodeSemaine('2026-12-14')).toBe('du lundi 14 décembre au dimanche 20 décembre');
  });

  it('reprend les recettes du client, leurs portions et le total du jour', () => {
    const plan: Plan = [[{ recipeId: oats.id, variantId: 'original', portions: 2, slot: 'breakfast' }], [], [], [], [], [], []];
    const jours = joursDuPlan(plan, '2026-12-14');
    expect(jours).toHaveLength(7);
    expect(jours[0].repas[0]).toMatchObject({ moment: 'Petit déjeuner', titre: oats.name, portions: 2, version: '' });
    expect(jours[0].total.kcal).toBeCloseTo(oats.variants[0].macros.kcal * 2);
    expect(jours[1].repas).toEqual([]);
  });

  it('reprend la semaine du coach telle qu’enregistrée, recettes hors catalogue comprises', () => {
    const m = { kcal: 500, proteines: 30, glucides: 50, lipides: 15 };
    const p: PlanRepas = {
      clientId: 'c',
      semaine: '2026-12-14',
      jours: [[{ id: '1', moment: 'diner', recetteId: 'x', titre: 'Soupe maison', portions: 1, macrosPortion: m, macros: m }], [], [], [], [], [], []],
    };
    const j = joursDuPlanCoach(p);
    expect(j[0].repas[0]).toMatchObject({ moment: 'Dîner', titre: 'Soupe maison', kcal: 500 });
    expect(j[0].total.proteines).toBe(30);
  });

  it('met en page jours, objectif, écart et courses, sans laisser passer de HTML', () => {
    const html = planRepasHtml({
      prenom: 'Léa <script>',
      periode: periodeSemaine('2026-12-14'),
      jours: [{ date: 'lundi 14 décembre', repas: [{ moment: 'Dîner', titre: 'Curry & riz', portions: 1, kcal: 1500, proteines: 90 }], total: { kcal: 1500, proteines: 90, glucides: 150, lipides: 50 } }],
      objectif: { kcal: 2000, proteines: 120, glucides: 220, lipides: 70 },
      courses: [{ libelle: 'Riz basmati', achat: '1 paquet de 500 g' }],
      auteur: 'coach',
    });
    expect(html).toContain('Léa &lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Curry &amp; riz');
    expect(html).toContain('<span class="hors">75 %</span>');
    expect(html).toContain('Riz basmati');
    expect(html).toContain('Plan composé par ton coach');
  });
});
