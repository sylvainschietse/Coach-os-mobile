// Guide « Nutrition sportive végétale » : ses 15 recettes dans la banque, la vente dans les offres et les droits de lecture.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { corpsBrevoGuide, mailGuide, peutLireGuide } from '../supabase/functions/_shared/guide-vegetal';
import { recipes } from '../src/domain/nutrition/recettes';
import { contenuOffre, lireOffre, MODELES, OFFRE_GUIDE } from '../src/domain/offres';

const racine = join(__dirname, '..');
const guide = recipes.filter((r) => r.id.startsWith('maison-guide-'));

describe('recettes du guide', () => {
  it('les 15 recettes sont dans la banque, 100 % végétales, avec la page du guide', () => {
    expect(guide).toHaveLength(15);
    for (const r of guide) {
      expect(r.variants[0].diet, r.id).toBe('vegan');
      expect(r.guidePage, r.id).toBeGreaterThanOrEqual(102);
      expect(r.sourceName).toBe('Guide Nutrition sportive végétale');
    }
  });

  it('les macros sont celles publiées dans le guide', () => {
    const m = (id: string) => recipes.find((r) => r.id === id)!.variants[0].macros;
    expect(m('maison-guide-overnight-oats-cacao-banane')).toEqual({ kcal: 565, protein: 40, carbs: 52, fat: 19 });
    expect(m('maison-guide-chili-sin-carne')).toEqual({ kcal: 625, protein: 35, carbs: 94, fat: 7 });
    expect(m('maison-guide-gateaux-riz-effort')).toEqual({ kcal: 160, protein: 2, carbs: 32, fat: 2 });
  });

  it('chaque recette garde l’astuce et l’option végétarienne du guide', () => {
    for (const r of guide) expect(r.variants[0].notes.length, r.id).toBe(2);
  });

  it('chaque recette a sa photo, rangée par identifiant et par titre', () => {
    const photos = readFileSync(join(racine, 'src/data/nutrition/photos-recettes.ts'), 'utf8');
    for (const r of guide) {
      expect(photos).toContain(`'${r.id}': require('../../../assets/images/recettes/${r.id}.webp')`);
      expect(photos).toContain(`"${r.name}": '${r.id}'`);
      expect(existsSync(join(racine, `assets/images/recettes/${r.id}.webp`)), r.id).toBe(true);
    }
  });

  it('les titres ne doublonnent pas une recette déjà présente', () => {
    const noms = recipes.map((r) => r.name);
    expect(new Set(noms).size).toBe(noms.length);
  });
});

describe('vente du guide dans les offres', () => {
  const saisie = (o: typeof OFFRE_GUIDE) => ({ ...o, prix: String(o.prix) });

  it('une offre en une fois peut ne contenir que le guide', () => {
    const lu = lireOffre(saisie(OFFRE_GUIDE));
    expect(typeof lu).toBe('object');
    expect(lu).toMatchObject({ periodicite: 'unique', seances: 0, guide: true, accesAppli: false });
  });

  it('sans le guide, un paiement en une fois demande toujours une séance', () => {
    expect(lireOffre(saisie({ ...OFFRE_GUIDE, guide: false }))).toBe('Un paiement en une fois doit contenir au moins une séance ou le guide.');
  });

  it('le guide apparaît dans le contenu de l’offre, et pas dans les autres', () => {
    expect(contenuOffre(OFFRE_GUIDE)).toEqual(['Guide Nutrition sportive végétale (PDF, 155 pages, 15 recettes)']);
    expect(contenuOffre(MODELES.en_ligne.base).some((l) => l.startsWith('Guide'))).toBe(false);
    expect(contenuOffre({ ...MODELES.en_ligne.base, guide: true })).toContain('Guide Nutrition sportive végétale (PDF, 155 pages, 15 recettes)');
  });
});

describe('droits et e-mail du guide', () => {
  it('le coach le lit toujours, le client seulement s’il l’a', () => {
    expect(peutLireGuide({ coach: true })).toBe(true);
    expect(peutLireGuide({ coach: false, client: { guide_vegetal: true } })).toBe(true);
    expect(peutLireGuide({ coach: false, client: { guide_vegetal: false } })).toBe(false);
    expect(peutLireGuide({ coach: false, client: null })).toBe(false);
  });

  it('l’e-mail donne le lien, échappe le HTML et nomme le coach', () => {
    const m = mailGuide('Léa <b>', 'Sylvain', 'https://x.supabase.co/storage/v1/object/sign/guides/n.pdf?token=a&b=1');
    expect(m.sujet).toBe('Ton guide Nutrition sportive végétale');
    expect(m.html).toContain('Bonjour Léa &lt;b&gt;,');
    expect(m.html).toContain('href="https://x.supabase.co/storage/v1/object/sign/guides/n.pdf?token=a&amp;b=1"');
    expect(m.texte).toContain('https://x.supabase.co/storage/v1/object/sign/guides/n.pdf?token=a&b=1');
    expect(m.texte).toContain('Réponds à Sylvain.');
    const c = corpsBrevoGuide({ email: 'contact@coachgo.fr', nom: 'CoachGo' }, { email: 'lea@exemple.fr', prenom: 'Léa' }, m);
    expect(c.to).toEqual([{ email: 'lea@exemple.fr', name: 'Léa' }]);
    expect(c.tags).toEqual(['guide-vegetal']);
  });

  it('le PDF n’est ni dans l’appli ni dans la version web', () => {
    expect(existsSync(join(racine, 'assets/guide-vegetal.pdf'))).toBe(false);
    expect(existsSync(join(racine, 'public/guide-vegetal.pdf'))).toBe(false);
  });
});
