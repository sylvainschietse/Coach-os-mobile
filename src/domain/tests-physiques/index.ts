// Catalogue des tests physiques et ce qu'on enregistre pour un client.
import { CARDIO } from './cardio';
import { EQUILIBRE } from './equilibre';
import { FORCE } from './force';
import { HYROX_TESTS } from './hyrox';
import { MORPHO } from './morpho';
import { PUISSANCE } from './puissance';
import { RENFO } from './renfo';
import type { FamilleTest, ProfilTest, ProtocoleTest, Resultat, Valeurs } from './types';
import { VITESSE } from './vitesse';

export * from './types';
export { FORMULES_1RM } from './force';

export const TESTS_PHYSIQUES: ProtocoleTest[] = [...CARDIO, ...PUISSANCE, ...MORPHO, ...RENFO, ...FORCE, ...EQUILIBRE, ...VITESSE, ...HYROX_TESTS];

const PAR_ID = new Map(TESTS_PHYSIQUES.map((t) => [t.id, t]));
export const protocole = (id: string) => PAR_ID.get(id);

export const testsDeFamille = (f: FamilleTest) => TESTS_PHYSIQUES.filter((t) => t.famille === f);

const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Recherche dans le nom, l'objectif et la source : « vma », « gainage », « senior »… */
export function chercherTests(texte: string, famille?: FamilleTest): ProtocoleTest[] {
  const mots = sansAccents(texte).split(/\s+/).filter(Boolean);
  return TESTS_PHYSIQUES.filter((t) => {
    if (famille && t.famille !== famille) return false;
    if (!mots.length) return true;
    const foin = sansAccents(`${t.nom} ${t.objectif} ${t.niveau} ${t.source ?? ''}`);
    return mots.every((m) => foin.includes(m));
  });
}

/** Un test passé par un client, enregistré dans son test du jour. */
export interface PassageTest {
  protocole: string;
  valeurs: Valeurs;
  /** Le profil utilisé pour le calcul, gardé pour que le résultat ne change pas si le profil change. */
  profil: ProfilTest;
  notes?: string;
}

/** Calcule les résultats ; une formule qui échoue (valeur absurde) ne casse pas l'écran. */
export function resultats(p: PassageTest): Resultat[] {
  const t = protocole(p.protocole);
  if (!t?.calcul) return [];
  try {
    return t.calcul(p.valeurs, p.profil).filter((r) => Number.isFinite(r.valeur));
  } catch {
    return [];
  }
}

export const resultatPrincipal = (p: PassageTest) => {
  const r = resultats(p);
  return r.find((x) => x.principal) ?? r[0];
};

/** Une case est remplie : nombre, ou choix. Les champs à côtés demandent au moins un côté. */
export function champsManquants(t: ProtocoleTest, v: Valeurs): string[] {
  const vide = (k: string) => v[k] === undefined || v[k] === '';
  return t.champs.filter((c) => !c.facultatif && (c.cotes ? vide(`${c.id}G`) && vide(`${c.id}D`) : vide(c.id))).map((c) => c.libelle);
}

/** Valeur hors des bornes raisonnables : la case passe en rouge. */
export function horsBornes(t: ProtocoleTest, id: string, valeur: number | undefined) {
  const c = t.champs.find((x) => x.id === id || `${x.id}G` === id || `${x.id}D` === id);
  if (!c || valeur === undefined) return false;
  return (c.min !== undefined && valeur < c.min) || (c.max !== undefined && valeur > c.max);
}

/** « 1:30 » ou « 90 » ou « 12,5 » → secondes. */
export function lireTemps(texte: string): number | undefined {
  const t = texte.trim().replace(',', '.');
  if (!t) return undefined;
  const parties = t.split(':');
  if (parties.length > 3 || parties.some((x) => x === '' || Number.isNaN(Number(x)))) return undefined;
  return parties.reduce((acc, x) => acc * 60 + Number(x), 0);
}

export function ecrireTemps(s: number | undefined): string {
  if (s === undefined) return '';
  if (s < 60) return String(Math.round(s * 100) / 100).replace('.', ',');
  const m = Math.floor(s / 60);
  const r = Math.round((s - m * 60) * 10) / 10;
  return `${m}:${r < 10 ? '0' : ''}${String(r).replace('.', ',')}`;
}

/** Valeur lisible d'un résultat : « 48,5 ml/kg/min ». */
export function resultatLisible(r: Resultat): string {
  const d = r.decimales ?? (Number.isInteger(r.valeur) ? 0 : 1);
  const n = r.valeur.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  return r.unite ? `${n} ${r.unite}` : n;
}

/** Vitesse (km/h) et temps d'un palier, pour les tests à bips. */
export function palierBips(bips: NonNullable<ProtocoleTest['bips']>, palier: number) {
  const vitesse = bips.depart + bips.gain * (palier - 1);
  const intervalle = bips.navette ? bips.navette / (vitesse / 3.6) : undefined;
  return { vitesse, intervalle };
}

export type EvenementBip = { t: number; palier: number; type: 'palier' | 'bip' | 'repos' };

/**
 * Le programme sonore d'un test à bips, palier par palier : un bip à chaque ligne à atteindre, un signal à chaque
 * nouveau palier, et un signal de récupération pour les tests fractionnés.
 */
export function programmeBips(b: NonNullable<ProtocoleTest['bips']>, paliers = 25): EvenementBip[] {
  const ev: EvenementBip[] = [];
  let t = 0;
  for (let i = 1; i <= paliers; i++) {
    const v = (b.depart + b.gain * (i - 1)) / 3.6;
    const iv = b.navette ? b.navette / v : undefined;
    const f = b.fractionne;
    if (f && f.effort > 0) {
      ev.push({ t, palier: i, type: 'palier' });
      if (iv) for (let k = 1; k * iv <= f.effort + 0.01; k++) ev.push({ t: t + k * iv, palier: i, type: 'bip' });
      ev.push({ t: t + f.effort, palier: i, type: 'repos' });
      t += f.effort + f.repos;
    } else if (f && iv) {
      // Yo-Yo : un aller-retour (2 × navette), puis la récupération.
      const tours = Math.max(1, Math.round(b.palier / (2 * iv + f.repos)));
      for (let r = 0; r < tours; r++) {
        ev.push({ t, palier: i, type: r === 0 ? 'palier' : 'bip' });
        ev.push({ t: t + iv, palier: i, type: 'bip' });
        ev.push({ t: t + 2 * iv, palier: i, type: 'repos' });
        t += 2 * iv + f.repos;
      }
    } else if (iv) {
      const n = Math.max(1, Math.round(b.palier / iv));
      for (let k = 0; k < n; k++) ev.push({ t: t + k * iv, palier: i, type: k === 0 ? 'palier' : 'bip' });
      t += n * iv;
    } else {
      ev.push({ t, palier: i, type: 'palier' });
      t += b.palier;
    }
  }
  return ev;
}
