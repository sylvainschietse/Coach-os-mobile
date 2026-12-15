// La liste de courses seule, en PDF A4 aux couleurs de l'appli : une case par article, rangée par rayon, avec la quantité
// à acheter et la quantité nécessaire aux recettes. À imprimer, ou à envoyer par WhatsApp ou mail depuis le partage du téléphone.
import { besoinUtile, ICONES_RAYON, parRayon } from './courses';
import type { GroceryItem } from './operations';

type Article = Pick<GroceryItem, 'key' | 'label' | 'purchase'> & { needed?: string; product?: { id: string } };

const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function listeCoursesHtml(
  p: { titre: string; periode: string; articles: Article[]; cochees?: string[]; foyer?: string; horsCatalogue?: string[] },
  options: { police?: string } = {},
): string {
  const fontFace = options.police ? `@font-face { font-family: 'Titre'; src: url(data:font/ttf;base64,${options.police}) format('truetype'); }` : '';
  const pris = new Set(p.cochees ?? []);
  const groupes = parRayon(p.articles)
    .map(
      (g) => `<section class="rayon${g.rayon === 'Placard' ? ' placard' : ''}"><h2><span class="ico">${ICONES_RAYON[g.rayon]}</span>${
        g.rayon === 'Placard' ? 'Placard : à vérifier chez toi' : echapper(g.rayon)
      } <span class="nb">${g.articles.length}</span></h2><ul>${g.articles
        .map((a) => {
          const besoin = besoinUtile(a) ? `<div class="besoin">Pour les recettes : ${echapper(besoinUtile(a))}</div>` : '';
          return `<li class="${pris.has(a.key) ? 'pris' : ''}"><span class="case">${pris.has(a.key) ? '✓' : ''}</span><div class="txt"><div class="ligne"><b>${echapper(
            a.label,
          )}</b><span class="achat">${echapper(a.purchase)}</span></div>${besoin}</div></li>`;
        })
        .join('')}</ul></section>`,
    )
    .join('');
  const total = p.articles.length;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${echapper(p.titre)}</title><style>
${fontFace}
@page { size: A4; margin: 12mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; font-size: 10.5pt; color: #1A1C23; }
header { background: linear-gradient(135deg, #0F3D2A, #187A42); color: #fff; border-radius: 14px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 12px; }
h1 { font-family: 'Titre', 'Arial Narrow', sans-serif; font-weight: 400; font-size: 28pt; margin: 0; letter-spacing: .5px; line-height: 1; }
header .sous { font-size: 9pt; opacity: .85; letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 4px; }
header .qui { text-align: right; font-size: 10pt; }
header .qui b { font-size: 12pt; }
.resume { color: #636874; font-size: 9.5pt; margin: 0 2px 10px; }
.colonnes { columns: 2; column-gap: 14px; }
.rayon { break-inside: avoid-column; margin-bottom: 12px; border: 1px solid #E4E6EB; border-radius: 12px; padding: 8px 10px 4px; }
.rayon.placard { background: #F6F7F9; }
h2 { font-family: 'Titre', 'Arial Narrow', sans-serif; font-weight: 400; font-size: 14pt; color: #C3181E; margin: 0 0 4px; display: flex; align-items: center; gap: 6px; }
h2 .ico { font-size: 12pt; } h2 .nb { margin-left: auto; font-family: -apple-system, Arial, sans-serif; font-size: 8.5pt; color: #636874; background: #F1F2F5; border-radius: 10px; padding: 1px 7px; }
ul { list-style: none; padding: 0; margin: 0; }
li { display: flex; gap: 8px; align-items: flex-start; padding: 5px 0; border-top: 1px solid #EFF0F3; break-inside: avoid; }
li:first-child { border-top: 0; }
.case { flex: none; width: 13px; height: 13px; border: 1.6px solid #9AA0AC; border-radius: 3px; margin-top: 1px; font-size: 9pt; line-height: 10px; text-align: center; color: #fff; }
li.pris .case { background: #C3181E; border-color: #C3181E; }
li.pris b, li.pris .achat { text-decoration: line-through; color: #9AA0AC; }
.txt { flex: 1; min-width: 0; }
.ligne { display: flex; justify-content: space-between; gap: 8px; }
.achat { color: #C3181E; font-weight: 700; text-align: right; white-space: nowrap; }
.besoin { color: #636874; font-size: 8.5pt; margin-top: 1px; }
footer { margin-top: 6px; color: #636874; font-size: 8pt; }
</style></head><body>
<header><div><div class="sous">CoachGo · nutrition</div><h1>Ma liste de courses</h1></div><div class="qui"><b>${echapper(p.periode)}</b>${p.foyer ? `<br>${echapper(p.foyer)}` : ''}</div></header>
<p class="resume">${total} article${total > 1 ? 's' : ''}, rangés par rayon. En rouge : ce qu’il faut acheter ; en gris : ce que demandent les recettes.${
    pris.size ? ` Les articles déjà dans le panier sont barrés.` : ''
  }</p>
<div class="colonnes">${groupes}</div>
${p.horsCatalogue?.length ? `<p class="resume">À ajouter selon la recette : ${p.horsCatalogue.map(echapper).join(', ')}.</p>` : ''}
<footer>Quantités calculées à partir des recettes de la semaine ; vérifie le format de tes paquets.</footer>
</body></html>`;
}
