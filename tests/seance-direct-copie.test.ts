// Séance faite à deux : le coach copie la séance enregistrée d'un client pour un autre, et tape les charges du second.
import { describe, expect, it } from 'vitest';

import type { RealisationLue } from '../src/domain/entrainement-etat';
import { construireEnvoi, depuisRealisation, horaires, saisir, seriesSansCharge } from '../src/domain/seance-direct';
import type { Exercice } from '../src/domain/types';

let n = 0;
const id = () => `id-${++n}`;
const squat: Exercice = { id: 'ex-squat', nom: 'Squat', mesures: ['charge', 'repetitions'] };
const pompes: Exercice = { id: 'ex-pompes', nom: 'Pompes', mesures: ['repetitions'] };
const gainage: Exercice = { id: 'ex-gainage', nom: 'Gainage', mesures: ['duree'] };

const serie = (i: number, ligneId: string, exerciceId: string, valeurs: Record<string, number>, reposS?: number) => ({
  id: `${ligneId}-${i}`,
  ligneId,
  exerciceId,
  index: i,
  valeurs,
  suggestion: {},
  reposS,
});

// Jean-Yves : squat et pompes en biset (ajoutés en direct), puis gainage. Séries stockées dans le désordre.
const jeanYves: RealisationLue = {
  id: 'r-jy',
  clientId: 'jean-yves',
  seanceId: 'seance-direct-jy',
  debut: '2026-12-29T09:00:00Z',
  fin: '2026-12-29T10:05:00Z',
  seanceTitre: 'Séance en direct · 29 décembre',
  noms: { l1: 'Squat', l2: 'Pompes', l3: 'Gainage' },
  series: [
    serie(1, 'l1', 'ex-squat', { charge: 62.5, repetitions: 8 }, 90),
    serie(0, 'l3', 'ex-gainage', { duree: 45 }),
    serie(0, 'l1', 'ex-squat', { charge: 60, repetitions: 10 }),
    serie(0, 'l2', 'ex-pompes', { repetitions: 15 }),
    serie(1, 'l2', 'ex-pompes', { repetitions: 12 }),
  ],
};
const seanceSource = {
  blocs: [
    {
      id: 'b',
      titre: 'Séance en direct',
      lignes: [
        { id: 'l1', exercice: squat, series: 2, groupe: { id: 'g1', format: 'Biset' as const } },
        { id: 'l2', exercice: pompes, series: 2, groupe: { id: 'g1', format: 'Biset' as const } },
        { id: 'l3', exercice: gainage, series: 1 },
      ],
    },
  ],
};

describe('copier la séance d’un autre client', () => {
  const copie = depuisRealisation('nathalie', jeanYves, id, { prenomSource: 'Jean-Yves', catalogue: [squat, pompes, gainage], seanceSource, cycleId: 'cycle-nat' });

  it('reprend les exercices dans l’ordre, avec le biset, pour l’autre client', () => {
    expect(copie.clientId).toBe('nathalie');
    expect(copie.cycleId).toBe('cycle-nat');
    expect(copie.seanceId).toBeUndefined();
    expect(copie.exercices.map((e) => e.exercice.nom)).toEqual(['Squat', 'Pompes', 'Gainage']);
    const [a, b, c] = copie.exercices;
    expect(a.groupe?.format).toBe('Biset');
    expect(b.groupe?.id).toBe(a.groupe?.id);
    expect(a.groupe?.id).not.toBe('g1');
    expect(c.groupe).toBeUndefined();
    // Nouveaux identifiants, rien de partagé avec la séance de Jean-Yves.
    expect(copie.exercices.every((e) => !['l1', 'l2', 'l3'].includes(e.ligneId) && !e.prevu)).toBe(true);
  });

  it('garde répétitions, durées et repos, laisse les charges vides avec celles de l’autre en repère', () => {
    const [sq, po, ga] = copie.exercices;
    expect(sq.series.map((x) => x.valeurs)).toEqual([{ repetitions: '10' }, { repetitions: '8' }]);
    expect(sq.series[1].reposS).toBe(90);
    expect(sq.reference).toBe('Jean-Yves : 2 séries · 8 à 10 reps · 60 à 62,5 kg');
    expect(sq.chargeAttendue).toBe(true);
    expect(po.series.map((x) => x.valeurs)).toEqual([{ repetitions: '15' }, { repetitions: '12' }]);
    expect(po.chargeAttendue).toBeUndefined();
    expect(ga.series[0].valeurs).toEqual({ duree: '45' });
    expect(copie.exercices.flatMap((e) => e.series).every((x) => !x.faite)).toBe(true);
  });

  it('même jour et mêmes heures que la séance d’origine', () => {
    expect(copie.jour).toBe('2026-12-29');
    expect(horaires(copie, Date.parse('2026-12-29T15:00:00Z'), 60, Date.parse('2026-12-29T11:00:00Z'))).toEqual({
      debut: Date.parse('2026-12-29T09:00:00Z'),
      fin: Date.parse('2026-12-29T10:05:00Z'),
    });
  });

  it('signale les séries sans charge, puis envoie celles tapées pour l’autre client', () => {
    expect(seriesSansCharge(copie)).toBe(2);
    const [sq] = copie.exercices;
    let s = saisir(copie, sq.ligneId, sq.series[0].id, 'charge', '40');
    s = saisir(s, sq.ligneId, sq.series[1].id, 'charge', '42,5');
    expect(seriesSansCharge(s)).toBe(0);
    const envoi = construireEnvoi(s, { id: 'r-nat', fin: Date.parse(jeanYves.fin), seanceDirecteId: 'sd', blocId: 'bl' });
    expect(envoi.clientId).toBe('nathalie');
    expect(envoi.seanceId).toBeUndefined();
    expect(envoi.exercices[0].series.map((x) => x.valeurs)).toEqual([
      { charge: 40, repetitions: 10 },
      { charge: 42.5, repetitions: 8 },
    ]);
    expect(envoi.exercices[0].groupe?.format).toBe('Biset');
    expect(envoi.exercices).toHaveLength(3);
  });

  it('sans la séance d’origine ni le catalogue : ordre d’arrivée et cases déduites des valeurs', () => {
    const c = depuisRealisation('nathalie', jeanYves, id, { prenomSource: 'Jean-Yves' });
    expect(c.exercices.map((e) => e.exercice.nom)).toEqual(['Squat', 'Gainage', 'Pompes']);
    expect(c.exercices[0].exercice.mesures).toEqual(['charge', 'repetitions']);
    expect(c.exercices[1].exercice.mesures).toEqual(['duree']);
  });
});
