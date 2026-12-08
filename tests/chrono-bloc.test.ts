import { describe, expect, it } from 'vitest';

import { compiler, depuisSeance, dureeTotale } from '../src/domain/formats-minuteur';
import { lireMinuteur, resumeMinuteur, type ConfigMinuteur } from '../src/domain/minuteur';

const sansDecompte = { preparationS: 0 as const };

describe('chrono de bloc choisi par le coach (Tabata, EMOM, AMRAP, for time)', () => {
  const emom: ConfigMinuteur = { exercices: 1, travailS: 60, reposS: 0, tours: 12, reposEntreToursS: 0, type: 'emom' };
  const amrap: ConfigMinuteur = { exercices: 1, travailS: 600, reposS: 0, tours: 1, reposEntreToursS: 0, type: 'amrap' };
  const forTime: ConfigMinuteur = { ...amrap, travailS: 1200, type: 'fortime' };

  it('résume le chrono comme le client le lira', () => {
    expect(resumeMinuteur(emom)).toBe('EMOM · 12 min');
    expect(resumeMinuteur({ ...emom, travailS: 90, tours: 8 })).toBe('EMOM · 8 × 90 s');
    expect(resumeMinuteur(amrap)).toBe('AMRAP · 10 min');
    expect(resumeMinuteur(forTime)).toBe('For time · 20 min max');
    expect(resumeMinuteur({ exercices: 8, travailS: 20, reposS: 10, tours: 1, reposEntreToursS: 0, type: 'tabata' })).toBe('Tabata · 8 exercices · 20 s / 10 s');
  });

  it('garde le type en relisant la base, et ignore un type inconnu', () => {
    expect(lireMinuteur(JSON.stringify(emom))).toEqual(emom);
    expect(lireMinuteur({ ...amrap, type: 'inconnu' })).toEqual({ exercices: 1, travailS: 600, reposS: 0, tours: 1, reposEntreToursS: 0 });
  });

  it('lance le bon déroulé dans le minuteur du client', () => {
    expect(depuisSeance(emom).format).toBe('emom');
    expect(dureeTotale(compiler(depuisSeance(emom), sansDecompte))).toBe(720);
    expect(compiler(depuisSeance(emom), sansDecompte)).toHaveLength(12);
    expect(dureeTotale(compiler(depuisSeance(amrap), sansDecompte))).toBe(600);
    const ft = compiler(depuisSeance(forTime), sansDecompte);
    expect(ft).toHaveLength(1);
    expect(ft[0].montant).toBe(true);
    // Sans type : les intervalles d'avant, inchangés.
    const circuit = { exercices: 2, travailS: 40, reposS: 20, tours: 3, reposEntreToursS: 60 };
    expect(depuisSeance(circuit).format).toBe('intervalles');
    expect(depuisSeance(circuit).travailS).toBe(40);
  });
});
