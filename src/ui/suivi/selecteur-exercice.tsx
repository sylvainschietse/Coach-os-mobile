// Progrès › Ma force (client) et Fiche client › Suivi (coach) : retrouver vite un exercice. Une recherche, et en dessous
// les exercices qu'on regarde le plus souvent, à un toucher. Remplace la ligne d'exercices qu'il fallait faire défiler
// un par un. Les consultations sont comptées sur l'appareil, pour chaque client.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Search, X } from '@/ui/icones';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { chercherExercices, derniereFois, suggestionsExercices, type Consultations, type ExerciceSuivi } from '@/domain/recherche-exercices';
import { dateCourte } from '@/domain/suivi-periode';

import { Puce } from '../composants';
import { couleurs, espace, polices } from '../theme';

/** Au-delà, la liste demande d'affiner la recherche plutôt que de repousser la courbe très loin. */
const MAX_LISTE = 12;

/**
 * Les consultations d'exercices pour ce client sur cet appareil, et de quoi en ajouter une. `cle` distingue le client
 * qui se regarde lui-même du coach qui regarde son client.
 */
export function useConsultations(cle: string) {
  const stockage = `consultations-exercices-${cle}`;
  const [consultations, setConsultations] = useState<Consultations>();
  useEffect(() => {
    let annule = false;
    AsyncStorage.getItem(stockage)
      .catch(() => null)
      .then((brut) => {
        if (annule) return;
        try {
          setConsultations(brut ? (JSON.parse(brut) as Consultations) : {});
        } catch {
          setConsultations({});
        }
      });
    return () => {
      annule = true;
    };
  }, [stockage]);
  const noter = useCallback(
    (exerciceId: string) =>
      setConsultations((c) => {
        const suivant = { ...c, [exerciceId]: (c?.[exerciceId] ?? 0) + 1 };
        AsyncStorage.setItem(stockage, JSON.stringify(suivant)).catch(() => {});
        return suivant;
      }),
    [stockage],
  );
  return { consultations, noter };
}

export function SelecteurExercice<T extends ExerciceSuivi>({
  exercices,
  actif,
  consultations,
  onChoisir,
  prenom,
}: {
  exercices: T[];
  actif?: string;
  consultations: Consultations;
  onChoisir: (exerciceId: string) => void;
  /** Côté coach : « Chercher un exercice de Léa ». */
  prenom?: string;
}) {
  const [recherche, setRecherche] = useState('');
  const [ouvert, setOuvert] = useState(false);
  const suggestions = useMemo(() => suggestionsExercices(exercices, consultations, 4), [exercices, consultations]);
  const resultats = useMemo(() => chercherExercices(exercices, recherche, consultations), [exercices, recherche, consultations]);
  if (exercices.length <= 1) return null;
  // Peu d'exercices : les puces suffisent, pas besoin de chercher.
  const avecRecherche = exercices.length > suggestions.length;
  const listeVisible = avecRecherche && (ouvert || recherche.trim() !== '');

  const choisir = (id: string) => {
    onChoisir(id);
    setRecherche('');
    setOuvert(false);
  };
  const fermer = () => {
    setRecherche('');
    setOuvert(false);
  };

  return (
    <View style={{ gap: espace(2) }}>
      {avecRecherche && (
        <View style={[styles.champ, listeVisible && styles.champActif]}>
          <Search size={18} color={listeVisible ? couleurs.texte : couleurs.texteDoux} />
          <TextInput
            accessibilityLabel="Chercher un exercice"
            value={recherche}
            onChangeText={setRecherche}
            onFocus={() => setOuvert(true)}
            placeholder={`Chercher un exercice${prenom ? ` de ${prenom}` : ''} (${exercices.length})`}
            placeholderTextColor={couleurs.texteDoux}
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => resultats[0] && choisir(resultats[0].exerciceId)}
            style={styles.saisie}
          />
          {listeVisible && (
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer la recherche" onPress={fermer} hitSlop={10}>
              <X size={18} color={couleurs.texteDoux} />
            </Pressable>
          )}
        </View>
      )}

      {listeVisible ? (
        <View style={styles.liste}>
          {resultats.length ? (
            resultats.slice(0, MAX_LISTE).map((e, i) => {
              const d = derniereFois(e);
              return (
                <Pressable
                  key={e.exerciceId}
                  accessibilityRole="button"
                  accessibilityHint="Affiche la courbe de cet exercice"
                  onPress={() => choisir(e.exerciceId)}
                  style={({ pressed }) => [styles.ligne, i > 0 && styles.separateur, pressed && { opacity: 0.6 }]}
                >
                  <Text style={[styles.nom, e.exerciceId === actif && { fontFamily: polices.texteGras }]} numberOfLines={2}>
                    {e.nom}
                  </Text>
                  {d && <Text style={styles.date}>{dateCourte(d)}</Text>}
                </Pressable>
              );
            })
          ) : (
            <Text style={[styles.date, { paddingVertical: 12 }]}>Aucun exercice ne correspond à « {recherche.trim()} ».</Text>
          )}
          {resultats.length > MAX_LISTE && (
            <Text style={[styles.date, styles.separateur, { paddingVertical: 10 }]}>
              Et {resultats.length - MAX_LISTE} autre{resultats.length - MAX_LISTE > 1 ? 's' : ''} : tape quelques lettres pour affiner.
            </Text>
          )}
        </View>
      ) : (
        <>
          {avecRecherche && <Text style={styles.kicker}>Les plus regardés</Text>}
          <View style={styles.puces}>
            {suggestions.map((s) => (
              <Puce key={s.exerciceId} libelle={s.nom} actif={s.exerciceId === actif} onPress={() => choisir(s.exerciceId)} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/** Sur le web, Chrome dessine son propre cadre au focus, en double avec le contour du champ. */
const SANS_CONTOUR_WEB = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as object;

const styles = StyleSheet.create({
  champ: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.carte,
  },
  champActif: { borderColor: couleurs.texte },
  saisie: { flex: 1, minHeight: 44, fontFamily: polices.texte, fontSize: 16, color: couleurs.texte, outlineWidth: 0, ...SANS_CONTOUR_WEB },
  liste: { borderRadius: 14, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.carte, paddingHorizontal: 12 },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 48, paddingVertical: 8 },
  separateur: { borderTopWidth: 1, borderTopColor: couleurs.discret },
  nom: { flex: 1, fontFamily: polices.texte, fontSize: 15, color: couleurs.texte },
  date: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux },
  kicker: { fontFamily: polices.texteGras, fontSize: 11, letterSpacing: 1.3, textTransform: 'uppercase', color: couleurs.texteDoux },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) },
});
