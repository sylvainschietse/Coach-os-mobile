// Le plan de repas de la semaine en page A4 (HTML pour expo-print) : un tableau jour par jour, les totaux du jour
// face à l'objectif, puis la liste de courses à cocher. Règles pures : l'écran prépare les données, ici on les met en page.
import { MOMENTS } from '../alimentation';
import type { PlanRepas } from '../plan-repas';
import { mealLabels, multiply, recipes, slotLabels, total, variantOf, type Plan } from './recettes';

export interface RepasPdf {
  moment: string;
  titre: string;
  /** Version de la recette (végétarienne, alternative tofu…), vide pour la recette d'origine. */
  version?: string;
  portions: number;
  kcal: number;
  proteines: number;
}

export interface JourPdf {
  /** « lundi 14 décembre » */
  date: string;
  repas: RepasPdf[];
  total: { kcal: number; proteines: number; glucides: number; lipides: number };
}

export interface PlanPdf {
  prenom: string;
  /** « du lundi 14 au dimanche 20 décembre » */
  periode: string;
  jours: JourPdf[];
  objectif?: { kcal: number; proteines: number; glucides: number; lipides: number } | null;
  courses: { libelle: string; achat: string; placard?: boolean }[];
  /** Recettes du plan du coach hors des 200 recettes : affichées, mais absentes de la liste de courses. */
  horsCatalogue?: string[];
  auteur: 'coach' | 'client';
}

const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nb = (n: number) => Math.round(n).toLocaleString('fr-FR');
const portions = (p: number) => (p === 1 ? '' : ` · ${p.toLocaleString('fr-FR')} portion${p > 1 ? 's' : ''}`);

function ecart(total: number, objectif: number) {
  if (!objectif) return '';
  const p = Math.round((total / objectif) * 100);
  return `<span class="${p < 90 || p > 110 ? 'hors' : 'ok'}">${p} %</span>`;
}

