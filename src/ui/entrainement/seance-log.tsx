// SeanceLog.tsx d'origine (U04) : carte repliable d'une séance du cycle, prescription de chaque exercice, saisie série
// par série (charge précédente en gris, ✓ pour la reprendre), suggestion au % du 1RM, ressenti, difficulté, commentaire
// et bouton d'enregistrement collant. Le brouillon reste sur l'appareil jusqu'à l'enregistrement réussi.
// Écart corrigé : un exercice au temps (gainage) ou à l'objectif (cardio) se saisit en durée, distance, calories ou
// watts au lieu de « charge × répétitions ».
import { router } from 'expo-router';
import { AlertCircle, CheckCircle2, ChevronDown, PlayCircle, Timer } from '@/ui/icones';
import { Fragment, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { entrainement } from '@/data/entrainement';
import { ecouterVideos, videos } from '@/data/videos-mouvement';
import { deplierGroupes } from '@/domain/groupes';
import { heureParis } from '@/domain/activites';
import { aujourdhuiParis, dureeCourte, formatDeLigne, lireObjectif, prescriptionClient, suggestionPourcentage, titreClient, typeDeLigne, type Reference } from '@/domain/entrainement';
import type { RealisationLue } from '@/domain/entrainement-etat';
import { circuitAlterne, resumeAlternance, resumeMinuteur } from '@/domain/minuteur';
import { consigneBloc, enchaine, enTeteBloc, type Remplacement } from '@/domain/seance-blocs';
import type { Adaptation } from '@/domain/seance-adaptee';
import type { LignePrescription, Mesure, Seance, SerieRealisee, Valeurs } from '@/domain/types';
import { videosDeLExercice, type ContexteVideo, type VideoMouvement } from '@/domain/videos-mouvement';
import { demanderSortie, ecrireBrouillon, libererBrouillon, lireBrouillon } from '@/lib/brouillon';
import { nouvelId } from '@/lib/identifiant';
import { useCharger, useRechargerSur } from '@/lib/useCharger';

import { couleurs, polices } from '../theme';
import { Action, Ligne, TexteLong, ts } from './commun';
import { AllureReelle, AllureVma, ZoneCardio } from './allure-vma';
import { RemplirAvecMontre } from './montre-course';
import { CetteSemaine, semaineDe } from './cette-semaine';
import { chronoDeLigne, distancePrevue, dureePrevue, resumeChronoCourse } from '@/domain/semaine-programme';
import { PastilleElastique } from './elastique';
import { SurTaMachine, useMarquesClient } from './sur-ta-machine';
import { VideosExercice } from './videos-mouvement';
import { VignetteVideo } from './vignette-video';
import { etatA11y } from '@/lib/accessibilite';
import { lireDuree } from '@/domain/suivi-course';

export type Champ = { m: Mesure; titre: string; unite: string; decimal: boolean; max: number };
export type Brouillon = {
  vals: Record<string, Partial<Record<Mesure, string>>>;
  note: number | null;
  com: string;
  envoiId: string;
  debut: string;
  /** Séance par bloc : exercices remplacés par le client (par ligne), bloc affiché et blocs validés. */
  remplacements?: Record<string, Remplacement>;
  bloc?: number;
  valides?: string[];
  /** Séance faite sans téléphone, notée après coup (seance-libre). */
  libre?: SaisieLibre;
  /** Séance par bloc : version courte ou sans matériel demandée par le client (domain/seance-adaptee). */
  adaptation?: Adaptation;
};

export type EtapeLibre = 'pendant' | 'raconter' | 'dictee' | 'valider';
export type SaisieLibre = {
  etape: EtapeLibre;
  /** Fin de la séance (« J'ai fini »), pour la durée enregistrée. */
  finLe?: string;
  /** Notification de rappel programmée sur le téléphone. */
  rappel?: string | null;
  texte?: string;
  /** Exercices dont le client a parlé, séries où il manque un chiffre (`ligneId:n`). */
  dictees?: string[];
  manques?: string[];
  mention?: 'dictee' | 'prevu' | 'faite';
};

export const CHARGE: Champ = { m: 'charge', titre: 'Charge (kg)', unite: 'kg', decimal: true, max: 1000 };
const REPS: Champ = { m: 'repetitions', titre: 'Répétitions', unite: 'reps', decimal: false, max: 500 };
const DUREE: Champ = { m: 'duree', titre: 'Durée (s ou min:s)', unite: 'min:s', decimal: false, max: 86400 };
const DISTANCE: Champ = { m: 'distance', titre: 'Distance (m)', unite: 'm', decimal: true, max: 1000000 };
const CALORIES: Champ = { m: 'calories', titre: 'Calories', unite: 'cal', decimal: false, max: 10000 };
const WATTS: Champ = { m: 'watts', titre: 'Puissance (W)', unite: 'W', decimal: false, max: 5000 };

/** Les cases d'une série selon le format de travail prescrit par le coach. */
export function champsSaisie(l: LignePrescription): Champ[] {
  const format = formatDeLigne(l, typeDeLigne(l));
  // Pas de case « kg » sur un exercice sans charge (mobilité, poids du corps), sauf si le coach en a prescrit une.
  const avecCharge = !l.exercice.mesures?.length || l.exercice.mesures.includes('charge') || !!l.chargeIndicative;
  if (format === 'reps') return avecCharge ? [CHARGE, REPS] : [REPS];
  if (format === 'temps') return avecCharge ? [DUREE, CHARGE] : [DUREE];
  const objectif = lireObjectif(l).type;
  return [DUREE, DISTANCE, ...(objectif === 'calories' ? [CALORIES] : objectif === 'watts' ? [WATTS] : [])];
}

export const nombre = (v: string) => Number(v.trim().replace(',', '.'));
/** Valeur d'une case ; la durée s'écrit aussi « 45:00 » ou « 1:05:30 » (en secondes sinon). */
export const valeurSaisie = (c: Pick<Champ, 'm'>, v: string) => (c.m === 'duree' && v.includes(':') ? (lireDuree(v) ?? NaN) : nombre(v));
/** Clavier d'une case : la durée a besoin des deux-points (« 45:00 »). */
export const clavier = (c: Pick<Champ, 'm' | 'decimal'>) =>
  c.m === 'duree'
    ? ({ inputMode: 'text', keyboardType: Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default' } as const)
    : c.decimal
      ? ({ inputMode: 'decimal', keyboardType: 'decimal-pad' } as const)
      : ({ inputMode: 'numeric', keyboardType: 'number-pad' } as const);
export const invalide = (c: Champ, v?: string) => {
  if (!v?.trim()) return false;
  const n = valeurSaisie(c, v);
  return !Number.isFinite(n) || n < 0 || n > c.max || (!c.decimal && !Number.isInteger(n));
};
export const vide = (): Brouillon => ({ vals: {}, note: null, com: '', envoiId: nouvelId(), debut: new Date().toISOString() });
export const sale = (d: Brouillon) =>
  Object.values(d.vals).some((v) => Object.values(v).some((x) => x?.trim())) || d.note !== null || !!d.com.trim() || !!Object.keys(d.remplacements ?? {}).length;
/**
 * Valeur proposée dans une case : ce que le coach a prescrit (durée, distance, répétitions : le bas de la fourchette) ou, pour la charge,
 * la charge précédente, sinon la charge indicative. Elle s'affiche en gris et ne compte qu'une fois validée.
 */
export function proposition(l: LignePrescription, m: Mesure, avant?: number): number | undefined {
  const cible =
    m === 'duree' ? (l.dureeS ?? dureePrevue(l)) : m === 'distance' ? (l.distanceM ?? distancePrevue(l)) : m === 'charge' ? l.chargeIndicative : m === 'repetitions' ? l.repetitionsMin : undefined;
  return m === 'charge' ? (avant ?? cible) : (cible ?? avant);
}
/** Valeur proposée écrite dans une case : la durée en « 45:00 » dès une minute. */
export const ecrit = (x: number, m?: Mesure) => (m === 'duree' && x >= 60 ? dureeSaisie(x) : String(x).replace('.', ','));
const dureeSaisie = (s: number) => {
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(t % 60).padStart(2, '0')}`;
};

/** Remplit les cases vides des séries avec les valeurs proposées : une série (n) ou toutes. */
export function validerSeries(d: Brouillon, l: LignePrescription, precedentes: Record<number, Valeurs>, n?: number): Brouillon {
  const vals = { ...d.vals };
  const champs = champsSaisie(l);
  for (let i = 1; i <= Math.max(1, l.series); i++) {
    if (n !== undefined && i !== n) continue;
    const k = `${l.id}:${i}`;
    const ligne = { ...vals[k] };
    for (const c of champs) {
      const p = proposition(l, c.m, precedentes[i]?.[c.m]);
      if (!ligne[c.m]?.trim() && p !== undefined) ligne[c.m] = ecrit(p, c.m);
    }
    vals[k] = ligne;
  }
  return { ...d, vals };
}

export const DIFFICULTES = ['Trop difficile', 'Matériel indisponible', 'Besoin d’explication'];

/** Les séries saisies, prêtes à envoyer ; un exercice remplacé par le client part avec son propre identifiant. */
export function seriesDuBrouillon(lignes: LignePrescription[], d: Brouillon): SerieRealisee[] {
  const series: SerieRealisee[] = [];
  for (const l of lignes) {
    const champs = champsSaisie(l);
    const exerciceId = d.remplacements?.[l.id]?.exercice.id ?? l.exercice.id;
    for (let n = 1; n <= Math.max(1, l.series); n++) {
      const v = d.vals[`${l.id}:${n}`] ?? {};
      const valeurs: Valeurs = {};
      champs.forEach((c) => v[c.m]?.trim() && (valeurs[c.m] = valeurSaisie(c, v[c.m]!)));
      if (Object.keys(valeurs).length) series.push({ id: nouvelId(), ligneId: l.id, exerciceId, index: n - 1, valeurs, suggestion: {} });
    }
  }
  return series;
}

export type Enregistrement = { resultat: 'enregistree' | 'doublon' };

export function SeanceLog({
  clientId,
  cycleId,
  seance: seanceBrute,
  historique,
  references,
  planificationId,
  ouverture,
  ouverteAuDepart,
  apercu,
  jour,
  onDemarrer,
  onRepos,
  onEnregistre,
}: {
  /** Liste du programme : un appui ouvre la séance guidée (un bloc par page, vidéos) au lieu de la déplier ici. */
  onDemarrer?: () => void;
  /** Séance faite un autre jour (ajoutée après coup depuis le suivi) : enregistrée à midi ce jour-là. */
  jour?: string;
  clientId: string;
  cycleId: string;
  seance: Seance;
  historique: RealisationLue[];
  references: Reference[];
  /** Créneau du calendrier depuis lequel la séance a été ouverte. */
  planificationId?: string;
  /** Change à chaque « Ouvrir la séance » du calendrier. */
  ouverture?: number;
  /** Démarrée depuis l'accueil ou le calendrier : la séance s'affiche déjà ouverte. */
  ouverteAuDepart?: boolean;
  apercu?: boolean;
  onRepos: (secondes: number, libelle: string) => void;
  onEnregistre: (r: Enregistrement) => void;
}) {
  // Exercices associés dans un bloc (biset au milieu d'exercices seuls) : chaque groupe devient un bloc enchaîné.
  const seance = useMemo(() => ({ ...seanceBrute, blocs: deplierGroupes(seanceBrute.blocs) }), [seanceBrute]);
  const cle = `coachos:brouillon:${clientId}:${cycleId}:${seance.id}`;
  const [d, setD] = useState<Brouillon>(vide);
  const [pret, setPret] = useState(false);
  const [ouvert, setOuvert] = useState(!!ouverteAuDepart);
  const marques = useMarquesClient(clientId, ouvert);
  const [vu, setVu] = useState(ouverture);
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'ok' | 'doublon' | 'erreur'>('repos');
  const [erreur, setErreur] = useState('');
  const [difficulte, setDifficulte] = useState(false);
  const envoi = useRef(false);
  const commentaire = useRef<ComponentRef<typeof TextInput>>(null);
  const lignes = seance.blocs.flatMap((b) => b.lignes);
  /** Séance d'activité (cours collectif, yoga, sport…) : aucun exercice, le client dit seulement s'il l'a faite. */
  const activite = lignes.length === 0;
  const brouillon = sale(d);
  const guidee = !!onDemarrer && !activite && !apercu;
  // Vidéos de mouvement envoyées au coach (et ses réponses), chargées à l'ouverture de la séance.
  const mesVideos = useCharger(async () => (ouvert && !apercu ? videos.mesVideos(clientId) : []), `videos-mouvement-${clientId}-${ouvert && !apercu}`);
  useRechargerSur(mesVideos.recharger, ecouterVideos);

  if (ouverture !== vu) {
    setVu(ouverture);
    if (ouverture) setOuvert(true);
  }

  // Brouillon repris de l'appareil : tant que le client n'y touche pas, il est déjà sauvegardé et ne bloque rien.
  const repris = useRef<string | null>(null);
  useEffect(() => {
    let annule = false;
    repris.current = null;
    lireBrouillon<Brouillon>(cle).then((b) => {
      if (annule) return;
      if (b && !apercu) {
        const suite = { ...vide(), ...b };
        repris.current = JSON.stringify(suite);
        setD(suite);
        if (sale(suite)) setOuvert(true);
      }
      setPret(true);
    });
    return () => {
      annule = true;
    };
  }, [cle, apercu]);

  useEffect(() => {
    if (!pret || apercu) return;
    ecrireBrouillon(cle, brouillon ? d : null, JSON.stringify(d) !== repris.current);
  }, [pret, apercu, cle, d, brouillon]);
  // En quittant la page, le brouillon reste sur l'appareil mais ne déclenche plus l'alerte sur les autres onglets.
  useEffect(() => () => libererBrouillon(cle), [cle]);

  /** Dernière séance où cet exercice a des valeurs : la référence grisée, série par série. */
  const precedentes = (ligneId: string): Record<number, Valeurs> => {
    const r = historique.find((x) => x.series.some((s) => s.ligneId === ligneId && Object.keys(s.valeurs).length));
    const parSerie: Record<number, Valeurs> = {};
    r?.series.filter((s) => s.ligneId === ligneId).forEach((s) => (parSerie[s.index + 1] = s.valeurs));
    return parSerie;
  };

  const changer = (k: string, m: Mesure, v: string) => {
    setEtat('repos');
    setD((c) => ({ ...c, vals: { ...c.vals, [k]: { ...c.vals[k], [m]: v } } }));
  };
  const fautif = lignes.some((l) => {
    const champs = champsSaisie(l);
    return Object.entries(d.vals).some(([k, v]) => k.startsWith(`${l.id}:`) && champs.some((c) => invalide(c, v[c.m])));
  });
  const fermer = () => demanderSortie(() => setOuvert(false), [cle]);

  const ajouterDifficulte = (libelle: string) => {
    setEtat('repos');
    setD((c) => {
      if (c.com.split('\n').some((x) => x.trim() === `${libelle} :`)) return c;
      const ajout = `${libelle} : `;
      const separateur = c.com && !c.com.endsWith('\n') ? '\n' : '';
      if (1000 - c.com.length - separateur.length < ajout.length) return c;
      return { ...c, com: c.com + separateur + ajout };
    });
    setDifficulte(false);
    requestAnimationFrame(() => commentaire.current?.focus());
  };

  const autreJour = jour && jour !== aujourdhuiParis() ? heureParis(jour, 12) : undefined;
  const enregistrer = async () => {
    if (envoi.current || apercu) return;
    envoi.current = true;
    setEtat('envoi');
    setErreur('');
    try {
      const series = seriesDuBrouillon(lignes, d);
      const resultat = await entrainement.enregistrerRealisation({
        id: d.envoiId,
        clientId,
        seanceId: seance.id,
        cycleId,
        planificationId,
        debut: autreJour ? autreJour : d.debut,
        fin: autreJour ? autreJour : new Date().toISOString(),
        note: d.note ?? undefined,
        // Séance d'activité (RPM, yoga…) validée sans ressenti ni commentaire : la base demande au moins une trace.
        commentaire: activite && d.note === null && !d.com.trim() ? 'Séance faite.' : d.com,
        series,
      });
      ecrireBrouillon(cle, null);
      setD(vide());
      setEtat(resultat === 'doublon' ? 'doublon' : 'ok');
      onEnregistre({ resultat });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Échec de l’enregistrement');
      setEtat('erreur');
    }
    envoi.current = false;
  };

  return (
    <View nativeID={`seance-${seance.id}`} style={[ts.carte, { padding: 0, gap: 0, borderRadius: 16 }]}>
      <Pressable
        accessibilityRole="button"
        {...etatA11y(guidee ? {} : { expanded: ouvert })}
        accessibilityLabel={guidee ? `Démarrer ${titreClient(seance.titre)}` : undefined}
        onPress={() => (guidee ? onDemarrer!() : ouvert ? fermer() : setOuvert(true))}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 56 }}
      >
        <View style={styles.jour}>
          <Text style={styles.jourTexte}>J{seance.ordre || '?'}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[ts.titre, { fontSize: 16 }]}>{titreClient(seance.titre)}</Text>
          <Text style={ts.doux}>
            {activite ? 'Activité · à valider une fois faite' : `${lignes.length} exercice${lignes.length > 1 ? 's' : ''}`}
            {brouillon && ' · brouillon non enregistré'}
          </Text>
        </View>
        {guidee ? (
          <PlayCircle size={24} color={couleurs.rouge} />
        ) : (
          <ChevronDown size={20} color={couleurs.texteDoux} style={ouvert ? { transform: [{ rotate: '180deg' }] } : undefined} />
        )}
      </Pressable>

      {ouvert && (
        <View style={{ borderTopWidth: 1, borderTopColor: couleurs.bordure, padding: 14, gap: 12 }}>
          <TexteLong texte={seance.consignes} />
          {seance.blocs.map((b) => {
            const alterne = circuitAlterne(b);
            return (
              <Fragment key={b.id}>
                {!alterne && (enchaine(b) || b.minuteur) && (
                  <View style={{ gap: 6 }}>
                    <Text style={ts.doux}>
                      <Text style={{ fontFamily: polices.texteGras, color: couleurs.texte }}>{b.titre}</Text> · {enTeteBloc(b)}
                      {consigneBloc(b) ? ` : ${consigneBloc(b)}` : ''}
                    </Text>
                    {b.minuteur && (
                      <Ligne>
                        <Action
                          petit
                          variante="contour"
                          icone={Timer}
                          libelle={`Chrono · ${resumeMinuteur(b.minuteur)}`}
                          onPress={() =>
                            router.push({ pathname: '/client/minuteur', params: { config: JSON.stringify(b.minuteur), titre: b.titre, noms: JSON.stringify(b.lignes.map((l) => l.exercice.nom)) } })
                          }
                        />
                      </Ligne>
                    )}
                  </View>
                )}
                {alterne && (
                  <View style={{ gap: 6 }}>
                    <Text style={ts.doux}>
                      {b.titre} · en alternance, un exercice par intervalle : {resumeAlternance(alterne.noms, alterne.config.tours)}.
                    </Text>
                    <Ligne>
                      <Action
                        petit
                        variante="contour"
                        icone={Timer}
                        libelle={`Chrono · ${resumeMinuteur(alterne.config)}`}
                        onPress={() =>
                          router.push({ pathname: '/client/minuteur', params: { config: JSON.stringify(alterne.config), titre: b.titre, noms: JSON.stringify(alterne.noms) } })
                        }
                      />
                      <Action
                        petit
                        icone={CheckCircle2}
                        libelle="Circuit fait : tout valider"
                        desactive={apercu || etat === 'envoi'}
                        onPress={() => {
                          setEtat('repos');
                          setD((c) => b.lignes.reduce((x, l) => validerSeries(x, l, precedentes(l.id)), c));
                        }}
                      />
                    </Ligne>
                  </View>
                )}
                {b.lignes.map((l) => (
            <LigneSaisie
              key={l.id}
              l={l}
              marques={marques}
              d={d}
              precedentes={precedentes(l.id)}
              references={references}
              apercu={apercu}
              videos={mesVideos.donnee ?? []}
              contexteVideo={{
                clientId,
                realisationId: d.envoiId,
                seanceId: seance.id,
                ligneId: l.id,
                exerciceId: l.exercice.id,
                exerciceNom: l.exercice.nom,
                seanceTitre: titreClient(seance.titre),
              }}
              onVideos={mesVideos.recharger}
              occupe={etat === 'envoi'}
              onChanger={changer}
              onRepos={onRepos}
              onValider={(n) => {
                setEtat('repos');
                setD((c) => validerSeries(c, l, precedentes(l.id), n));
              }}
              onRemplir={(charge) => {
                setEtat('repos');
                setD((c) => {
                  const vals = { ...c.vals };
                  for (let n = 1; n <= Math.max(1, l.series); n++) {
                    const k = `${l.id}:${n}`;
                    if (!vals[k]?.charge?.trim()) vals[k] = { ...vals[k], charge: String(charge) };
                  }
                  return { ...c, vals };
                });
              }}
            />
                ))}
              </Fragment>
            );
          })}

          <View style={{ gap: 8, marginTop: 4 }}>
            <Text nativeID={`note-${seance.id}`} style={ts.titreChamp}>
              Ressenti (effort perçu) : <Text style={{ fontFamily: polices.chiffres }}>{d.note ?? '—'}/10</Text>
            </Text>
            <Text style={ts.doux}>1 = très facile · 10 = effort maximal. Facultatif.</Text>
            <View accessibilityRole="radiogroup" aria-labelledby={`note-${seance.id}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
                const choisi = d.note === n;
                return (
                  <Pressable
                    key={n}
                    accessibilityRole="radio"
                    accessibilityLabel={`Ressenti ${n} sur 10`}
                    {...etatA11y({ checked: choisi, disabled: apercu })}
                    disabled={apercu || etat === 'envoi'}
                    onPress={() => {
                      setEtat('repos');
                      setD((c) => ({ ...c, note: choisi ? null : n }));
                    }}
                    style={[styles.note, choisi && { backgroundColor: couleurs.rouge, borderColor: couleurs.rouge }]}
                  >
                    <Text style={[styles.noteTexte, choisi && { color: couleurs.blanc }]}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ alignSelf: 'flex-start', marginLeft: -12 }}>
              <Action petit variante="fantome" libelle="Signaler une difficulté" desactive={apercu || etat === 'envoi'} onPress={() => setDifficulte(!difficulte)} />
            </View>
            {difficulte && (
              <Ligne>
                {DIFFICULTES.map((x) => (
                  <Action key={x} petit variante="contour" libelle={x} desactive={etat === 'envoi' || d.com.length + x.length + 4 > 1000} onPress={() => ajouterDifficulte(x)} />
                ))}
              </Ligne>
            )}
            <TextInput
              ref={commentaire}
              multiline
              maxLength={1000}
              editable={!apercu}
              accessibilityLabel="Commentaire pour le coach"
              placeholder="Commentaire pour le coach (facultatif). En cas de difficulté, précise l’exercice."
              placeholderTextColor={couleurs.suggestion}
              value={d.com}
              onChangeText={(v) => {
                setEtat('repos');
                setD((c) => ({ ...c, com: v }));
              }}
              style={[styles.saisie, { minHeight: 64, paddingTop: 10, textAlignVertical: 'top' }]}
            />
          </View>
          {fautif && (
            <Text accessibilityRole="alert" style={[ts.erreur, { fontSize: 13 }]}>
              Charge : de 0 à 1 000 kg. Répétitions, durée en secondes et calories : nombres entiers. Distance en mètres.
            </Text>
          )}
          <View style={[styles.pied, Platform.OS === 'web' && ({ position: 'sticky', bottom: 8, zIndex: 10 } as object)]}>
            <Action
              libelle={etat === 'envoi' ? 'Enregistrement…' : activite ? 'J’ai fait cette séance' : 'Enregistrer la séance'}
              chargement={etat === 'envoi'}
              desactive={apercu || fautif || (!brouillon && (!activite || etat === 'ok' || etat === 'doublon'))}
              onPress={enregistrer}
            />
            <View aria-live="polite" style={{ flexShrink: 1 }}>
              {apercu && <Text style={ts.doux}>Aperçu : seul le client peut noter une séance.</Text>}
              {etat === 'ok' && <Statut ok texte="Enregistrée" />}
              {etat === 'doublon' && <Statut ok texte="Déjà enregistrée" />}
              {etat === 'erreur' && <Statut texte={`${erreur} — ton brouillon est conservé.`} />}
              {etat === 'repos' && brouillon && !apercu && <Text style={ts.doux}>Brouillon gardé sur cet appareil</Text>}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function Statut({ ok, texte }: { ok?: boolean; texte: string }) {
  const Icone = ok ? CheckCircle2 : AlertCircle;
  return (
    <View accessibilityRole={ok ? ('status' as never) : 'alert'} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icone size={16} color={ok ? couleurs.vert : couleurs.rouge} />
      <Text style={{ flexShrink: 1, fontFamily: polices.texte, fontSize: 13, color: ok ? couleurs.vert : couleurs.rouge }}>{texte}</Text>
    </View>
  );
}

function LigneSaisie({
  l,
  d,
  precedentes,
  references,
  apercu,
  videos: videosClient,
  contexteVideo,
  onVideos,
  occupe,
  onChanger,
  onRemplir,
  onValider,
  onRepos,
  marques,
}: {
  l: LignePrescription;
  /** Marques des machines du club du client : « Sur ta machine Technogym ». */
  marques: readonly string[];
  d: Brouillon;
  precedentes: Record<number, Valeurs>;
  references: Reference[];
  apercu?: boolean;
  videos: VideoMouvement[];
  contexteVideo: ContexteVideo;
  onVideos: () => void;
  occupe: boolean;
  onChanger: (k: string, m: Mesure, v: string) => void;
  onRemplir: (charge: number) => void;
  /** Remplit avec les valeurs proposées la série n, ou toutes les séries. */
  onValider: (n?: number) => void;
  onRepos: (secondes: number, libelle: string) => void;
}) {
  const champs = champsSaisie(l);
  const chrono = chronoDeLigne(l);
  const premier = champs[0];
  const suggestion = premier === CHARGE ? suggestionPourcentage(l.exercice.id, l.chargeIntensite ?? '', l.consignes ?? '', references) : null;
  const repos = l.recuperationS && l.recuperationS > 0 ? Math.min(3600, Math.round(l.recuperationS)) : 60;
  const fourchette = (a: number | null, b: number | null) => `${a}${b !== a ? `–${b}` : ''}`;
  const aPrecedent = Object.values(precedentes).some((v) => v[premier.m] !== undefined);
  const numeros = Array.from({ length: Math.max(1, l.series) }, (_, i) => i + 1);
  const aProposition = numeros.some((n) => champs.some((c) => proposition(l, c.m, precedentes[n]?.[c.m]) !== undefined));
  const toutRempli = numeros.every((n) =>
    champs.every((c) => proposition(l, c.m, precedentes[n]?.[c.m]) === undefined || !!d.vals[`${l.id}:${n}`]?.[c.m]?.trim()),
  );
  const colonnes = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 };

  return (
    <View accessibilityLabel={l.exercice.nom} style={{ borderRadius: 10, backgroundColor: 'rgba(237,239,242,0.5)', padding: 12, gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={[ts.titre, { fontSize: 15 }]}>{l.exercice.nom}</Text>
          <Text style={ts.mono}>{prescriptionClient(l)}</Text>
          {l.elastique && <PastilleElastique e={l.elastique} />}
        </View>
        {l.exercice.videoUrl && <VignetteVideo url={l.exercice.videoUrl} nom={l.exercice.nom} largeur={96} />}
      </View>
      <TexteLong texte={l.consignes} style={{ fontSize: 13, color: couleurs.texteDoux }} />
      <CetteSemaine ligne={l} />
      <AllureVma texte={`${semaineDe(l)} ${l.chargeIntensite ?? ''} ${l.consignes ?? ''}`} />
      <ZoneCardio texte={`${semaineDe(l)} ${l.chargeIntensite ?? ''} ${l.consignes ?? ''}`} />
      <View style={{ marginTop: 6 }}>
        <SurTaMachine exercice={l.exercice} marques={marques} />
      </View>
      <Ligne style={{ marginTop: 8 }}>
        <Action
          petit
          variante="contour"
          icone={Timer}
          libelle={`Repos ${dureeCourte(repos)}${l.recuperationS ? '' : ' · ajustable'}`}
          onPress={() => onRepos(repos, l.exercice.nom)}
        />
        <RemplirAvecMontre l={l} dejaRempli={!!d.vals[`${l.id}:1`]?.duree?.trim()} desactive={occupe || apercu} onChanger={onChanger} />
        {chrono && (
          <Action
            petit
            variante="contour"
            icone={Timer}
            libelle={`Chrono · ${l.minuteur ? resumeMinuteur(chrono) : resumeChronoCourse(chrono)}`}
            onPress={() => router.push({ pathname: '/client/minuteur', params: { config: JSON.stringify(chrono), titre: l.exercice.nom } })}
          />
        )}
        {aProposition && (
          <Action
            petit
            icone={CheckCircle2}
            libelle={toutRempli ? 'Exercice validé' : l.series > 1 ? 'Fait : valider les séries' : 'Fait : valider'}
            desactive={occupe || apercu || toutRempli}
            onPress={() => onValider()}
          />
        )}
      </Ligne>

      {suggestion && (
        <View style={styles.suggestion}>
          {suggestion.rm !== null ? (
            <>
              <Text style={[ts.texte, { fontFamily: polices.texteGras }]}>
                {fourchette(suggestion.pourcentMin, suggestion.pourcentMax)} % du 1RM : {fourchette(suggestion.brutMin, suggestion.brutMax)} kg
              </Text>
              <Text style={ts.doux}>
                Référence {suggestion.estime ? 'estimée' : 'réalisée'} : {suggestion.rm} kg · {new Date(`${suggestion.dateReference}T12:00:00`).toLocaleDateString('fr-FR')}
              </Text>
              {suggestion.chargeMin !== null ? (
                <>
                  <Text style={[ts.texte, { fontSize: 13 }]}>
                    Suggestion : {fourchette(suggestion.chargeMin, suggestion.chargeMax)} kg · arrondi inférieur par {String(suggestion.pas).replace('.', ',')} kg. Ajuste selon le
                    matériel et les consignes du coach.
                  </Text>
                  <View style={{ alignSelf: 'flex-start' }}>
                    <Action petit variante="contour" libelle={`Utiliser ${suggestion.chargeMin} kg dans les cases vides`} desactive={occupe || apercu} onPress={() => onRemplir(suggestion.chargeMin!)} />
                  </View>
                </>
              ) : (
                <Text style={[ts.texte, { fontSize: 13 }]}>Charge calculée trop faible pour un arrondi par 2,5 kg. Saisis la charge adaptée à ton matériel.</Text>
              )}
            </>
          ) : (
            <Text style={[ts.texte, { fontSize: 13 }]}>
              Ajoute une référence pour cet exercice dans Mon suivi → Performances & PR pour calculer {fourchette(suggestion.pourcentMin, suggestion.pourcentMax)} % du 1RM.
            </Text>
          )}
        </View>
      )}
      {aProposition && (
        <Text style={[ts.doux, { marginTop: 6 }]}>
          En gris : {aPrecedent && premier === CHARGE ? 'ta charge précédente' : 'ce que ton coach a prévu'}. Valide avec ✓, ou saisis ce que tu as fait.
        </Text>
      )}

      <View style={[colonnes, { marginTop: 10 }]}>
        <Text style={[ts.doux, { width: 36 }]}>Série</Text>
        {champs.map((c) => (
          <Text key={c.m} style={[ts.doux, { flex: 1, minWidth: 0 }]} numberOfLines={1}>
            {c.titre}
          </Text>
        ))}
      </View>
      {numeros.map((n) => {
        const k = `${l.id}:${n}`;
        const v = d.vals[k] ?? {};
        return (
          <View key={n} style={[colonnes, { marginTop: 6 }]}>
            <Text style={[ts.doux, { width: 36, fontFamily: polices.texteGras }]}>S{n}</Text>
            {champs.map((c, i) => {
              const avant = proposition(l, c.m, precedentes[n]?.[c.m]);
              const valider = i === 0 && champs.some((x) => !v[x.m] && proposition(l, x.m, precedentes[n]?.[x.m]) !== undefined);
              return (
                <View key={c.m} style={{ flex: 1, minWidth: 0 }}>
                  <TextInput
                    accessibilityLabel={`${l.exercice.nom}, série ${n}, ${c.titre.toLowerCase().replace(/ \(.*\)/, '')}${c.m === 'repetitions' ? '' : ` en ${c.unite}`}`}
                    aria-invalid={invalide(c, v[c.m])}
                    {...clavier(c)}
                    editable={!apercu && !occupe}
                    placeholder={avant !== undefined ? ecrit(avant, c.m) : c.unite}
                    placeholderTextColor={avant !== undefined ? '#9EA3AD' : couleurs.suggestion}
                    value={v[c.m] ?? ''}
                    onChangeText={(x) => onChanger(k, c.m, x)}
                    style={[styles.saisie, valider && { paddingRight: 44 }, invalide(c, v[c.m]) && { borderColor: couleurs.rouge }]}
                  />
                  {valider && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Valider la série ${n} de ${l.exercice.nom}`}
                      disabled={occupe || apercu}
                      onPress={() => onValider(n)}
                      style={styles.valider}
                    >
                      <CheckCircle2 size={16} color={couleurs.texteDoux} />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        );
      })}
      {champs.some((c) => c.m === 'distance') && (
        <AllureReelle texte={`${semaineDe(l)} ${l.chargeIntensite ?? ''} ${l.consignes ?? ''}`} series={numeros.map((n) => d.vals[`${l.id}:${n}`] ?? {})} prevuS={l.dureeS ?? dureePrevue(l)} />
      )}
      {!apercu && <VideosExercice contexte={contexteVideo} videos={videosDeLExercice(videosClient, l, new Date())} onChange={onVideos} />}
    </View>
  );
}

const styles = StyleSheet.create({
  jour: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(195,24,30,0.05)', alignItems: 'center', justifyContent: 'center' },
  jourTexte: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.rouge },
  saisie: {
    height: 44,
    minWidth: 0,
    borderWidth: 1,
    borderColor: couleurs.saisie,
    borderRadius: 8,
    backgroundColor: couleurs.carte,
    paddingHorizontal: 10,
    fontFamily: polices.texte,
    fontSize: 16,
    color: couleurs.texte,
  },
  valider: { position: 'absolute', right: 0, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  suggestion: { marginTop: 10, borderWidth: 1, borderColor: 'rgba(195,24,30,0.2)', backgroundColor: 'rgba(195,24,30,0.05)', borderRadius: 10, padding: 12, gap: 6 },
  note: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: couleurs.saisie, backgroundColor: couleurs.carte, alignItems: 'center', justifyContent: 'center' },
  noteTexte: { fontFamily: polices.texteMoyen, fontSize: 14, color: couleurs.texte },
  pied: {
    marginTop: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: 12,
    backgroundColor: couleurs.carte,
    padding: 12,
  },
});
