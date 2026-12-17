// Catalogue des tests physiques : une recherche, les familles en couleur, et une carte par test (ce qu'il mesure,
// sa durée, son public, et s'il a un chrono ou des bips intégrés).
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FAMILLES_TEST, chercherTests, familleTest, type FamilleTest, type ProtocoleTest } from '@/domain/tests-physiques';
import { etatA11y } from '@/lib/accessibilite';

import { ChevronRight, Clock, Search, Timer, Volume2 } from '../icones';
import { arrondi, couleurs, espace, polices } from '../theme';
import { IllustrationFamille } from './illustrations';

export function CatalogueTests({ onChoisir, faits }: { onChoisir: (t: ProtocoleTest) => void; faits?: Set<string> }) {
  const [texte, setTexte] = useState('');
  const [famille, setFamille] = useState<FamilleTest>();
  const liste = useMemo(() => chercherTests(texte, famille), [texte, famille]);
  const groupes = FAMILLES_TEST.map((f) => ({ f, tests: liste.filter((t) => t.famille === f.id) })).filter((g) => g.tests.length);

  return (
    <View style={{ gap: espace(4) }}>
      <View style={styles.recherche}>
        <Search size={18} color={couleurs.texteDoux} />
        <TextInput
          accessibilityLabel="Chercher un test"
          value={texte}
          onChangeText={setTexte}
          placeholder="Chercher : VMA, gainage, senior, plis…"
          placeholderTextColor={couleurs.suggestion}
          style={styles.rechercheSaisie}
        />
      </View>
      <View style={styles.familles}>
        {FAMILLES_TEST.map((f) => {
          const actif = famille === f.id;
          const n = chercherTests(texte, f.id).length;
          return (
            <Pressable
              key={f.id}
              accessibilityRole="button"
              accessibilityLabel={`${f.libelle}, ${n} tests`}
              {...etatA11y({ selected: actif })}
              onPress={() => setFamille(actif ? undefined : f.id)}
              style={({ pressed }) => [styles.tuile, { backgroundColor: actif ? f.couleur : f.clair }, pressed && { transform: [{ scale: 0.97 }] }]}
            >
              <IllustrationFamille famille={f.id} couleur={actif ? couleurs.blanc : f.couleur} taille={52} />
              <Text style={[styles.tuileNom, { color: actif ? couleurs.blanc : f.couleur }]} numberOfLines={2}>
                {f.libelle}
              </Text>
              <Text style={[styles.tuileNombre, { color: actif ? couleurs.blanc : couleurs.texteDoux }]}>{n} tests</Text>
            </Pressable>
          );
        })}
      </View>
      {famille && (
        <Pressable accessibilityRole="button" onPress={() => setFamille(undefined)} style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
          <Text style={styles.toutes}>Voir toutes les familles · {chercherTests(texte).length} tests</Text>
        </Pressable>
      )}
      {groupes.length === 0 && <Text style={styles.vide}>Aucun test ne correspond à « {texte} ».</Text>}
      {groupes.map(({ f, tests }) => (
        <View key={f.id} style={{ gap: espace(2) }}>
          <View style={[styles.groupeTitre, { backgroundColor: f.clair }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.groupeNom, { color: f.couleur }]}>{f.libelle}</Text>
              <Text style={styles.groupeResume}>{f.resume}</Text>
            </View>
            <IllustrationFamille famille={f.id} couleur={f.couleur} taille={64} />
          </View>
          {tests.map((t) => (
            <CarteTest key={t.id} t={t} fait={faits?.has(t.id)} onPress={() => onChoisir(t)} />
          ))}
        </View>
      ))}
    </View>
  );
}

function CarteTest({ t, fait, onPress }: { t: ProtocoleTest; fait?: boolean; onPress: () => void }) {
  const f = familleTest(t.famille);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.nom}. ${t.objectif}`} onPress={onPress} style={({ pressed }) => [styles.carte, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}>
      <View style={[styles.bande, { backgroundColor: f.couleur }]} />
      <View style={{ flex: 1, gap: espace(1), paddingVertical: espace(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(2), flexWrap: 'wrap' }}>
          <Text style={styles.nom}>{t.nom}</Text>
          {fait && (
            <View style={[styles.badge, { backgroundColor: couleurs.vertClair }]}>
              <Text style={[styles.badgeTexte, { color: couleurs.vert }]}>Déjà fait</Text>
            </View>
          )}
        </View>
        <Text style={styles.objectif} numberOfLines={2}>
          {t.objectif}
        </Text>
        <View style={styles.badges}>
          <View style={styles.badge}>
            <Clock size={12} color={couleurs.texteDoux} />
            <Text style={styles.badgeTexte}>{t.duree} min</Text>
          </View>
          {t.niveau !== 'tous' && (
            <View style={styles.badge}>
              <Text style={styles.badgeTexte}>{t.niveau}</Text>
            </View>
          )}
          {t.bips && (
            <View style={[styles.badge, { backgroundColor: f.clair }]}>
              <Volume2 size={12} color={f.couleur} />
              <Text style={[styles.badgeTexte, { color: f.couleur }]}>Bips intégrés</Text>
            </View>
          )}
          {(t.chrono || t.metronome) && !t.bips && (
            <View style={[styles.badge, { backgroundColor: f.clair }]}>
              <Timer size={12} color={f.couleur} />
              <Text style={[styles.badgeTexte, { color: f.couleur }]}>{t.metronome ? 'Métronome' : 'Chrono'}</Text>
            </View>
          )}
        </View>
      </View>
      <ChevronRight size={18} color={couleurs.texteDoux} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  recherche: { flexDirection: 'row', alignItems: 'center', gap: espace(2), borderWidth: 1, borderColor: couleurs.saisie, borderRadius: arrondi.controle, paddingHorizontal: espace(3), backgroundColor: couleurs.carte },
  rechercheSaisie: { flex: 1, minHeight: 44, fontFamily: polices.texte, fontSize: 15, color: couleurs.texte },
  familles: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) },
  tuile: { flexGrow: 1, flexBasis: 96, maxWidth: 160, borderRadius: arrondi.carte, padding: espace(3), alignItems: 'center', gap: 4 },
  tuileNom: { fontFamily: polices.texteGras, fontSize: 13, textAlign: 'center' },
  tuileNombre: { fontFamily: polices.texte, fontSize: 11 },
  toutes: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.texte, textDecorationLine: 'underline' },
  groupeTitre: { flexDirection: 'row', alignItems: 'center', gap: espace(3), marginTop: espace(3), borderRadius: arrondi.carte, paddingLeft: espace(4), paddingRight: espace(2), paddingVertical: espace(2) },
  groupeNom: { fontFamily: polices.titre, fontSize: 26, letterSpacing: 0.5 },
  groupeResume: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux },
  carte: { flexDirection: 'row', alignItems: 'center', gap: espace(3), backgroundColor: couleurs.carte, borderRadius: arrondi.carte, borderWidth: 1, borderColor: couleurs.bordure, overflow: 'hidden', paddingRight: espace(3) },
  bande: { width: 6, alignSelf: 'stretch' },
  nom: { fontFamily: polices.texteGras, fontSize: 16, color: couleurs.texte },
  objectif: { fontFamily: polices.texte, fontSize: 13, lineHeight: 18, color: couleurs.texteDoux },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(1), marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: couleurs.discret },
  badgeTexte: { fontFamily: polices.texteMoyen, fontSize: 11, color: couleurs.texteDoux },
  vide: { fontFamily: polices.texte, fontSize: 14, color: couleurs.texteDoux },
});
