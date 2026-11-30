// Lecture de Health Connect (Android) : séances de sport, pas, sommeil et pesées de la balance connectée.
// Garmin Connect, Strava, Samsung Health, Google Fit… y déposent leurs données ; on ne fait que lire, avec l'accord du client.
// Le module natif est chargé à la demande : sur le web, sur iPhone ou sur une ancienne version de l'APK, tout renvoie « indisponible ».

import { Platform } from 'react-native';
import type * as HC from 'react-native-health-connect';

import { aImporter, heuresDeSommeil, qualiteDeSommeil, heureParis, plageJourParis, sportHealthConnect, titreHealthConnect, type NouvelleActivite, type PeriodeSommeil } from '@/domain/activites';
import type { Pesee } from '@/domain/balance';
import { ajouterJours } from '@/domain/entrainement';

type Module = typeof HC;
let module: Module | null | undefined;
let pret: Promise<boolean> | undefined;

function charger(): Module | null {
  if (module !== undefined) return module;
  if (Platform.OS !== 'android') return (module = null);
  try {
    // Condition écrite sur place : à la fabrication, la version web la tranche et n'embarque pas le module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- chargement à la demande, voir plus haut
    module = Platform.OS === 'android' ? (require('react-native-health-connect') as Module) : null;
  } catch {
    // APK fabriqué avant l'ajout du module : il faut installer la nouvelle version.
    module = null;
  }
  return module;
}

export type EtatHealthConnect = 'indisponible' | 'a_installer' | 'disponible';

