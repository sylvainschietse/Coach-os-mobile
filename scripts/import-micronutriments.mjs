// Vitamines, minéraux, fibres, sucres, AG saturés et sel de la table Ciqual 2025 (Anses, Licence Ouverte Etalab 2.0)
// → src/data/nutrition/micronutriments.json, rangé par code Ciqual, à côté de src/data/nutrition/ciqual.json.
//
// Entrée : la table Ciqual 2025 complète au format JSON (un objet par aliment : alim_code, composition{ libellé : { valeur } }).
// Avant d'écrire, le script vérifie que l'énergie, les protéines, les glucides et les lipides de ce fichier sont
// exactement ceux déjà embarqués dans l'app (ciqual.json) : sinon ce n'est pas la même table, et il s'arrête.
//
// Valeurs : « - » (non mesuré) → null, affiché comme inconnu ; « traces » et « < x » (sous le seuil de mesure) → 0.
// Usage : node scripts/import-micronutriments.mjs <ciqual_2025_complete.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , fichier] = process.argv;
if (!fichier) throw new Error('Indique le fichier JSON de la table Ciqual 2025 complète.');
const racine = join(import.meta.dirname, '..');

/** L'ordre compte : c'est celui des valeurs de chaque aliment dans le fichier produit. */
const COLONNES = [
  ['fibres', 'Fibres alimentaires (g/100 g)'],
  ['sucres', 'Sucres (g/100 g)'],
  ['ags', 'AG saturés (g/100 g)'],
  ['sel', 'Sel chlorure de sodium (g/100 g)'],
  ['calcium', 'Calcium (mg/100 g)'],
  ['fer', 'Fer (mg/100 g)'],
  ['magnesium', 'Magnésium (mg/100 g)'],
  ['potassium', 'Potassium (mg/100 g)'],
  ['zinc', 'Zinc (mg/100 g)'],
  ['vitD', 'Vitamine D (µg/100 g)'],
  ['vitC', 'Vitamine C (mg/100 g)'],
  ['b9', 'Vitamine B9 ou Folates totaux (µg/100 g)'],
  ['b12', 'Vitamine B12 (µg/100 g)'],
];
const MACROS = [
  ['kcal', 'Energie, Règlement UE N° 1169/2011 (kcal/100 g)'],
  ['protein', 'Protéines, N x 6.25 (g/100 g)'],
  ['carbs', 'Glucides (g/100 g)'],
  ['fat', 'Lipides (g/100 g)'],
];

function lireValeur(brut) {
  const v = (brut ?? '-').trim();
  if (v === '-' || v === '') return null;
  if (v === 'traces' || v.startsWith('<')) return 0;
  const n = Number(v.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) throw new Error(`Valeur illisible : « ${brut} »`);
  return Math.round(n * 1000) / 1000;
}

const table = JSON.parse(readFileSync(fichier, 'utf8'));
const parCode = new Map(table.map((a) => [String(a.alim_code), a]));
const app = JSON.parse(readFileSync(join(racine, 'src/data/nutrition/ciqual.json'), 'utf8'));

const ecarts = [];
for (const f of app.foods) {
  const a = parCode.get(f.code);
  if (!a) {
    ecarts.push(`${f.code} absent`);
    continue;
  }
  for (const [cle, libelle] of MACROS) {
    if ((a.composition[libelle]?.valeur ?? '').trim() !== String(f.raw[cle]).trim()) ecarts.push(`${f.code} ${cle}`);
  }
}
if (ecarts.length) throw new Error(`Ce n'est pas la table embarquée dans l'app (${ecarts.length} écarts, ex. ${ecarts.slice(0, 5).join(', ')}).`);

const aliments = {};
for (const f of app.foods) {
  const compo = parCode.get(f.code).composition;
  aliments[f.code] = COLONNES.map(([, libelle]) => lireValeur(compo[libelle]?.valeur));
}

const sortie = {
  source: app.source,
  sourceUrl: app.sourceUrl,
  licence: 'Licence Ouverte Etalab 2.0',
  unites: 'pour 100 g de partie comestible ; null = non mesuré ; traces et valeurs sous le seuil de mesure = 0',
  colonnes: COLONNES.map(([cle]) => cle),
  aliments,
};
writeFileSync(join(racine, 'src/data/nutrition/micronutriments.json'), JSON.stringify(sortie) + '\n');
console.log(`${Object.keys(aliments).length} aliments écrits, macros identiques à ciqual.json.`);
