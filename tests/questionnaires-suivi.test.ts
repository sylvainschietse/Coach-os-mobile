import { describe, expect, it } from 'vitest';

import { alertes, avancement, manquantes, modeleQuestionnaire, nettoyer, QUESTIONNAIRES_SUIVI, questionVisible } from '@/domain/questionnaires-suivi';

describe('bibliothèque de questionnaires', () => {
  it('13 questionnaires, identifiants et questions uniques, conditions qui pointent vers une vraie question', () => {
    expect(QUESTIONNAIRES_SUIVI).toHaveLength(13);
    expect(new Set(QUESTIONNAIRES_SUIVI.map((m) => m.id)).size).toBe(13);
    for (const m of QUESTIONNAIRES_SUIVI) {
      const qs = m.sections.flatMap((s) => s.questions);
      expect(new Set(qs.map((q) => q.id)).size, m.id).toBe(qs.length);
      for (const q of qs) {
        if (q.si) expect(qs.some((x) => x.id === q.si!.question), `${m.id}.${q.id}`).toBe(true);
        if (q.type === 'choix' || q.type === 'choixMultiple') expect(q.options?.length, `${m.id}.${q.id}`).toBeGreaterThan(1);
      }
    }
  });

  it('une question conditionnelle n’apparaît, ni ne manque, que si sa condition est remplie', () => {
    const m = modeleQuestionnaire('sante')!;
    const precis = m.sections[0].questions.find((q) => q.id === 'maladiePrecis')!;
    expect(questionVisible(precis, { maladie: 'Non' })).toBe(false);
    expect(questionVisible(precis, { maladie: 'Oui' })).toBe(true);
    expect(manquantes(m.sections[0], {})).toEqual(['maladie', 'traitement', 'operation']);
    expect(nettoyer(m, { maladie: 'Non', maladiePrecis: 'oubli', traitement: ' Non ' })).toEqual({ maladie: 'Non', traitement: 'Non' });
  });

  it('les réponses « Oui » sensibles remontent en points d’attention', () => {
    const m = modeleQuestionnaire('aptitude')!;
    expect(alertes(m, { a1: 'Non', a2: 'Oui' })).toHaveLength(1);
    expect(m.score!({ a1: 'Non', a2: 'Non', a3: 'Non', a4: 'Non', a5: 'Non', a6: 'Non', a7: 'Non' })?.niveau).toBe('bon');
  });

  it('indice de Hooper : la somme des 4 notes, allégée au-dessus de 19', () => {
    const m = modeleQuestionnaire('fatigue')!;
    expect(m.score!({ sommeil: '2', stress: '3', fatigue: '2', courbatures: '3' })).toMatchObject({ valeur: 10, niveau: 'bon' });
    expect(m.score!({ sommeil: '6', stress: '5', fatigue: '6', courbatures: '5' })).toMatchObject({ valeur: 22, niveau: 'surveiller' });
    expect(m.score!({ sommeil: '6' })).toBeUndefined();
  });

  it('l’avancement compte les questions visibles remplies', () => {
    const m = modeleQuestionnaire('fatigue')!;
    expect(avancement(m, { sommeil: '3', stress: '3' })).toBe(0.5);
  });
});

describe('envois automatiques', () => {
  it('décrit chaque fréquence en clair', async () => {
    const { quandLisible, jourValide, REGLES_CONSEILLEES, modeleQuestionnaire } = await import('@/domain/questionnaires-suivi');
    expect(quandLisible({ quand: 'arrivee', jour: 1 })).toBe('À l’arrivée de chaque nouveau client');
    expect(quandLisible({ quand: 'semaine', jour: 7 })).toBe('Chaque semaine, le dimanche');
    expect(quandLisible({ quand: 'quinzaine', jour: 1 })).toBe('Toutes les 2 semaines, le lundi');
    expect(quandLisible({ quand: 'mois', jour: 1 })).toBe('Chaque mois, le 1er');
    expect(jourValide('semaine', 12)).toBe(7);
    expect(jourValide('mois', 31)).toBe(28);
    expect(jourValide('mois', 0)).toBe(1);
    for (const r of REGLES_CONSEILLEES) expect(modeleQuestionnaire(r.modele), r.modele).toBeDefined();
  });
});
