// Ce que le client a couru : volume des 8 dernières semaines, sorties qui montent trop vite (+10 %),
// et chronos plus rapides que sa VMA actuelle (le coach la met à jour d'un appui).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { depot } from '@/data';
import { activites } from '@/data/activites';
import { entrainement } from '@/data/entrainement';
import { dureeCourse } from '@/domain/allures';
import { vmaActuelle } from '@/domain/allures-client';
import { aujourdhuiParis } from '@/domain/entrainement';
import { alertesSortieLongue, chronosPrometteurs, sortiesCourse, volumeParSemaine, type ChronoPrometteur } from '@/domain/suivi-course';
import type { TestClient } from '@/domain/tests-client';
import { nouvelId } from '@/lib/identifiant';
import { useCharger } from '@/lib/useCharger';

import { Bouton } from '../composants';
import { arrondi, couleurs, espace, polices } from '../theme';

const jourCourt = (j: string) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const virgule = (n: number) => String(n).replace('.', ',');

export function SuiviCourse({ clientId, tests, coach, onTestAjoute }: { clientId: string; tests: TestClient[]; coach?: boolean; onTestAjoute?: () => void }) {
  const donnees = useCharger(async () => {
    const [realisations, montre] = await Promise.all([
      (coach ? entrainement.resultats(clientId).then((r) => r.realisations) : entrainement.espaceClient(clientId).then((e) => e.realisations)).catch(() => []),
      activites.liste(clientId, 200).catch(() => []),
    ]);
    return sortiesCourse(realisations, montre);
  }, `suivi-course-${clientId}`);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState('');
  const sorties = donnees.donnee;
  if (!sorties?.length) return null;

  const jour = aujourdhuiParis();
  const semaines = volumeParSemaine(sorties, jour, 8);
  const max = Math.max(1, ...semaines.map((s) => s.minutes));
  const alertes = alertesSortieLongue(sorties, jour);
  const v = vmaActuelle(tests);
  const chronos = chronosPrometteurs(sorties, v?.vma, v?.date ?? '0000-00-00', jour).slice(0, coach ? 3 : 1);
  const derniere = semaines.at(-1)!;

  const utiliser = async (c: ChronoPrometteur) => {
    setEnCours(c.sortie.jour);
    setErreur('');
    try {
      await depot.enregistrerTestClient({
        id: nouvelId(),
        clientId,
        date: c.sortie.jour,
        mesures: {},
        protocoles: [{ protocole: 'chrono-course', valeurs: { distance: Math.round(c.sortie.distanceM!), temps: Math.round(c.sortie.dureeS) }, profil: {}, notes: `Depuis : ${c.sortie.titre}` }],
      });
      onTestAjoute?.();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setEnCours(null);
    }
  };

  return (
    <View style={styles.carte} accessibilityLabel="Course à pied : volume et alertes">
      <Text style={styles.titre}>{coach ? 'Volume de course' : 'Ma course, semaine par semaine'}</Text>
      <Text style={styles.doux}>
        Cette semaine : {derniere.minutes} min{derniere.km ? ` · ${virgule(derniere.km)} km` : ''} · {derniere.sorties} sortie{derniere.sorties > 1 ? 's' : ''}
      </Text>
      <View style={styles.barres} accessibilityRole="list">
        {semaines.map((s, i) => (
          <View
            key={s.lundi}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Semaine du ${jourCourt(s.lundi)} : ${s.minutes} minutes${s.km ? `, ${virgule(s.km)} kilomètres` : ''}`}
            style={styles.colonne}
          >
            <Text style={styles.valeur}>{s.minutes || ''}</Text>
            <View style={styles.piste}>
              <View style={[styles.barre, { height: `${(s.minutes / max) * 100}%`, opacity: i === semaines.length - 1 ? 1 : 0.55 }]} />
            </View>
            <Text style={styles.axe}>{jourCourt(s.lundi)}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.note}>Minutes courues par semaine (séances notées et sorties de la montre), semaine en cours à droite.</Text>

      {alertes.map((a) => (
        <View key={`${a.sortie.jour}-${a.sortie.dureeS}`} style={styles.alerte} accessibilityRole="alert">
          <Text style={styles.alerteTitre}>⚠ Sortie du {jourCourt(a.sortie.jour)} : +{a.hausse} %</Text>
          <Text style={styles.alerteTexte}>
            {a.mesure === 'km' ? `${virgule(Math.round(a.sortie.distanceM! / 100) / 10)} km` : `${Math.round(a.sortie.dureeS / 60)} min`}, contre {virgule(a.avant)}{' '}
            {a.mesure} au plus long le mois d’avant. Au-delà de 10 % de plus, le risque de blessure augmente (Frandsen et al., BJSM 2025).
            {coach ? '' : ' Reste sur cette distance la semaine prochaine.'}
          </Text>
        </View>
      ))}

      {chronos.map((c) => (
        <View key={`${c.sortie.jour}-${c.sortie.dureeS}`} style={styles.chrono}>
          <Text style={styles.chronoTitre}>
            {jourCourt(c.sortie.jour)} : {virgule(Math.round(c.sortie.distanceM! / 100) / 10)} km en {dureeCourse(c.sortie.dureeS)} ({c.allure} /km)
          </Text>
          <Text style={styles.doux}>
            {coach
              ? `Ce chrono donne une VMA d’au moins ${virgule(c.vma)} km/h${v ? ` (actuelle : ${virgule(v.vma)})` : ''}. Si la course était faite à fond, mets la VMA à jour : les allures suivront.`
              : `Ta VMA a peut-être monté (environ ${virgule(c.vma)} km/h). Ton coach peut la mettre à jour.`}
          </Text>
          {coach && (
            <View style={{ flexDirection: 'row' }}>
              <Bouton
                variante="discret"
                libelle={enCours === c.sortie.jour ? 'Enregistrement…' : `Mettre la VMA à ${virgule(c.vma)} km/h`}
                desactive={!!enCours}
                onPress={() => void utiliser(c)}
              />
            </View>
          )}
        </View>
      ))}
      {!!erreur && (
        <Text accessibilityRole="alert" style={styles.erreur}>
          {erreur}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { borderRadius: arrondi.carte, padding: espace(4), gap: espace(2), backgroundColor: couleurs.blanc, borderWidth: 1, borderColor: couleurs.bordure },
  titre: { fontFamily: polices.texteGras, fontSize: 15, letterSpacing: 0.5, color: couleurs.texte, textTransform: 'uppercase' },
  doux: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux },
  barres: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 120 },
  colonne: { flex: 1, alignItems: 'center', gap: 2, height: '100%' },
  piste: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  barre: { width: '100%', minHeight: 0, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: couleurs.rougeMarque },
  valeur: { fontFamily: polices.texte, fontSize: 11, color: couleurs.texteDoux, fontVariant: ['tabular-nums'] },
  axe: { fontFamily: polices.texte, fontSize: 10, color: couleurs.texteDoux },
  note: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux, fontStyle: 'italic' },
  alerte: { borderRadius: 10, padding: espace(2), backgroundColor: '#FFF7E6', borderWidth: 1, borderColor: '#F5C26B', gap: 2 },
  alerteTitre: { fontFamily: polices.texteGras, fontSize: 14, color: '#7A4B00' },
  alerteTexte: { fontFamily: polices.texte, fontSize: 13, color: '#7A4B00' },
  chrono: { borderRadius: 10, padding: espace(2), backgroundColor: 'rgba(237,239,242,0.6)', gap: 4 },
  chronoTitre: { fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte, fontVariant: ['tabular-nums'] },
  erreur: { fontFamily: polices.texte, fontSize: 13, color: couleurs.rouge },
});
