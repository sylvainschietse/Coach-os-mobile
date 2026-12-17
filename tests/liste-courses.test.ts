import { describe, expect, it } from 'vitest';

import { cocheesValides, lireCochees, rayonDe, texteListeCourses } from '@/domain/nutrition/courses';
import { listeCoursesHtml } from '@/domain/nutrition/courses-pdf';

const items = [
  { key: 'riz', label: 'Riz basmati', purchase: '1 paquet de 500 g' },
  { key: 'oeuf', label: 'Œufs', purchase: '6 pièces' },
  { key: 'tomate', label: 'Tomates', purchase: '4 pièces (≈ 500 g)' },
];

describe('liste de courses', () => {
  it("n'envoie que ce qui reste à acheter", () => {
    const t = texteListeCourses(items, ['oeuf'], '2026-11-30');
    expect(t).toBe(
      '🛒 *Liste de courses · semaine du 30 novembre* (2 articles restants)\n\n🥕 *Fruits et légumes*\n☐ Tomates : *4 pièces (≈ 500 g)*\n\n🥫 *Épicerie*\n☐ Riz basmati : *1 paquet de 500 g*',
    );
  });

  it('envoie toute la liste quand rien ou tout est coché', () => {
    expect(texteListeCourses(items, [], '2026-11-30').split('\n')).toHaveLength(10);
    expect(texteListeCourses(items, ['riz', 'oeuf', 'tomate'], '2026-11-30')).toContain('☐ Œufs : *6 pièces*');
    expect(texteListeCourses(items, ['riz', 'oeuf', 'tomate'], '2026-11-30')).not.toContain('restant');
  });

  it('ajoute la quantité des recettes quand elle diffère de l’achat, et range par rayon', () => {
    const t = texteListeCourses([{ key: 'p', label: 'Pois chiches en conserve', purchase: '2 boîtes', needed: '480 g égouttés' }], [], '2026-11-30');
    expect(t).toContain('☐ Pois chiches en conserve : *2 boîtes* (pour les recettes : 480 g égouttés)');
    expect(rayonDe({ label: 'Œufs' })).toBe('Viandes, poissons et œufs');
    expect(rayonDe({ label: 'Oignons nouveaux' })).toBe('Fruits et légumes');
    expect(rayonDe({ label: 'feuilles de laitue romaine' })).toBe('Fruits et légumes');
    expect(rayonDe({ label: 'Petits pois surgelés' })).toBe('Surgelés');
    expect(rayonDe({ label: 'Thon en conserve' })).toBe('Épicerie');
    expect(rayonDe({ label: 'Yaourt grec 0 %' })).toBe('Frais : crèmerie et tofu');
  });

  it("oublie les articles qui ne sont plus dans la liste", () => {
    expect(cocheesValides(items, ['riz', 'saumon', 'riz'])).toEqual(['riz']);
  });

  it('PDF : une case par article, rayon par rayon, déjà pris barrés', () => {
    const html = listeCoursesHtml({ titre: 'Liste', periode: 'Semaine du 30 nov.', articles: items, cochees: ['oeuf'] });
    expect(html.match(/class="case"/g)).toHaveLength(3);
    expect(html).toContain('<li class="pris">');
    expect(html).toContain('Épicerie');
  });

  it('ignore une valeur enregistrée abîmée', () => {
    expect(lireCochees(null)).toEqual([]);
    expect(lireCochees('{oups')).toEqual([]);
    expect(lireCochees('{"a":1}')).toEqual([]);
    expect(lireCochees('["riz", 3]')).toEqual(['riz']);
  });
});
