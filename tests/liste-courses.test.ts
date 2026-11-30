import { describe, expect, it } from 'vitest';

import { cocheesValides, lireCochees, texteListeCourses } from '@/domain/nutrition/courses';

const items = [
  { key: 'riz', label: 'Riz basmati', purchase: '1 paquet de 500 g' },
  { key: 'oeuf', label: 'Œufs', purchase: '6 pièces' },
  { key: 'tomate', label: 'Tomates', purchase: '4 pièces (≈ 500 g)' },
];

describe('liste de courses', () => {
  it("n'envoie que ce qui reste à acheter", () => {
    const t = texteListeCourses(items, ['oeuf'], '2026-11-30');
    expect(t).toBe('Liste de courses · semaine du 30 novembre (2 articles restants)\n\n- Riz basmati : 1 paquet de 500 g\n- Tomates : 4 pièces (≈ 500 g)');
  });

  it('envoie toute la liste quand rien ou tout est coché', () => {
    expect(texteListeCourses(items, [], '2026-11-30').split('\n')).toHaveLength(5);
    expect(texteListeCourses(items, ['riz', 'oeuf', 'tomate'], '2026-11-30')).toContain('- Œufs : 6 pièces');
    expect(texteListeCourses(items, ['riz', 'oeuf', 'tomate'], '2026-11-30')).not.toContain('restant');
  });

  it("oublie les articles qui ne sont plus dans la liste", () => {
    expect(cocheesValides(items, ['riz', 'saumon', 'riz'])).toEqual(['riz']);
  });

  it('ignore une valeur enregistrée abîmée', () => {
    expect(lireCochees(null)).toEqual([]);
    expect(lireCochees('{oups')).toEqual([]);
    expect(lireCochees('{"a":1}')).toEqual([]);
    expect(lireCochees('["riz", 3]')).toEqual(['riz']);
  });
});
