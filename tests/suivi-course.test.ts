import { describe, expect, it } from 'vitest';

import type { Activite } from '@/domain/activites';
import type { RealisationLue } from '@/domain/entrainement-etat';
import {
  alertesSortieLongue,
  allureDeSerie,
  chronosPrometteurs,
  comparerAllure,
  lireDuree,
  lundiDe,
  sortieMontreDuJour,
  sortiesCourse,
  volumeParSemaine,
  type SortieCourse,
} from '@/domain/suivi-course';

const montre = (debut: string, dureeS: number, distanceM?: number, sport: Activite['sport'] = 'course'): Activite =>
  ({ id: debut, clientId: 'c', importeeLe: debut, source: 'health_connect', idExterne: debut, sport, titre: '', debut, dureeS, distanceM }) as Activite;
const seance = (fin: string, series: { duree?: number; distance?: number; nom?: string }[]): RealisationLue =>
  ({
    id: fin,
    seanceId: 's',
    clientId: 'c',
    debut: fin,
    fin,
    seanceTitre: 'Sortie longue',
    noms: Object.fromEntries(series.map((s, i) => [`l${i}`, s.nom ?? 'Course à pied'])),
    series: series.map((s, i) => ({ id: `${i}`, ligneId: `l${i}`, exerciceId: 'e', index: 0, valeurs: { duree: s.duree, distance: s.distance }, suggestion: {} })),
  }) as RealisationLue;
const sortie = (jour: string, dureeS: number, distanceM?: number): SortieCourse => ({ jour, dureeS, distanceM, source: 'montre', titre: 'Course' });

describe('saisie d’une course', () => {
  it('lit « 45:00 », « 1:05:30 » ou des secondes', () => {
    expect(lireDuree('45:00')).toBe(2700);
    expect(lireDuree('1:05:30')).toBe(3930);
    expect(lireDuree('90')).toBe(90);
    expect(lireDuree('45:75')).toBeNull();
    expect(lireDuree('abc')).toBeNull();
  });

  it('calcule l’allure réelle et ignore une saisie absurde', () => {
    expect(allureDeSerie(2700, 6000)).toBe(450);
    expect(allureDeSerie(45, 6000)).toBeNull();
    expect(allureDeSerie(2700, undefined)).toBeNull();
  });

  it('compare à la cible du coach avec 5 s de marge', () => {
    const cible = { rapide: 380, lent: 405 };
    expect(comparerAllure(370, cible)).toBe('trop-vite');
    expect(comparerAllure(378, cible)).toBe('dans-la-cible');
    expect(comparerAllure(420, cible)).toBe('trop-lent');
  });
});

describe('sorties de course', () => {
  it('rassemble séances notées et montre, sans compter deux fois le même jour', () => {
    const s = sortiesCourse(
      [
        seance('2026-12-01T18:00:00Z', [{ duree: 2400, distance: 5000 }, { duree: 600, nom: 'Hip thrust — barre' }]),
        seance('2026-12-03T18:00:00Z', [{ duree: 1800, distance: 4000 }]),
      ],
      [montre('2026-12-03T17:00:00Z', 1900, 4100), montre('2026-12-04T17:00:00Z', 3000, 8000, 'velo')],
    );
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ jour: '2026-12-03', source: 'montre', dureeS: 1900 });
    expect(s[1]).toMatchObject({ jour: '2026-12-01', source: 'seance', dureeS: 2400, distanceM: 5000 });
  });

  it('additionne les minutes par semaine, du lundi au dimanche', () => {
    expect(lundiDe('2026-12-06')).toBe('2026-11-30');
    const v = volumeParSemaine([sortie('2026-12-06', 3600, 8000), sortie('2026-12-01', 1800, 4000), sortie('2026-11-25', 2400)], '2026-12-06', 3);
    expect(v.map((w) => w.lundi)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30']);
    expect(v[2]).toMatchObject({ minutes: 90, km: 12, sorties: 2 });
    expect(v[1]).toMatchObject({ minutes: 40, km: 0, sorties: 1 });
  });

  it('alerte quand une sortie dépasse de plus de 10 % la plus longue des 30 jours d’avant', () => {
    const avant = [sortie('2026-11-20', 4000, 10000), sortie('2026-11-27', 4200, 10500)];
    const a = alertesSortieLongue([sortie('2026-12-05', 5000, 12500), ...avant], '2026-12-06');
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ mesure: 'km', avant: 10.5, hausse: 19 });
    expect(alertesSortieLongue([sortie('2026-12-05', 4400, 11400), ...avant], '2026-12-06')).toHaveLength(0);
    // Sans distance partout, la durée sert de mesure.
    expect(alertesSortieLongue([sortie('2026-12-05', 6000), sortie('2026-11-28', 4800)], '2026-12-06')[0]).toMatchObject({ mesure: 'min', hausse: 25 });
  });

  it('repère un chrono plus rapide que la VMA actuelle, pas une sortie facile', () => {
    const c = chronosPrometteurs([sortie('2026-12-05', 3720, 10000), sortie('2026-12-03', 4500, 9000), sortie('2026-12-01', 900, 2500)], 10.5, '2026-11-01', '2026-12-06');
    expect(c).toHaveLength(1);
    expect(c[0].sortie.jour).toBe('2026-12-05');
    expect(c[0].vma).toBeGreaterThan(10.7);
    expect(c[0].allure).toBe('6:12');
    // Un chrono plus ancien que la VMA mesurée ne compte pas.
    expect(chronosPrometteurs([sortie('2026-12-05', 3720, 10000)], 10.5, '2026-12-05', '2026-12-06')).toHaveLength(0);
  });

  it('trouve la sortie de la montre du jour', () => {
    const l = [montre('2026-12-06T07:00:00Z', 1800, 4000), montre('2026-12-06T17:00:00Z', 3000, 7000), montre('2026-12-05T07:00:00Z', 4000, 9000)];
    expect(sortieMontreDuJour(l, '2026-12-06')?.dureeS).toBe(3000);
    expect(sortieMontreDuJour(l, '2026-12-07')).toBeUndefined();
  });
});
