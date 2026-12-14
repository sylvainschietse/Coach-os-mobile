import type { Conservation, Etape } from './recettes';

/** « 1 h 30 », « 45 min ». */
export function duree(min: number) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${h} h`;
}

/** Une étape où l’on peut s’éloigner : repos, four, ou mijotage à feu doux de 10 min et plus (remuer de temps en temps). */
export function sansSurveillance(e: Etape) {
  return e.actif === false || e.type === 'repos' || (e.type === 'four' && e.min >= 10) || (e.type === 'cuisson' && e.feu === 'doux' && e.min >= 10);
}

/** Repère affiché sous une étape : durée, feu ou four, et si on peut s’éloigner. */
export function detailEtape(e: Etape) {
  const morceaux: string[] = [];
  if (e.min > 0) morceaux.push(duree(e.min));
  if (e.feu) morceaux.push(`feu ${e.feu}`);
  if (e.four) morceaux.push(`four ${e.four} °C`);
  if (sansSurveillance(e) && e.min > 0) morceaux.push(e.type === 'cuisson' ? 'remuer de temps en temps' : 'sans surveillance');
  return morceaux.join(' · ');
}

/** Temps où l’on est aux fourneaux, et temps d’attente (repos, mijotage, four) pendant lequel on peut faire autre chose. */
export function tempsFiche(etapes: Etape[]) {
  let actif = 0,
    attente = 0;
  for (const e of etapes) {
    if (sansSurveillance(e)) attente += e.min;
    else actif += e.min;
  }
  return { actif, attente };
}

export function texteTemps(etapes: Etape[]) {
  const { actif, attente } = tempsFiche(etapes);
  return `Aux fourneaux : ${duree(actif)}` + (attente ? ` · mijotage, four ou repos : ${duree(attente)}` : '');
}

export function texteConservation(c: Conservation, cuit = true) {
  const frigo = c.frigo <= 1 ? 'À manger dans la journée' : `Se garde ${c.frigo} jours au frigo (boîte fermée${cuit ? ', refroidi en moins de 2 h' : ''})`;
  return `${frigo} · ${c.congel ? 'se congèle' : 'ne se congèle pas'}. ${c.rechauffer}`;
}
