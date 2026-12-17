// Chrono d'un bloc réglé par le coach : Tabata, EMOM, AMRAP, for time ou intervalles personnalisés. Le client le
// retrouve en haut du bloc pendant sa séance (« Chrono · EMOM · 12 min ») et le lance d'un appui, déjà réglé.
import { useState } from 'react';
import { Text, View } from 'react-native';

import { resumeMinuteur, TABATA, type ConfigMinuteur, type TypeChrono } from '@/domain/minuteur';

import { Saisie } from '../crm/dossier';
import { Action, Ligne, ts } from './commun';

const TYPES: { cle: TypeChrono | 'aucun'; nom: string; quoi: string }[] = [
  { cle: 'aucun', nom: 'Sans chrono', quoi: 'Le client suit les séries et le repos prévus sur chaque exercice.' },
  { cle: 'tabata', nom: 'Tabata', quoi: '20 s d’effort, 10 s de repos, 8 fois, en alternant les exercices du bloc.' },
  { cle: 'emom', nom: 'EMOM', quoi: 'Au début de chaque minute, le client fait ses répétitions puis récupère le reste de la minute.' },
  { cle: 'amrap', nom: 'AMRAP', quoi: 'Le plus de tours possible du bloc dans le temps donné.' },
  { cle: 'fortime', nom: 'For time', quoi: 'Faire le bloc le plus vite possible ; le chrono monte jusqu’au temps limite.' },
  { cle: 'intervalles', nom: 'Personnalisé', quoi: 'Ton propre réglage : temps d’effort, de repos, nombre de tours.' },
];

/** Réglage de départ de chaque type, avec autant d'intervalles que d'exercices dans le bloc. */
export function chronoParDefaut(type: TypeChrono, nbExercices: number): ConfigMinuteur {
  const n = Math.max(1, nbExercices);
  switch (type) {
    case 'tabata':
      return { ...TABATA, type };
    case 'emom':
      return { exercices: 1, travailS: 60, reposS: 0, tours: 12, reposEntreToursS: 0, type };
    case 'amrap':
      return { exercices: 1, travailS: 600, reposS: 0, tours: 1, reposEntreToursS: 0, type };
    case 'fortime':
      return { exercices: 1, travailS: 1200, reposS: 0, tours: 1, reposEntreToursS: 0, type };
    default:
      return { exercices: n, travailS: 40, reposS: 20, tours: 3, reposEntreToursS: 60, type };
  }
}

type Cle = Exclude<keyof ConfigMinuteur, 'type'>;
type Champ = { cle: Cle; libelle: string; min: number; max: number; minutes?: boolean };

const CHAMPS: Record<TypeChrono, Champ[]> = {
  tabata: [
    { cle: 'travailS', libelle: 'Effort (s)', min: 5, max: 600 },
    { cle: 'reposS', libelle: 'Repos (s)', min: 0, max: 600 },
    { cle: 'exercices', libelle: 'Intervalles', min: 1, max: 30 },
    { cle: 'tours', libelle: 'Tours', min: 1, max: 20 },
    { cle: 'reposEntreToursS', libelle: 'Repos entre les tours (s)', min: 0, max: 600 },
  ],
  emom: [
    { cle: 'tours', libelle: 'Nombre de minutes', min: 1, max: 60 },
    { cle: 'travailS', libelle: 'Durée d’un tour (s)', min: 15, max: 600 },
  ],
  amrap: [{ cle: 'travailS', libelle: 'Durée (min)', min: 1, max: 120, minutes: true }],
  fortime: [{ cle: 'travailS', libelle: 'Temps limite (min)', min: 1, max: 120, minutes: true }],
  intervalles: [
    { cle: 'exercices', libelle: 'Intervalles par tour', min: 1, max: 30 },
    { cle: 'travailS', libelle: 'Effort (s)', min: 5, max: 3600 },
    { cle: 'reposS', libelle: 'Repos (s)', min: 0, max: 3600 },
    { cle: 'tours', libelle: 'Tours', min: 1, max: 60 },
    { cle: 'reposEntreToursS', libelle: 'Repos entre les tours (s)', min: 0, max: 3600 },
  ],
};

const typeDe = (c?: ConfigMinuteur): TypeChrono | 'aucun' => (c ? (c.type ?? 'intervalles') : 'aucun');

/** Le réglage est valide quand chaque champ est un entier dans ses bornes. */
export const chronoValide = (c?: ConfigMinuteur) =>
  !c || CHAMPS[c.type ?? 'intervalles'].every((ch) => Number.isInteger(c[ch.cle]) && c[ch.cle] >= (ch.minutes ? ch.min * 60 : ch.min) && c[ch.cle] <= (ch.minutes ? ch.max * 60 : ch.max));

export function ChoixChrono({ valeur, nbExercices, onChange }: { valeur?: ConfigMinuteur; nbExercices: number; onChange: (c: ConfigMinuteur | undefined) => void }) {
  const type = typeDe(valeur);
  // Saisies en texte : une case vidée pendant la frappe ne doit pas sauter à une valeur.
  const [textes, setTextes] = useState<Partial<Record<Cle, string>>>({});
  const info = TYPES.find((t) => t.cle === type)!;

  const choisir = (t: TypeChrono | 'aucun') => {
    setTextes({});
    onChange(t === 'aucun' ? undefined : chronoParDefaut(t, nbExercices));
  };

  return (
    <View style={{ gap: 8 }}>
      <Text style={ts.titreChamp}>Chrono du bloc</Text>
      <Ligne style={{ gap: 6 }}>
        {TYPES.map((t) => (
          <Action key={t.cle} petit libelle={t.nom} variante={type === t.cle ? 'plein' : 'contour'} onPress={() => choisir(t.cle)} />
        ))}
      </Ligne>
      <Text style={ts.doux}>{info.quoi}</Text>
      {valeur && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {CHAMPS[valeur.type ?? 'intervalles'].map((ch) => {
              const brut = valeur[ch.cle];
              const affiche = textes[ch.cle] ?? String(ch.minutes ? brut / 60 : brut);
              const n = Number(affiche);
              const ok = /^\d+$/.test(affiche.trim()) && n >= ch.min && n <= ch.max;
              return (
                <View key={ch.cle} style={{ flexBasis: '45%', flexGrow: 1, minWidth: 0 }}>
                  <Saisie
                    libelle={ch.libelle}
                    valeur={affiche}
                    erreur={ok ? undefined : `Entre ${ch.min} et ${ch.max}`}
                    onChange={(v) => {
                      setTextes({ ...textes, [ch.cle]: v });
                      const x = Number(v);
                      // Une valeur hors bornes reste affichée en erreur et bloque l'enregistrement.
                      onChange({ ...valeur, [ch.cle]: /^\d+$/.test(v.trim()) ? (ch.minutes ? x * 60 : x) : NaN });
                    }}
                  />
                </View>
              );
            })}
          </View>
          {chronoValide(valeur) && <Text style={ts.doux}>Le client verra : Chrono · {resumeMinuteur(valeur)}</Text>}
        </>
      )}
    </View>
  );
}
