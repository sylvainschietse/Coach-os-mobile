// Tests d'un client suivi depuis longtemps (hors Booster) : tests golf chiffrés et angles mesurés en vidéo,
// datés, pour suivre l'évolution d'une fois sur l'autre.
import { asymetries, morphologie, priorites, scoreMouvement } from './analyse-mouvement';
import { syntheseBilan, vuesCompletes, type BilanPostural } from './bilan-postural';
import { CATEGORIES_EXERCICE, exercicesRenseignes, resumeExercices, type ExerciceTest } from './exercices-test';
import type { MesureAngle } from './mesure-angle';
import { syntheseGolf, testsGolfRenseignes, type EvaluationGolf } from './tests-golf';
import { protocole, resultatLisible, resultatPrincipal, type PassageTest } from './tests-physiques';

export type FamilleMesure = 'mobilite' | 'posture';

export interface TestClient {
  id: string;
  clientId: string;
  /** AAAA-MM-JJ. */
  date: string;
  golf?: EvaluationGolf;
  /** Bilan postural par photos et vidéos. */
  posture?: BilanPostural;
  mesures: Partial<Record<FamilleMesure, MesureAngle[]>>;
  /** Exercices testés (Poussée, Tirage, Jambes, Centre du corps, au choix), chacun avec sa mesure. */
  exercices?: ExerciceTest[];
  /** Tests physiques du catalogue (Cooper, plis cutanés, gainage…), avec leurs valeurs saisies. */
  protocoles?: PassageTest[];
  notes?: string;
}

export const testVide = (id: string, clientId: string, date: string): TestClient => ({ id, clientId, date, mesures: {} });

/** Rien de saisi : inutile d'enregistrer. */
export const testClientVide = (t: TestClient) =>
  testsGolfRenseignes(t.golf) === 0 && !t.protocoles?.length && exercicesRenseignes(t.exercices) === 0 && vuesCompletes(t.posture) === 0 && !t.mesures.mobilite?.length && !t.mesures.posture?.length && !t.notes?.trim();

/** Le dernier test du client avant celui-ci, avec des tests golf mesurés. */
export function golfAvant(tests: TestClient[], t: Pick<TestClient, 'id' | 'date'>): TestClient | undefined {
  return tests
    .filter((x) => x.id !== t.id && x.date <= t.date && testsGolfRenseignes(x.golf) > 0)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

/** Le dernier test du client avant celui-ci avec des exercices. */
export function exercicesAvant(tests: TestClient[], t: Pick<TestClient, 'id' | 'date'>): TestClient | undefined {
  return tests
    .filter((x) => x.id !== t.id && x.date <= t.date && exercicesRenseignes(x.exercices) > 0)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

/** Le dernier test du client avant celui-ci avec un bilan postural. */
export function postureAvant(tests: TestClient[], t: Pick<TestClient, 'id' | 'date'>): TestClient | undefined {
  return tests
    .filter((x) => x.id !== t.id && x.date <= t.date && vuesCompletes(x.posture) > 0)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

/** Même mesure (même nom) lors d'un test précédent : sert à afficher l'écart. */
export function mesureAvant(tests: TestClient[], t: Pick<TestClient, 'id' | 'date'>, famille: FamilleMesure, libelle: string): number | undefined {
  const cle = libelle.trim().toLowerCase();
  for (const x of tests.filter((x) => x.id !== t.id && x.date <= t.date).sort((a, b) => b.date.localeCompare(a.date))) {
    const m = x.mesures[famille]?.find((m) => m.libelle.trim().toLowerCase() === cle);
    if (m) return m.angle;
  }
  return undefined;
}

/** Résumé d'une ligne pour la liste des tests. */
export function resumeTest(t: TestClient): string {
  const morceaux: string[] = [];
  for (const p of t.protocoles ?? []) {
    const r = resultatPrincipal(p);
    morceaux.push(`${protocole(p.protocole)?.nom ?? 'Test'}${r ? ` : ${resultatLisible(r)}` : ''}`);
  }
  const vues = vuesCompletes(t.posture);
  if (vues) morceaux.push(`bilan postural (${vues} vue${vues > 1 ? 's' : ''})`);
  const ex = exercicesRenseignes(t.exercices);
  if (ex) morceaux.push(`${ex} exercice${ex > 1 ? 's' : ''}`);
  const golf = testsGolfRenseignes(t.golf);
  if (golf) morceaux.push(`${golf} test${golf > 1 ? 's' : ''} golf`);
  const n = (t.mesures.mobilite?.length ?? 0) + (t.mesures.posture?.length ?? 0);
  if (n) morceaux.push(`${n} mesure${n > 1 ? 's' : ''} vidéo`);
  return morceaux.join(' · ') || 'Aucune mesure';
}

/** Texte complet, au format des tests du Booster. */
export function syntheseTest(t: TestClient): string {
  const lignes = [...syntheseBilan(t.posture)];
  const score = scoreMouvement(t.posture);
  if (score !== undefined) lignes.unshift(`MOUVEMENT — score ${score}/100`);
  for (const a of asymetries(t.posture).filter((x) => x.net))
    lignes.push(`SYMÉTRIE · ${a.titre.toUpperCase()} — droite ${a.droite}°, gauche ${a.gauche}° (écart ${a.ecart}°)`);
  priorites(t.posture).forEach((p, i) => lignes.push(`PRIORITÉ ${i + 1} — ${p.titre}${p.detail ? ` (${p.detail})` : ''}`));
  const m = morphologie(t.posture);
  if (m) lignes.push(`MORPHOLOGIE — buste ${m.buste}, cuisse ${m.cuisse} (rapportés à la jambe) : ${m.lecture[0]}`);
  for (const c of CATEGORIES_EXERCICE) {
    const r = resumeExercices(t.exercices, c.id);
    if (r) lignes.push(`${c.libelle.toUpperCase()} — ${r}`);
  }
  for (const p of t.protocoles ?? []) {
    const r = resultatPrincipal(p);
    lignes.push(`${(protocole(p.protocole)?.nom ?? 'Test').toUpperCase()} — ${r ? `${r.libelle} ${resultatLisible(r)}` : 'non calculé'}`);
  }
  lignes.push(...syntheseGolf(t.golf));
  for (const [f, titre] of [['mobilite', 'MOBILITÉ'], ['posture', 'POSTURE']] as const) {
    const m = t.mesures[f];
    if (m?.length) lignes.push(`${titre} — ${m.map((x) => `${x.libelle} ${x.angle}°`).join(', ')}`);
  }
  if (t.notes?.trim()) lignes.push(`NOTES — ${t.notes.trim()}`);
  return lignes.join('\n');
}

/** Tous les passages d'un test du catalogue, du plus ancien au plus récent, avec leur date. */
export function historiqueProtocole(tests: TestClient[], id: string): { date: string; testId: string; passage: PassageTest }[] {
  return tests
    .flatMap((t) => (t.protocoles ?? []).filter((p) => p.protocole === id).map((passage) => ({ date: t.date, testId: t.id, passage })))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Le passage précédent du même test, avant ce test-ci : sert à afficher le progrès. */
export function protocoleAvant(tests: TestClient[], t: Pick<TestClient, 'id' | 'date'>, id: string): { date: string; passage: PassageTest } | undefined {
  return historiqueProtocole(tests, id)
    .filter((h) => h.testId !== t.id && h.date <= t.date)
    .pop();
}
