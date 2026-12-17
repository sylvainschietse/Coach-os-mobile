// « Allures de course » : à partir de la dernière VMA mesurée, les allures au km de chaque zone et les temps
// prévus sur 5 km, 10 km, semi et marathon. Côté coach (onglet Tests) et côté client (Mes records).
import { StyleSheet, Text, View } from 'react-native';

import { depot } from '@/data';
import { previsions, zonesDe } from '@/domain/allures';
import { vmaActuelle } from '@/domain/allures-client';
import type { TestClient } from '@/domain/tests-client';
import { useCharger } from '@/lib/useCharger';

import { Bouton } from '../composants';
import { SuiviCourse } from './suivi-course';
import { arrondi, couleurs, espace, polices } from '../theme';

const dateLisible = (j: string) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const kmh = (v: number) => `${String(v).replace('.', ',')} km/h`;

export function AlluresCourse({ tests, coach, onFaireTest }: { tests: TestClient[]; coach?: boolean; onFaireTest?: () => void }) {
  const v = vmaActuelle(tests);
  if (!v)
    return coach ? (
      <View style={styles.carte}>
        <Text style={styles.titre}>Allures de course</Text>
        <Text style={styles.doux}>
          Fais un test de VMA (VAMEVAL, 45-15, demi-Cooper…) ou note le chrono d’une course récente : les allures de footing, de seuil et de fractionné se
          calculent toutes seules, et s’affichent dans les séances.
        </Text>
        {onFaireTest && (
          <View style={{ flexDirection: 'row' }}>
            <Bouton variante="discret" libelle="Faire un test de VMA" onPress={onFaireTest} />
          </View>
        )}
      </View>
    ) : null;

  const zones = zonesDe(v.vma);
  const temps = previsions(v.vma);
  return (
    <View style={styles.carte} accessibilityLabel="Allures de course">
      <Text style={styles.titre}>{coach ? 'Allures de course' : 'Mes allures de course'}</Text>
      <Text style={styles.doux}>
        VMA {kmh(v.vma)} · {v.source}, le {dateLisible(v.date)}
      </Text>
      <View style={{ gap: espace(2) }}>
        {zones.map((z) => (
          <View key={z.id} style={styles.zone}>
            <View style={[styles.bande, { backgroundColor: z.couleur }]} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.nom}>
                {z.nom} <Text style={styles.pct}>{`${z.min}–${z.max} % VMA`}</Text>
              </Text>
              <Text style={styles.usage}>{z.usage}</Text>
            </View>
            <Text style={styles.allure}>{z.allure}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.titre, { fontSize: 13, marginTop: espace(2) }]}>Temps possibles</Text>
      <View style={styles.previsions}>
        {temps.map((t) => (
          <View key={t.id} style={styles.prevision}>
            <Text style={styles.usage}>{t.nom}</Text>
            <Text style={styles.temps}>{t.tempsTexte}</Text>
            <Text style={styles.usage}>{t.allure}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.note}>
        Des repères, pas des promesses : il faut l’entraînement de la distance pour tenir ces temps, surtout au semi et au marathon. La plupart des sorties se
        font en endurance fondamentale, là où l’on peut parler.
      </Text>
    </View>
  );
}

/** Côté client : ses allures, si une VMA a été mesurée. */
export function MesAllures({ clientId }: { clientId: string }) {
  const charge = useCharger(() => depot.testsClient(clientId), `mes-allures-${clientId}`);
  if (!charge.donnee) return null;
  return (
    <>
      <AlluresCourse tests={charge.donnee} />
      <SuiviCourse clientId={clientId} tests={charge.donnee} />
    </>
  );
}

const styles = StyleSheet.create({
  carte: { borderRadius: arrondi.carte, padding: espace(4), gap: espace(2), backgroundColor: couleurs.blanc, borderWidth: 1, borderColor: couleurs.bordure },
  titre: { fontFamily: polices.texteGras, fontSize: 15, letterSpacing: 0.5, color: couleurs.texte, textTransform: 'uppercase' },
  doux: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux },
  zone: { flexDirection: 'row', alignItems: 'center', gap: espace(2) },
  bande: { width: 6, alignSelf: 'stretch', borderRadius: 3 },
  nom: { fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte },
  pct: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux },
  usage: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux },
  allure: { fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte, fontVariant: ['tabular-nums'] },
  previsions: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) },
  prevision: { flexGrow: 1, flexBasis: 120, borderRadius: 10, padding: espace(2), backgroundColor: 'rgba(237,239,242,0.6)', gap: 2 },
  temps: { fontFamily: polices.texteGras, fontSize: 18, color: couleurs.texte, fontVariant: ['tabular-nums'] },
  note: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux, fontStyle: 'italic' },
});
