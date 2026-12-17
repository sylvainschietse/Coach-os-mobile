import { describe, expect, it } from 'vitest';

import { classerProgramme, parTheme, sportsPresents } from '@/domain/themes-programmes';

const c = (titre: string, objectif?: string) => classerProgramme({ titre, objectif });

describe('thème et sport des programmes de la bibliothèque', () => {
  it('reconnaît le sport dans le titre', () => {
    expect(c('Coach Os · HYROX Découverte · 10 semaines · 3 séances · Débutant')).toEqual({ sport: 'HYROX', theme: 'hyrox' });
    expect(c('Coach Os · Trail 25 à 40 km-effort · 16 semaines · 3 séances')).toEqual({ sport: 'Trail', theme: 'trail' });
    expect(c('Coach Os · 10 km · 8 semaines · 4 séances · Intermédiaire')).toEqual({ sport: 'Course à pied', theme: 'course' });
    expect(c('Coach Os · Semi-marathon · 12 semaines · 3 séances')).toEqual({ sport: 'Course à pied', theme: 'course' });
    expect(c('Coach Os · Triathlon S (sprint) · 12 semaines · 3 séances').theme).toBe('multisport');
    expect(c('Coach Os · Cyclisme route et gravel · 12 semaines · 3 séances').sport).toBe('Cyclisme');
    expect(c('Coach Os · Prépa ski · 8 semaines · 2 séances · Tous niveaux')).toEqual({ sport: 'Ski', theme: 'prepa' });
    expect(c('Coach Os · Foot · Prépa physique · 8 semaines · 2 séances').sport).toBe('Football');
    expect(c('Coach Os · Concours pompier, police, armée · 12 semaines · 3 séances').theme).toBe('prepa');
    expect(c('Hexfit · Golf junior, stabilité et puissance · 6 semaines · 1 séance').sport).toBe('Golf');
  });

  it('range la santé, le poids du corps, la musculation et les séances seules', () => {
    expect(c('Coach Os · Mal de dos, reprendre confiance · 8 semaines').theme).toBe('sante');
    expect(c('Coach Os · Garder son muscle pendant un traitement amaigrissant · 12 semaines').theme).toBe('sante');
    expect(c('CAL-BASE-2 · Poids du corps · Les bases · 2 séances')).toEqual({ sport: 'Poids du corps', theme: 'poidsDuCorps' });
    expect(c('MOD-SAL-13-4 · Débutant · Prise de muscle · 4 séances')).toEqual({ sport: 'Musculation', theme: 'muscu' });
    expect(c('Hexfit · Triple progression · 12 semaines · 3 séances · Full body').theme).toBe('muscu');
    expect(c('Séance seule · Séance Sylvain 1').theme).toBe('seances');
    expect(c('Programme Azeoo · Emilie Heyrendt').theme).toBe('creations');
  });

  it('groupe dans l’ordre des thèmes et liste les sports présents', () => {
    const l = [{ titre: 'Coach Os · Trail court' }, { titre: 'MOD-SAL-11-1 · Débutant · Remise en forme · 1 séances' }, { titre: 'Coach Os · Prépa ski' }];
    expect(parTheme(l).map((g) => g.theme.cle)).toEqual(['muscu', 'trail', 'prepa']);
    expect(sportsPresents(l)).toEqual(['Musculation', 'Trail', 'Ski']);
  });
});
