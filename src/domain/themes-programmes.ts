// Bibliothèque d'entraînement du coach : chaque programme reçoit un sport et un thème, déduits de son titre (et, à
// défaut, de son objectif). Les thèmes rangent la liste en sections, comme les catégories des newsletters ; le sport
// sert de filtre plus fin (Football, Ski, Marathon et 10 km tombent tous deux en « Course à pied »…).

export type CleTheme = 'muscu' | 'poidsDuCorps' | 'course' | 'trail' | 'hyrox' | 'multisport' | 'prepa' | 'sante' | 'seances' | 'creations';

export type ThemeProgramme = { cle: CleTheme; nom: string; accroche: string; couleur: string };

/** Dans l'ordre d'affichage. Couleurs reprises des catégories des newsletters. */
export const THEMES_PROGRAMMES: readonly ThemeProgramme[] = [
  { cle: 'muscu', nom: 'Musculation', accroche: 'Muscle, force, remise en forme : en salle ou à la maison', couleur: '#D71920' },
  { cle: 'poidsDuCorps', nom: 'Poids du corps', accroche: 'Calisthénie, sans machine, jusqu’aux tractions', couleur: '#5B4BD1' },
  { cle: 'course', nom: 'Course à pied', accroche: 'Du premier 5 km au marathon', couleur: '#E5512A' },
  { cle: 'trail', nom: 'Trail', accroche: 'Du trail court à l’ultra', couleur: '#2E7D4F' },
  { cle: 'hyrox', nom: 'HYROX', accroche: 'Course et ateliers enchaînés, de la découverte à la compétition', couleur: '#E0920F' },
  { cle: 'multisport', nom: 'Triathlon et vélo', accroche: 'Nager, rouler, courir', couleur: '#3556A6' },
  { cle: 'prepa', nom: 'Prépa physique', accroche: 'Foot, rugby, padel, ski, golf, concours : se préparer à son sport', couleur: '#0B6FA4' },
  { cle: 'sante', nom: 'Santé et bien-être', accroche: 'Dos, ménopause, seniors, post-partum, traitement amaigrissant', couleur: '#A23B74' },
  { cle: 'seances', nom: 'Séances seules', accroche: 'Des séances à donner une fois, hors programme', couleur: '#14807D' },
  { cle: 'creations', nom: 'Mes autres créations', accroche: 'Programmes écrits à la main ou importés', couleur: '#6B5B4B' },
];

const PAR_CLE = new Map(THEMES_PROGRAMMES.map((t) => [t.cle, t]));
export const themeProgramme = (cle: CleTheme): ThemeProgramme => PAR_CLE.get(cle) ?? THEMES_PROGRAMMES[THEMES_PROGRAMMES.length - 1];

/** Du plus précis au plus large : le premier motif trouvé dans le titre donne le sport, puis son thème. */
const SPORTS: { sport: string; theme: CleTheme; motif: RegExp }[] = [
  { sport: 'HYROX', theme: 'hyrox', motif: /\bhyrox\b/i },
  { sport: 'Triathlon', theme: 'multisport', motif: /triathlon/i },
  { sport: 'Cyclisme', theme: 'multisport', motif: /cyclisme|\bv[ée]lo\b|gravel/i },
  { sport: 'Trail', theme: 'trail', motif: /\btrail\b/i },
  { sport: 'Course à pied', theme: 'course', motif: /marathon|\b\d+ ?km\b|course|coureur|running/i },
  { sport: 'Football', theme: 'prepa', motif: /\bfoot(ball)?\b/i },
  { sport: 'Rugby', theme: 'prepa', motif: /rugby/i },
  { sport: 'Padel et tennis', theme: 'prepa', motif: /padel|tennis/i },
  { sport: 'Ski', theme: 'prepa', motif: /\bski\b/i },
  { sport: 'Golf', theme: 'prepa', motif: /\bgolf\b/i },
  { sport: 'Concours (pompier, police, armée)', theme: 'prepa', motif: /concours|pompier|police|arm[ée]e/i },
  { sport: 'Renforcement santé', theme: 'sante', motif: /mal de dos|m[ée]nopause|senior|post-partum|p[ée]rin[ée]e|traitement amaigrissant/i },
  { sport: 'Poids du corps', theme: 'poidsDuCorps', motif: /^CAL-|calisth[ée]nie/i },
];

const OBJECTIFS_MUSCU = /remise en forme|perte de poids|prise de muscle|prise de force|force|hypertrophie/i;

/** Le sport et le thème d'un programme de la bibliothèque. */
export function classerProgramme(p: { titre: string; objectif?: string; seanceSeule?: boolean }): { sport?: string; theme: CleTheme } {
  if (p.seanceSeule || /^S[ée]ance seule · /i.test(p.titre)) return { theme: 'seances' };
  const trouve = SPORTS.find((s) => s.motif.test(p.titre));
  if (trouve) return { sport: trouve.sport, theme: trouve.theme };
  if (/sant[ée]|pr[ée]vention/i.test(p.objectif ?? '')) return { sport: 'Renforcement santé', theme: 'sante' };
  if (/^(MOD|REF)-|^Hexfit · /i.test(p.titre) || OBJECTIFS_MUSCU.test(`${p.titre} ${p.objectif ?? ''}`)) return { sport: 'Musculation', theme: 'muscu' };
  return { theme: 'creations' };
}

/** Range les programmes par thème, dans l'ordre des thèmes ; les thèmes vides sont omis. */
export function parTheme<T extends { titre: string; objectif?: string; seanceSeule?: boolean }>(programmes: readonly T[]): { theme: ThemeProgramme; programmes: T[] }[] {
  const groupes = new Map<CleTheme, T[]>();
  for (const p of programmes) {
    const cle = classerProgramme(p).theme;
    groupes.set(cle, [...(groupes.get(cle) ?? []), p]);
  }
  return THEMES_PROGRAMMES.filter((t) => groupes.has(t.cle)).map((t) => ({ theme: t, programmes: groupes.get(t.cle)! }));
}

/** Les sports présents, dans l'ordre de la liste ci-dessus (Musculation en tête). */
export function sportsPresents(programmes: readonly { titre: string; objectif?: string; seanceSeule?: boolean }[]): string[] {
  const vus = new Set(programmes.map((p) => classerProgramme(p).sport).filter((s): s is string => !!s));
  return ['Musculation', ...SPORTS.map((s) => s.sport)].filter((s, i, l) => vus.has(s) && l.indexOf(s) === i);
}
