import { describe, expect, it } from 'vitest';

import { saisieDepuisCapture } from '../src/domain/capture-balance';

describe('capture de la balance', () => {
  it('remplit le formulaire avec les valeurs Renpho, eau convertie de % en kg', () => {
    const r = saisieDepuisCapture(
      {
        date: '2026-11-30',
        poidsKg: 72.4,
        masseGrassePct: 21.5,
        muscleSquelettiquePct: 48.2,
        graisseViscerale: 8,
        graisseSousCutaneePct: 18.9,
        eauCorporellePct: 54,
        masseOsseuseKg: 2.9,
        proteinesPct: 17.6,
        metabolismeBaseKcal: 1579.6,
        ageMetabolique: 31,
        masseMaigreKg: null,
        remarque: null,
      },
      '2026-11-30',
    );
    expect(r.valeurs).toEqual({
      poidsKg: '72,4',
      masseGrassePct: '21,5',
      muscleSquelettiquePct: '48,2',
      graisseViscerale: '8',
      graisseSousCutaneePct: '18,9',
      eauCorporelleKg: '39,1',
      masseOsseuseKg: '2,9',
      proteinesPct: '17,6',
      metabolismeBaseKcal: '1580',
      ageMetabolique: '31',
    });
    expect(r.date).toBe('2026-11-30');
    expect(r.lues).toBe(10);
  });

  it('laisse vide une valeur impossible, et ignore une date future ou illisible', () => {
    const r = saisieDepuisCapture({ date: '2027-01-02', poidsKg: 720, graisseViscerale: 9 }, '2026-11-30');
    expect(r.valeurs).toEqual({ graisseViscerale: '9' });
    expect(r.date).toBeUndefined();
    expect(saisieDepuisCapture({ date: 'hier', poidsKg: 70 }, '2026-11-30').date).toBeUndefined();
  });

  it('sans poids, l’eau en % ne peut pas être convertie', () => {
    expect(saisieDepuisCapture({ eauCorporellePct: 55 }, '2026-11-30').lues).toBe(0);
  });

  it('l’eau en kg lue directement l’emporte', () => {
    expect(saisieDepuisCapture({ poidsKg: 70, eauCorporellePct: 50, eauCorporelleKg: 38 }, '2026-11-30').valeurs.eauCorporelleKg).toBe('38');
  });
});
