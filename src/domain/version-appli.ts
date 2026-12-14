// Version de l'appli installée, comparée à la dernière publiée sur les stores.
// La dernière version publiée est lue dans « derniere-version.json », sur le site de l'appli (dossier public/) :
// à mettre à jour à chaque version envoyée aux testeurs ou aux utilisateurs.

export type Plateforme = 'android' | 'ios' | 'web';

export interface VersionPubliee {
  /** Numéro affiché dans le store, ex. « 1.2.0 ». */
  version: string;
  /** Numéro de build (versionCode Android, buildNumber iPhone) : c'est lui qui départage deux builds de même version. */
  build: number;
}

export type DernieresVersions = Partial<Record<'android' | 'ios', VersionPubliee | null>>;

export type EtatVersion =
  | { etat: 'web' }
  | { etat: 'a-jour' }
  | { etat: 'a-mettre-a-jour'; derniere: VersionPubliee }
  | { etat: 'inconnu' };

/** Lit le fichier publié ; tout ce qui n'a pas la bonne forme est ignoré plutôt que d'afficher un faux état. */
export function lireDernieresVersions(brut: unknown): DernieresVersions {
  const r: DernieresVersions = {};
  if (!brut || typeof brut !== 'object') return r;
  for (const p of ['android', 'ios'] as const) {
    const v = (brut as Record<string, unknown>)[p];
    if (!v || typeof v !== 'object') continue;
    const { version, build } = v as Record<string, unknown>;
    const n = typeof build === 'string' ? Number(build) : build;
    if (typeof version === 'string' && typeof n === 'number' && Number.isInteger(n) && n > 0) r[p] = { version, build: n };
  }
  return r;
}

export function etatVersion(plateforme: Plateforme, buildInstalle: string | number | null | undefined, dernieres: DernieresVersions | null): EtatVersion {
  if (plateforme === 'web') return { etat: 'web' };
  const derniere = dernieres?.[plateforme];
  const installe = Number(buildInstalle);
  if (!derniere || !Number.isFinite(installe) || installe <= 0) return { etat: 'inconnu' };
  return installe >= derniere.build ? { etat: 'a-jour' } : { etat: 'a-mettre-a-jour', derniere };
}

/** « 1.2.0 (14) » : la version et, entre parenthèses, le numéro de build. */
export function libelleVersion(version: string | null | undefined, build: string | number | null | undefined) {
  if (!version) return 'Inconnue';
  return build ? `${version} (${build})` : version;
}
