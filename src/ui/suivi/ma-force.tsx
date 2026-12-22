// Progrès › Ma force : le client voit ses charges monter, exercice par exercice, sur une semaine, un mois ou une année
// qu'il remonte avec ‹ ›. Les mêmes courbes que le coach dans Fiche client › Suivi › Force (domain/force), lues dans les
// séances que le client a notées.
import { ChevronLeft, ChevronRight } from '@/ui/icones';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { activites } from '@/data/activites';
import { entrainement } from '@/data/entrainement';
import { aujourdhuiParis } from '@/domain/entrainement';
import { depuisLeDebut, exercicesDeLaPeriode, forceSurPeriode, chargeEtReps, meilleurRm, phraseProgres, serieForce, signeForce, type PointForce, type SerieForce } from '@/domain/force';
import { formaterNombre } from '@/domain/suivi';
import { suggestionsExercices } from '@/domain/recherche-exercices';
import { courbesExercices } from '@/domain/suivi-entrainement';
import { dateCourte, decaler, fenetre, PERIODES, peutAvancer, type Periode } from '@/domain/suivi-periode';
import { etatA11y } from '@/lib/accessibilite';
import { useCharger } from '@/lib/useCharger';

import { Carte, Chargement, Erreur, SousTitre, Texte } from '../composants';
import { couleurs, espace, polices, univers } from '../theme';
import { Courbe } from './courbe';
import { SelecteurExercice, useConsultations } from './selecteur-exercice';

const BLEU = univers.bleu;
/** Pas de « Jour » ici : une courbe d'un seul jour ne montre rien. */
const PERIODES_CLIENT = PERIODES.filter((p) => p.cle !== 'jour');

/**
 * pourCoach : la même vue ouverte par le coach depuis Fiche client › Suivi › Force, avec le prénom du client à la place
 * du « tu ».
 */
