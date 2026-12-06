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
