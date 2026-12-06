// Petits morceaux partagés par les écrans de tests physiques : couleurs des niveaux, pastille, carte de résultats.
import { StyleSheet, Text, View } from 'react-native';

import { LIBELLE_NIVEAU, resultatLisible, type Niveau, type ProtocoleTest, type Resultat } from '@/domain/tests-physiques';

import { arrondi, couleurs, espace, polices } from '../theme';

export const COULEUR_NIVEAU: Record<Niveau, { fort: string; clair: string }> = {
  excellent: { fort: '#13773F', clair: '#E3F5EA' },
  bon: { fort: '#3D8B2F', clair: '#EEF7E6' },
  moyen: { fort: '#A86A00', clair: '#FFF4DC' },
  faible: { fort: '#C2410C', clair: '#FFF1E6' },
  alerte: { fort: '#C3181E', clair: '#FEF1F1' },
};

export function PastilleNiveau({ niveau, petite }: { niveau: Niveau; petite?: boolean }) {
  const c = COULEUR_NIVEAU[niveau];
  return (
    <View style={[styles.pastille, { backgroundColor: c.clair }, petite && { paddingVertical: 2, paddingHorizontal: 8 }]}>
      <View style={[styles.point, { backgroundColor: c.fort }]} />
      <Text style={[styles.pastilleTexte, { color: c.fort }, petite && { fontSize: 11 }]}>{LIBELLE_NIVEAU[niveau]}</Text>
    </View>
  );
}

/** Jauge en 4 cases (à travailler → excellent) : le niveau se lit d'un coup d'œil. */
export function Jauge({ niveau }: { niveau?: Niveau }) {
  const ordre: Niveau[] = ['faible', 'moyen', 'bon', 'excellent'];
  const rang = niveau === 'alerte' ? 0 : niveau ? ordre.indexOf(niveau) : -1;
  return (
    <View style={styles.jauge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ordre.map((n, i) => (
        <View key={n} style={[styles.jaugeCase, { backgroundColor: i <= rang ? COULEUR_NIVEAU[niveau === 'alerte' ? 'alerte' : n].fort : couleurs.discret }]} />
      ))}
    </View>
  );
}

export type Evolution = { ecart: number; mieux: boolean; date: string; unite?: string };

/** Le grand résultat : chiffre, niveau, jauge, repère et écart avec la dernière fois. */
export function ResultatPrincipal({ r, evolution }: { r: Resultat; evolution?: Evolution }) {
  const c = r.niveau ? COULEUR_NIVEAU[r.niveau] : { fort: couleurs.texte, clair: couleurs.fond };
  return (
    <View style={[styles.principal, { backgroundColor: c.clair }]}>
      <Text style={styles.principalLibelle}>{r.libelle}</Text>
      <Text style={[styles.principalValeur, { color: c.fort }]}>{resultatLisible(r)}</Text>
      {r.niveau && (
        <View style={{ alignItems: 'center', gap: espace(2), alignSelf: 'stretch' }}>
          <PastilleNiveau niveau={r.niveau} />
          <Jauge niveau={r.niveau} />
        </View>
      )}
      {!!r.repere && <Text style={styles.repere}>{r.repere}</Text>}
      {evolution && evolution.ecart !== 0 && (
        <Text style={[styles.evolution, { color: evolution.mieux ? couleurs.vert : couleurs.orange }]}>
          {evolution.ecart > 0 ? '▲' : '▼'} {evolution.ecart > 0 ? '+' : ''}
          {evolution.ecart.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
          {evolution.unite ? ` ${evolution.unite}` : ''} depuis le {new Date(`${evolution.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
          {evolution.mieux ? ' · en progrès' : ''}
        </Text>
      )}
      {evolution && evolution.ecart === 0 && <Text style={styles.evolution}>Identique à la dernière fois.</Text>}
    </View>
  );
}

export function ResultatsSecondaires({ resultats }: { resultats: Resultat[] }) {
  if (!resultats.length) return null;
  return (
    <View style={styles.secondaires}>
      {resultats.map((r, i) => (
        <View key={`${r.libelle}-${i}`} style={[styles.ligne, i > 0 && styles.ligneBord]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.ligneLibelle}>{r.libelle}</Text>
            {!!r.repere && <Text style={styles.ligneRepere}>{r.repere}</Text>}
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text style={styles.ligneValeur}>{resultatLisible(r)}</Text>
            {r.niveau && <PastilleNiveau niveau={r.niveau} petite />}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Écart avec un résultat précédent, dans le sens du progrès du test. */
export function evolution(t: ProtocoleTest, actuel: Resultat | undefined, avant: { date: string; r: Resultat | undefined } | undefined): Evolution | undefined {
  if (!actuel || !avant?.r || avant.r.libelle !== actuel.libelle) return undefined;
  const ecart = Math.round((actuel.valeur - avant.r.valeur) * 100) / 100;
  return { ecart, mieux: t.mieux === 'haut' ? ecart > 0 : ecart < 0, date: avant.date, unite: actuel.unite };
}

const styles = StyleSheet.create({
  pastille: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, alignSelf: 'center' },
  point: { width: 8, height: 8, borderRadius: 4 },
  pastilleTexte: { fontFamily: polices.texteGras, fontSize: 13 },
  jauge: { flexDirection: 'row', gap: 4, alignSelf: 'stretch', maxWidth: 240, width: '100%', marginHorizontal: 'auto' },
  jaugeCase: { flex: 1, height: 6, borderRadius: 3 },
  principal: { borderRadius: arrondi.carte, padding: espace(5), alignItems: 'center', gap: espace(2) },
  principalLibelle: { fontFamily: polices.texteGras, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase', color: couleurs.texteDoux, textAlign: 'center' },
  principalValeur: { fontFamily: polices.titre, fontSize: 52, lineHeight: 56, textAlign: 'center' },
  repere: { fontFamily: polices.texte, fontSize: 14, color: couleurs.texte, textAlign: 'center' },
  evolution: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.texteDoux, textAlign: 'center' },
  secondaires: { borderRadius: arrondi.carte, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.carte },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espace(3), padding: espace(3) },
  ligneBord: { borderTopWidth: 1, borderTopColor: couleurs.bordure },
  ligneLibelle: { fontFamily: polices.texteMoyen, fontSize: 14, color: couleurs.texte },
  ligneRepere: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux },
  ligneValeur: { fontFamily: polices.chiffres, fontSize: 15, color: couleurs.texte },
});