export function MaForce({ clientId, pourCoach }: { clientId: string; pourCoach?: { prenom: string } }) {
  const prenom = pourCoach?.prenom.trim() || (pourCoach ? 'ton client' : undefined);
  const aujourdhui = aujourdhuiParis();
  const { donnee, erreur, recharger } = useCharger(async () => {
    // Les séances du programme, et celles notées hors programme (activités libres) avec leurs exercices.
    const [e, libres] = await Promise.all([entrainement.espaceClient(clientId), activites.liste(clientId, 500).catch(() => [])]);
    // Les exercices où le client a le plus progressé d'abord : c'est ce qu'il a envie de voir.
    const gain = (s: SerieForce) => depuisLeDebut(s.points)?.gain ?? 0;
    return courbesExercices(e.realisations, libres)
      .map(serieForce)
      .filter((s) => s.points.length)
      .sort((a, b) => (a.mesure === 'charge' ? 0 : 1) - (b.mesure === 'charge' ? 0 : 1) || gain(b) - gain(a));
  }, `ma-force-${pourCoach ? 'coach-' : ''}${clientId}`);
  const [periode, setPeriode] = useState<Periode>('mois');
  const [ancre, setAncre] = useState(aujourdhui);
  const [choix, setChoix] = useState<string>();
  const { consultations, noter } = useConsultations(`${pourCoach ? 'coach' : 'moi'}-${clientId}`);
  /** Pour un exercice chargé : la charge soulevée, ou le max estimé (1RM) qu'on en déduit. */
  const [vue, setVue] = useState<'charge' | 'rm'>('charge');
  const f = useMemo(() => fenetre(periode, ancre), [periode, ancre]);
  const avancer = peutAvancer(periode, ancre, aujourdhui);

  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;
  if (!donnee) return <Chargement />;
  if (!donnee.length)
    return (
      <Carte>
        <SousTitre>{prenom ? 'Pas encore de courbe' : 'Tes courbes arrivent bientôt'}</SousTitre>
        <Texte doux>
          {prenom
            ? `Dès que ${prenom} notera ses charges ou ses répétitions en séance, chaque exercice aura sa courbe ici.`
            : 'Note tes charges ou tes répétitions pendant tes séances : chaque exercice aura sa courbe ici, et tu verras ta force monter.'}
        </Texte>
      </Carte>
    );

  const series = exercicesDeLaPeriode(donnee, f.debut, f.fin);
  // Sans choix, on ouvre sur l'exercice le plus regardé (au début, le premier de la liste, comme avant).
  const premier = suggestionsExercices(series, consultations ?? {}, 1)[0];
  const serie = series.find((s) => s.exerciceId === (choix ?? premier?.exerciceId)) ?? series[0];
  const avecRm = serie.mesure === 'charge' && serie.points.some((p) => p.rm !== undefined);
  const enRm = avecRm && vue === 'rm';
  // En max estimé, la courbe suit le 1RM du jour au lieu de la charge.
  const points: PointForce[] = enRm ? serie.points.flatMap((p) => (p.rm === undefined ? [] : [{ date: p.date, valeur: p.rm }])) : serie.points;
  const { dedans, meilleur, jourMeilleur, avant, ecart } = forceSurPeriode(points, f.debut, f.fin);
  const rmPeriode = enRm ? undefined : meilleurRm(dedans);
  const debut = depuisLeDebut(points)!;
  const texteValeur = (p: PointForce) => (enRm ? `${formaterNombre(p.valeur)} kg (estimé)` : chargeEtReps(p.valeur, serie.unite, p.repetitions));
  const enProgres = donnee.filter((s) => (depuisLeDebut(s.points)?.gain ?? 0) > 0).length;

  return (
    <View style={{ gap: espace(4) }}>
      <View style={styles.bandeau}>
        <Text style={styles.kicker}>Depuis le début</Text>
        <Text style={styles.chiffre}>
          {enProgres} / {donnee.length}
        </Text>
        <Text style={styles.bandeauTexte}>
          {enProgres
            ? `${prenom ? `${prenom} a` : 'Tu as'} progressé sur ${enProgres} exercice${enProgres > 1 ? 's' : ''} sur ${donnee.length} depuis ${prenom ? 'sa' : 'ta'} première séance.`
            : prenom
              ? 'Pas encore de progrès mesurable : il faut le même exercice noté au moins deux fois.'
              : 'Refais tes exercices en notant tes charges : la progression s’affichera ici.'}
        </Text>
      </View>

      <View accessibilityRole="tablist" style={styles.segments}>
        {PERIODES_CLIENT.map((p) => (
          <Pressable
            key={p.cle}
            accessibilityRole="tab"
            {...etatA11y({ selected: periode === p.cle }, 'tab')}
            onPress={() => setPeriode(p.cle)}
            style={[styles.segment, periode === p.cle && styles.segmentActif]}
          >
            <Text style={[styles.segmentTexte, periode === p.cle && { color: couleurs.blanc }]}>{p.libelle}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel="Période précédente" onPress={() => setAncre(decaler(periode, ancre, -1))} style={styles.fleche}>
          <ChevronLeft size={20} color={couleurs.texte} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.periode} aria-live="polite">
            {f.titre}
          </Text>
          {f.fin < aujourdhui && (
            <Pressable accessibilityRole="button" onPress={() => setAncre(aujourdhui)} hitSlop={8}>
              <Text style={styles.lien}>Revenir à aujourd’hui</Text>
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Période suivante"
          {...etatA11y({ disabled: !avancer })}
          disabled={!avancer}
          onPress={() => setAncre(decaler(periode, ancre, 1))}
          style={[styles.fleche, !avancer && { opacity: 0.35 }]}
        >
          <ChevronRight size={20} color={couleurs.texte} />
        </Pressable>
      </View>

      {/* Une recherche et les exercices les plus regardés : plus besoin de faire défiler la liste un par un. */}
      <SelecteurExercice
        exercices={series}
        actif={serie.exerciceId}
        consultations={consultations ?? {}}
        prenom={prenom}
        onChoisir={(id) => {
          setChoix(id);
          noter(id);
        }}
      />

      <Carte>
        <Text style={styles.nom}>{serie.nom}</Text>
        {avecRm && (
          <View accessibilityRole="tablist" style={styles.vues}>
            {(
              [
                { cle: 'charge', libelle: 'Charge soulevée' },
                { cle: 'rm', libelle: 'Max estimé' },
              ] as const
            ).map((v) => (
              <Pressable
                key={v.cle}
                accessibilityRole="tab"
                {...etatA11y({ selected: vue === v.cle }, 'tab')}
                onPress={() => setVue(v.cle)}
                style={[styles.vue, vue === v.cle && styles.vueActive]}
              >
                <Text style={[styles.vueTexte, vue === v.cle && { color: BLEU.fonce }]}>{v.libelle}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {dedans.length ? (
          <>
            <Text style={styles.libelle}>{enRm ? 'max estimé (1RM) sur la période' : `${serie.libelle} sur la période`}</Text>
            <Text style={styles.grand}>
              {formaterNombre(meilleur)} <Text style={styles.unite}>{serie.unite}</Text>
              {!enRm && jourMeilleur?.repetitions ? <Text style={styles.unite}>{` × ${jourMeilleur.repetitions} rép.`}</Text> : null}
            </Text>
            {rmPeriode && (
              <Pressable accessibilityRole="button" onPress={() => setVue('rm')} hitSlop={6}>
                <Text style={styles.rm}>
                  Max estimé : <Text style={{ fontFamily: polices.texteGras }}>{formaterNombre(rmPeriode.rm)} kg</Text> sur une répétition
                </Text>
              </Pressable>
            )}
            {ecart !== undefined && (
              <Text style={[styles.ecart, { color: ecart > 0 ? couleurs.vert : couleurs.texteDoux }]}>
                {signeForce(ecart, serie.unite) === '='
                  ? 'Stable par rapport à la fois d’avant'
                  : `${signeForce(ecart, serie.unite)} ${avant ? 'par rapport à la fois d’avant' : 'depuis le début de la période'}`}
              </Text>
            )}
            <Courbe
              points={dedans}
              unite={serie.unite}
              libelle={`${serie.nom}, ${enRm ? 'max estimé' : serie.libelle}`}
              couleur={BLEU.accent}
              texteValeur={(i) => texteValeur(dedans[i])}
            />
            {enRm && (
              <Texte doux style={{ fontSize: 13 }}>
                Estimation de ce que {prenom ?? 'tu'} pourrai{prenom ? 't' : 's'} soulever une seule fois, calculée d’après {prenom ? 'sa' : 'ta'} meilleure série du jour (formule d’Epley). Plus fiable sous
                10 répétitions : ce n’est pas un test à faire seul.
              </Texte>
            )}
          </>
        ) : (
          <Texte doux>
            Pas fait sur cette période.
            {avant ? ` Dernière fois le ${dateCourte(avant.date)} : ${texteValeur(avant)}.` : ''}
          </Texte>
        )}
        <View style={styles.depuis}>
          <Texte style={{ fontSize: 14 }}>{phraseProgres(serie, debut, dateCourte, prenom)}</Texte>
        </View>
      </Carte>
      <Texte doux style={{ fontSize: 13 }}>
        Chaque point, c’est {prenom ? 'sa' : 'ta'} meilleure série du jour. Touche un point pour voir la charge et les répétitions.
      </Texte>
    </View>
  );
}

const styles = StyleSheet.create({
  bandeau: { borderRadius: 22, padding: 18, gap: 4, backgroundColor: BLEU.fonce },
  kicker: { fontFamily: polices.texteGras, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' },
  chiffre: { fontFamily: polices.titre, fontSize: 44, lineHeight: 46, color: couleurs.blanc, letterSpacing: 1 },
  bandeauTexte: { fontFamily: polices.texte, fontSize: 14, color: 'rgba(255,255,255,0.92)' },
  segments: { flexDirection: 'row', backgroundColor: couleurs.discret, borderRadius: 14, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmentActif: { backgroundColor: BLEU.fonce },
  segmentTexte: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.texte },
  navigation: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fleche: { width: 44, height: 44, borderRadius: 12, backgroundColor: couleurs.carte, borderWidth: 1, borderColor: couleurs.bordure, alignItems: 'center', justifyContent: 'center' },
  periode: { fontFamily: polices.texteGras, fontSize: 16, color: couleurs.texte, textAlign: 'center' },
  lien: { fontFamily: polices.texteMoyen, fontSize: 13, color: BLEU.fonce, marginTop: 2 },
  nom: { fontFamily: polices.texteGras, fontSize: 18, color: couleurs.texte },
  libelle: { fontFamily: polices.texteGras, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: couleurs.texteDoux },
  grand: { fontFamily: polices.titre, fontSize: 40, lineHeight: 44, color: BLEU.fonce, letterSpacing: 1 },
  unite: { fontFamily: polices.texteGras, fontSize: 18, color: BLEU.fonce },
  ecart: { fontFamily: polices.texteGras, fontSize: 14 },
  rm: { fontFamily: polices.texte, fontSize: 14, color: BLEU.fonce, textDecorationLine: 'underline' },
  vues: { flexDirection: 'row', backgroundColor: couleurs.discret, borderRadius: 12, padding: 3, gap: 3 },
  vue: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  vueActive: { backgroundColor: couleurs.carte },
  vueTexte: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.texteDoux },
  depuis: { backgroundColor: BLEU.clair, borderRadius: 14, padding: 12 },
});