export function planRepasHtml(p: PlanPdf, options: { police?: string } = {}): string {
  const fontFace = options.police ? `@font-face { font-family: 'Titre'; src: url(data:font/ttf;base64,${options.police}) format('truetype'); }` : '';
  const o = p.objectif;
  const jours = p.jours
    .map((j) => {
      const repas = j.repas.length
        ? j.repas
            .map(
              (r) =>
                `<tr><td class="moment">${echapper(r.moment)}</td><td><b>${echapper(r.titre)}</b>${r.version ? `<span class="version"> · ${echapper(r.version)}</span>` : ''}${portions(r.portions)}</td><td class="n">${nb(r.kcal)} kcal</td><td class="n">${nb(r.proteines)} g</td></tr>`,
            )
            .join('')
        : `<tr><td colspan="4" class="vide">Repas libre</td></tr>`;
      const totaux = `<tr class="total"><td colspan="2">Total du jour${o ? ` <span class="doux">(objectif ${nb(o.kcal)} kcal · ${nb(o.proteines)} g de protéines)</span>` : ''}</td><td class="n">${nb(j.total.kcal)} kcal ${o ? ecart(j.total.kcal, o.kcal) : ''}</td><td class="n">${nb(j.total.proteines)} g</td></tr>`;
      return `<section class="jour"><h2>${echapper(j.date)}</h2><table><thead><tr><th>Repas</th><th>Recette</th><th class="n">Énergie</th><th class="n">Protéines</th></tr></thead><tbody>${repas}${j.repas.length ? totaux : ''}</tbody></table></section>`;
    })
    .join('');
  const liste = (l: PlanPdf['courses']) => l.map((c) => `<li><span class="case"></span><b>${echapper(c.libelle)}</b> · ${echapper(c.achat)}</li>`).join('');
  const courses = p.courses.length
    ? `<section class="courses"><h2>Liste de courses</h2><ul>${liste(p.courses.filter((c) => !c.placard))}</ul>${
        p.courses.some((c) => c.placard) ? `<h3>Placard : à vérifier chez toi</h3><ul>${liste(p.courses.filter((c) => c.placard))}</ul>` : ''
      }${
        p.horsCatalogue?.length ? `<p class="doux">À ajouter selon la recette : ${p.horsCatalogue.map(echapper).join(', ')}.</p>` : ''
      }</section>`
    : '';
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Plan de repas · ${echapper(p.prenom)}</title><style>
${fontFace}
@page { size: A4; margin: 14mm 12mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; font-size: 10.5pt; color: #1A1C23; }
h1, h2 { font-family: 'Titre', 'Arial Narrow', sans-serif; font-weight: 400; letter-spacing: .5px; margin: 0; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #C3181E; padding-bottom: 8px; margin-bottom: 12px; }
h1 { font-size: 30pt; color: #C3181E; line-height: 1; }
header .qui { text-align: right; color: #636874; font-size: 10pt; }
header .qui b { color: #1A1C23; font-size: 12pt; }
.objectif { background: #F3FAF5; border: 1px solid #CBE8D5; border-radius: 6px; padding: 6px 10px; margin-bottom: 10px; font-size: 10pt; }
.jour { break-inside: avoid; margin-bottom: 10px; }
h2 { font-size: 15pt; color: #187A42; margin-bottom: 3px; text-transform: capitalize; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-size: 8.5pt; text-transform: uppercase; color: #636874; font-weight: 600; border-bottom: 1px solid #DADDE3; padding: 3px 4px; }
td { padding: 4px; border-bottom: 1px solid #EDEFF2; vertical-align: top; }
td.moment { width: 22%; color: #636874; }
.n { text-align: right; white-space: nowrap; width: 16%; }
.version, .doux { color: #636874; }
.vide { color: #636874; font-style: italic; }
tr.total td { border-bottom: 0; font-weight: 600; background: #F6F7F9; }
.ok { color: #187A42; font-size: 8.5pt; } .hors { color: #C2410C; font-size: 8.5pt; }
.courses { break-before: page; }
.courses h2 { color: #C3181E; font-size: 22pt; margin-bottom: 8px; }
.courses h3 { font-size: 12pt; margin: 16px 0 6px; color: #5B6170; }
.courses ul { list-style: none; padding: 0; margin: 0; columns: 2; column-gap: 18px; }
.courses li { break-inside: avoid; padding: 4px 0; border-bottom: 1px solid #EDEFF2; display: flex; gap: 8px; align-items: flex-start; }
.case { flex: none; width: 10px; height: 10px; border: 1.5px solid #636874; border-radius: 2px; margin-top: 3px; }
footer { margin-top: 12px; color: #636874; font-size: 8pt; }
</style></head><body>
<header><h1>Mon plan de repas</h1><div class="qui"><b>${echapper(p.prenom)}</b><br>${echapper(p.periode)}</div></header>
${o ? `<div class="objectif"><b>Objectif du jour :</b> ${nb(o.kcal)} kcal · protéines ${nb(o.proteines)} g · glucides ${nb(o.glucides)} g · lipides ${nb(o.lipides)} g</div>` : ''}
${jours}
${courses}
<footer>${p.auteur === 'coach' ? 'Plan composé par ton coach' : 'Plan préparé avec Coach Os'}. Valeurs estimées à partir des recettes publiées et de la table Ciqual 2025 de l’Anses.</footer>
</body></html>`;
}

// ——— Préparer les données depuis la semaine affichée ———


const dateLongue = (lundi: string, i: number) => {
  const d = new Date(`${lundi}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + i);
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
};

export function periodeSemaine(lundi: string) {
  return `du ${dateLongue(lundi, 0)} au ${dateLongue(lundi, 6)}`;
}

/** Semaine du client (recettes du catalogue) → jours du PDF. */
export function joursDuPlan(plan: Plan, lundi: string): JourPdf[] {
  return plan.map((jour, i) => {
    const repas = jour.flatMap((m) => {
      const r = recipes.find((x) => x.id === m.recipeId);
      const v = variantOf(m);
      if (!r || !v) return [];
      const n = multiply(v.macros, m.portions);
      return [
        {
          moment: m.slot ? slotLabels[m.slot] : (mealLabels[r.meal] ?? ''),
          titre: r.name,
          version: v.id === 'original' && !m.swaps?.length ? '' : v.label,
          portions: m.portions,
          kcal: n.kcal,
          proteines: n.protein,
        },
      ];
    });
    const t = total(jour);
    return { date: dateLongue(lundi, i), repas, total: { kcal: t.kcal, proteines: t.protein, glucides: t.carbs, lipides: t.fat } };
  });
}

/** Semaine composée par le coach (titres et macros gardés au moment du choix) → jours du PDF. */
export function joursDuPlanCoach(p: PlanRepas): JourPdf[] {
  return p.jours.map((jour, i) => {
    const repas = jour.map((r) => ({
      moment: MOMENTS.find((m) => m.cle === r.moment)?.libelle ?? '',
      titre: r.titre,
      portions: r.portions,
      kcal: r.macros.kcal,
      proteines: r.macros.proteines,
    }));
    const t = jour.reduce(
      (a, r) => ({ kcal: a.kcal + r.macros.kcal, proteines: a.proteines + r.macros.proteines, glucides: a.glucides + r.macros.glucides, lipides: a.lipides + r.macros.lipides }),
      { kcal: 0, proteines: 0, glucides: 0, lipides: 0 },
    );
    return { date: dateLongue(p.semaine, i), repas, total: t };
  });
}