/** Health Connect est-il utilisable sur ce téléphone ? */
export async function etatHealthConnect(): Promise<EtatHealthConnect> {
  const hc = charger();
  if (!hc) return 'indisponible';
  try {
    const s = await hc.getSdkStatus();
    if (s === hc.SdkAvailabilityStatus.SDK_AVAILABLE) return 'disponible';
    if (s === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'a_installer';
    return 'indisponible';
  } catch {
    return 'indisponible';
  }
}

async function initialiser(hc: Module) {
  pret ??= hc.initialize().catch(() => {
    pret = undefined;
    return false;
  });
  return pret;
}

/** Tout ce que CoachGo lit. Les mêmes lignes sont déclarées dans app.json (android.permissions). */
const LECTURES = ['ExerciseSession', 'Distance', 'ElevationGained', 'HeartRate', 'TotalCaloriesBurned', 'Steps', 'SleepSession'] as const;
/** Balance connectée (Renpho Health, Withings, Xiaomi…) : demandée à part, depuis Mesures. */
const LECTURES_BALANCE = ['Weight', 'BodyFat', 'LeanBodyMass', 'BodyWaterMass', 'BoneMass', 'BasalMetabolicRate'] as const;
type Lecture = (typeof LECTURES)[number] | (typeof LECTURES_BALANCE)[number];
const TOUTES: readonly Lecture[] = [...LECTURES, ...LECTURES_BALANCE];

/** Demande l'accès (fenêtre de Health Connect) et renvoie les types accordés. */
export async function demanderAcces(): Promise<Lecture[]> {
  const hc = charger();
  if (!hc || !(await initialiser(hc))) return [];
  const accordees = await hc.requestPermission(LECTURES.map((recordType) => ({ accessType: 'read' as const, recordType })));
  return accesDepuis(accordees);
}

/** Types déjà accordés, sans rien afficher. */
export async function accesAccordes(): Promise<Lecture[]> {
  const hc = charger();
  if (!hc || !(await initialiser(hc))) return [];
  try {
    return accesDepuis(await hc.getGrantedPermissions());
  } catch {
    return [];
  }
}

function accesDepuis(liste: { accessType: string; recordType?: string }[]) {
  return TOUTES.filter((t) => liste.some((p) => p.accessType === 'read' && p.recordType === t));
}

/** Demande l'accès au poids et à la masse grasse. Renvoie vrai si au moins le poids est accordé. */
export async function demanderAccesBalance(): Promise<boolean> {
  const hc = charger();
  if (!hc || !(await initialiser(hc))) return false;
  const accordees = await hc.requestPermission(LECTURES_BALANCE.map((recordType) => ({ accessType: 'read' as const, recordType })));
  return accesDepuis(accordees).includes('Weight');
}

/** Toutes les mesures de la balance sont-elles accordées ? (Les nouvelles s'ajoutent au fil des versions.) */
export async function accesBalanceComplet(): Promise<boolean> {
  const ok = await accesAccordes();
  return LECTURES_BALANCE.every((t) => ok.includes(t));
}

/** Ouvre les réglages de Health Connect (pour retirer l'accès ou choisir les applis sources). */
export function ouvrirReglages() {
  charger()?.openHealthConnectSettings();
}

async function accesPret(types: Lecture[]): Promise<Module | null> {
  const hc = charger();
  if (!hc || !(await initialiser(hc))) return null;
  const ok = await accesAccordes();
  return types.every((t) => ok.includes(t)) ? hc : null;
}

/** Nombre total de pas d'un jour (heure de Paris). Health Connect fusionne montre et téléphone sans doublon. */
export async function lirePas(jour: string): Promise<number | null> {
  const hc = await accesPret(['Steps']);
  if (!hc) return null;
  const { debut, fin } = plageJourParis(jour);
  const r = await hc.aggregateRecord({ recordType: 'Steps', timeRangeFilter: { operator: 'between', startTime: debut, endTime: fin } });
  return r.dataOrigins.length ? r.COUNT_TOTAL : null;
}

/** Heures dormies la nuit qui se termine le matin de `jour` (null si rien n'est enregistré). */
async function lirePeriodes(jour: string): Promise<PeriodeSommeil[] | null> {
  const hc = await accesPret(['SleepSession']);
  if (!hc) return null;
  const { records } = await hc.readRecords('SleepSession', {
    timeRangeFilter: { operator: 'between', startTime: heureParis(ajouterJours(jour, -1), 12), endTime: heureParis(jour, 14) },
  });
  const t = hc.SleepStageType;
  const eveil = [t.AWAKE, t.OUT_OF_BED] as number[];
  const phase = (stage: number) => (stage === t.DEEP ? 'profond' : stage === t.REM ? 'paradoxal' : stage === t.LIGHT ? 'leger' : null);
  return records.map((s) => ({
    debut: s.startTime,
    fin: s.endTime,
    origine: s.metadata?.dataOrigin ?? '',
    eveils: (s.stages ?? []).filter((x) => eveil.includes(x.stage)).map((x) => ({ debut: x.startTime, fin: x.endTime })),
    phases: (s.stages ?? []).flatMap((x) => {
      const type = phase(x.stage);
      return type ? [{ type, debut: x.startTime, fin: x.endTime }] : [];
    }),
  }));
}

/** Heures dormies la nuit qui se termine le matin de `jour` (null si rien n'est enregistré). */
export async function lireSommeil(jour: string): Promise<number | null> {
  const p = await lirePeriodes(jour);
  return p && heuresDeSommeil(p, jour);
}

/** Heures dormies et note de qualité estimée (1 à 5, null sans phases de sommeil) de la nuit qui se termine le matin de `jour`. */
export async function lireNuit(jour: string): Promise<{ heures: number | null; qualite: number | null }> {
  const p = await lirePeriodes(jour);
  return p ? { heures: heuresDeSommeil(p, jour), qualite: qualiteDeSommeil(p, jour) } : { heures: null, qualite: null };
}

/**
 * Séances de sport commencées depuis `depuis` (ISO). Distance, dénivelé, FC et calories sont totalisés sur la durée de la séance,
 * en ne gardant que l'appli qui l'a enregistrée (sinon le téléphone ajouterait ses propres pas et distances).
 */
export async function lireSeances(depuis: string): Promise<NouvelleActivite[]> {
  const hc = await accesPret(['ExerciseSession']);
  if (!hc) return [];
  const accordes = await accesAccordes();
  const seances: HC.RecordResult<'ExerciseSession'>[] = [];
  let pageToken: string | undefined;
  do {
    const r = await hc.readRecords('ExerciseSession', {
      timeRangeFilter: { operator: 'between', startTime: depuis, endTime: new Date().toISOString() },
      pageSize: 200,
      pageToken,
    });
    seances.push(...r.records);
    pageToken = r.pageToken || undefined;
  } while (pageToken && seances.length < 1000);

  const sortie: NouvelleActivite[] = [];
  for (const s of seances) {
    const sport = sportHealthConnect(s.exerciseType);
    const origine = s.metadata?.dataOrigin;
    if (!aImporter(sport, origine) || !s.metadata?.id) continue;
    const plage = { timeRangeFilter: { operator: 'between' as const, startTime: s.startTime, endTime: s.endTime }, dataOriginFilter: origine ? [origine] : undefined };
    const total = async <T extends 'Distance' | 'ElevationGained' | 'HeartRate' | 'TotalCaloriesBurned'>(t: T) =>
      accordes.includes(t) ? hc.aggregateRecord({ recordType: t, ...plage }).catch(() => null) : null;
    const [distance, denivele, fc, calories] = await Promise.all([total('Distance'), total('ElevationGained'), total('HeartRate'), total('TotalCaloriesBurned')]);
    const arrondi = (n: number | undefined) => (n && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined);
    sortie.push({
      source: 'health_connect',
      idExterne: s.metadata.id,
      sport,
      titre: s.title?.trim() || titreHealthConnect(s.exerciseType),
      debut: s.startTime,
      dureeS: Math.round((Date.parse(s.endTime) - Date.parse(s.startTime)) / 1000),
      distanceM: arrondi(distance?.DISTANCE?.inMeters),
      deniveleM: arrondi(denivele?.ELEVATION_GAINED_TOTAL?.inMeters),
      fcMoy: arrondi(fc?.BPM_AVG),
      fcMax: arrondi(fc?.BPM_MAX),
      calories: arrondi(calories?.ENERGY_TOTAL?.inKilocalories),
      appareil: origine,
    });
  }
  return sortie;
}

export interface DiagnosticHealthConnect {
  etat: EtatHealthConnect;
  accordes: Lecture[];
  /** Par appli source : séances des 30 derniers jours, pas des 7 derniers jours, nuits des 7 derniers jours. */
  seances: Record<string, number>;
  pas: Record<string, number>;
  nuits: Record<string, number>;
  erreur?: string;
}

/** Ce que CoachGo trouve dans Health Connect, appli par appli, pour comprendre une synchro qui ne ramène rien. */
export async function diagnostiquer(): Promise<DiagnosticHealthConnect> {
  const d: DiagnosticHealthConnect = { etat: await etatHealthConnect(), accordes: [], seances: {}, pas: {}, nuits: {} };
  const hc = charger();
  if (d.etat !== 'disponible' || !hc || !(await initialiser(hc))) return d;
  d.accordes = await accesAccordes();
  const maintenant = new Date().toISOString();
  const il = (jours: number) => new Date(Date.now() - jours * 864e5).toISOString();
  const compter = <T extends { metadata?: { dataOrigin?: string } }>(liste: T[], dans: Record<string, number>, poids: (x: T) => number = () => 1) => {
    for (const x of liste) {
      const o = x.metadata?.dataOrigin || '?';
      dans[o] = (dans[o] ?? 0) + poids(x);
    }
  };
  try {
    if (d.accordes.includes('ExerciseSession'))
      compter((await hc.readRecords('ExerciseSession', { timeRangeFilter: { operator: 'between', startTime: il(30), endTime: maintenant }, pageSize: 500 })).records, d.seances);
    if (d.accordes.includes('Steps'))
      compter((await hc.readRecords('Steps', { timeRangeFilter: { operator: 'between', startTime: il(7), endTime: maintenant }, pageSize: 5000 })).records, d.pas, (x) => x.count);
    if (d.accordes.includes('SleepSession'))
      compter((await hc.readRecords('SleepSession', { timeRangeFilter: { operator: 'between', startTime: il(7), endTime: maintenant }, pageSize: 100 })).records, d.nuits);
  } catch (e) {
    d.erreur = e instanceof Error ? e.message : String(e);
  }
  return d;
}

/** Pesées depuis `depuis` (ISO) : poids, masse grasse, masse maigre, eau, os et métabolisme de base, chacun avec son heure. */
export async function lirePesees(depuis: string): Promise<Pesee[]> {
  const hc = await accesPret(['Weight']);
  if (!hc) return [];
  const accordes = await accesAccordes();
  const plage = { timeRangeFilter: { operator: 'between' as const, startTime: depuis, endTime: new Date().toISOString() }, pageSize: 1000 };
  // Chaque type est facultatif : le client peut n'en accorder qu'une partie, et chaque balance n'envoie pas tout.
  const lire = <T extends (typeof LECTURES_BALANCE)[number]>(t: T) =>
    accordes.includes(t) ? hc.readRecords(t, plage).then((r) => r.records).catch(() => []) : Promise.resolve([]);
  const [poids, gras, maigre, eau, os, metabolisme] = await Promise.all([
    hc.readRecords('Weight', plage).then((r) => r.records),
    lire('BodyFat'),
    lire('LeanBodyMass'),
    lire('BodyWaterMass'),
    lire('BoneMass'),
    lire('BasalMetabolicRate'),
  ]);
  return [
    ...poids.map((p) => ({ instant: p.time, poidsKg: p.weight.inKilograms })),
    ...gras.map((g) => ({ instant: g.time, masseGrassePct: g.percentage })),
    ...maigre.map((m) => ({ instant: m.time, masseMaigreKg: m.mass.inKilograms })),
    ...eau.map((m) => ({ instant: m.time, eauCorporelleKg: m.mass.inKilograms })),
    ...os.map((m) => ({ instant: m.time, masseOsseuseKg: m.mass.inKilograms })),
    ...metabolisme.map((m) => ({ instant: m.time, metabolismeBaseKcal: m.basalMetabolicRate.inKilocaloriesPerDay })),
  ];
}
