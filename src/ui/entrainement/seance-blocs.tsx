// Séance en mode immersif (fond sombre), un bloc par page : vidéo intégrée, séries pré-remplies avec ce que le coach
// a prévu, notes (tempo, contraction…), puis « Valider le bloc » passe au suivant. Un superset ou un biset montre ses
// exercices A, B… sur la même page. Le client peut remplacer un exercice (machine prise, matériel absent…) par un
// exercice similaire ou cherché par son nom ; le coach voit le remplacement et sa raison. Dernière page : le bilan,
// le ressenti et l'enregistrement. Même brouillon que la carte de séance (SeanceLog) : on peut passer de l'une à l'autre.
import { router } from 'expo-router';
import { ArrowLeftRight, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, Home, Search, Timer, X } from '@/ui/icones';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { depot } from '@/data';
import { entrainement } from '@/data/entrainement';
import { deplierGroupes } from '@/domain/groupes';
import { prescriptionClient, suggestionPourcentage, titreClient, type Reference } from '@/domain/entrainement';
import type { RealisationLue } from '@/domain/entrainement-etat';
import { circuitAlterne, resumeMinuteur, type ConfigMinuteur } from '@/domain/minuteur';
import { rechercherExercices } from '@/domain/programmes';
import {
  consigneBloc,
  dureeRepos,
  dureeSeance,
  enchaine,
  enTeteBloc,
  lettre,
  RAISONS_REMPLACEMENT,
  reposDuBloc,
  similaires,
  texteRemplacements,
  titreBloc,
  tonnage,
  type Remplacement,
} from '@/domain/seance-blocs';
import {
  avecSansMateriel,
  DUREES_COURTES,
  estimerMinutes,
  RAISON_SANS_MATERIEL,
  remplacementsSansMateriel,
  texteAdaptation,
  versionCourte,
  type Adaptation,
} from '@/domain/seance-adaptee';
import type { Bloc, Exercice, LignePrescription, Mesure, Seance, Valeurs } from '@/domain/types';
import { ecrireBrouillon, libererBrouillon, lireBrouillon } from '@/lib/brouillon';
import { annulerAlertes, programmerAlerte } from '@/lib/notifications';
import { dansSecondes, maintenantMs } from '@/lib/temps';
import { messageErreur, useCharger } from '@/lib/useCharger';
import { vibrer } from '@/lib/vibrer';

import { DefilementClavier } from '../clavier';
import { couleurs, nuit, polices } from '../theme';
import { champsSaisie, clavier, DIFFICULTES, ecrit, invalide, proposition, sale, seriesDuBrouillon, validerSeries, vide, type Brouillon, type Enregistrement } from './seance-log';
import { AllureReelle, AllureVma, ZoneCardio } from './allure-vma';
import { RemplirAvecMontre } from './montre-course';
import { CetteSemaine, semaineDe } from './cette-semaine';
import { chronoDeLigne, dureePrevue, resumeChronoCourse } from '@/domain/semaine-programme';
import { PastilleElastique } from './elastique';
import { SurTaMachine, useMarquesClient } from './sur-ta-machine';
import { VideoIntegree } from './video-integree';
import { etatA11y } from '@/lib/accessibilite';

/** Couleurs du mode séance : rangées dans le thème avec le reste du mode sombre. */
export { nuit };

type Repos = { finMs: number; libelle: string; alerte: string | null };

export function SeanceParBloc({
  clientId,
  cycleId,
  seance: seanceBrute,
  historique,
  references,
  planificationId,
  onQuitter,
  onEnregistre,
}: {
  clientId: string;
  cycleId: string;
  seance: Seance;
  historique: RealisationLue[];
  references: Reference[];
  planificationId?: string;
  onQuitter: () => void;
  onEnregistre: (r: Enregistrement) => void;
}) {
  // Exercices associés dans un bloc (biset au milieu d'exercices seuls) : chaque groupe devient un bloc enchaîné.
  const seance = useMemo(() => ({ ...seanceBrute, blocs: deplierGroupes(seanceBrute.blocs) }), [seanceBrute]);
  const cle = `coachos:brouillon:${clientId}:${cycleId}:${seance.id}`;
  const marques = useMarquesClient(clientId);
  const [d, setD] = useState<Brouillon>(vide);
  // Version courte demandée par le client : les blocs gardés, avec parfois une série de moins (mêmes identifiants de ligne).
  const minutes = d.adaptation?.minutes;
  const court = useMemo(() => (minutes ? versionCourte(seance, minutes) : null), [seance, minutes]);
  const blocs = useMemo(() => court?.blocs ?? seance.blocs.filter((b) => b.lignes.length), [seance, court]);
  const lignes = useMemo(() => blocs.flatMap((b) => b.lignes), [blocs]);
  const [adapter, setAdapter] = useState(false);
  const [pret, setPret] = useState(false);
  const [repos, setRepos] = useState<Repos | null>(null);
  const [aRemplacer, setARemplacer] = useState<LignePrescription | null>(null);
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'ok' | 'doublon' | 'erreur'>('repos');
  const [erreur, setErreur] = useState('');
  const [difficulte, setDifficulte] = useState(false);
  const envoi = useRef(false);
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const commentaire = useRef<ComponentRef<typeof TextInput>>(null);
  const marges = useSafeAreaInsets();
  const page = Math.min(d.bloc ?? 0, blocs.length);
  const fin = page === blocs.length;
  const valides = d.valides ?? [];
  const remplacements = d.remplacements ?? {};

  useEffect(() => {
    let annule = false;
    lireBrouillon<Brouillon>(cle).then((b) => {
      if (annule) return;
      if (b) setD({ ...vide(), ...b });
      setPret(true);
    });
    return () => {
      annule = true;
    };
  }, [cle]);

  // Le brouillon est gardé dès qu'on avance d'un bloc : « Quitter » ne perd rien.
  const garder = sale(d) || !!valides.length || !!d.bloc || !!d.adaptation;
  // Séance quittée : le brouillon reste sur l'appareil (repris à la prochaine ouverture), sans bloquer les autres pages.
  useEffect(() => () => libererBrouillon(cle), [cle]);
  useEffect(() => {
    if (pret && etat !== 'ok' && etat !== 'doublon') ecrireBrouillon(cle, garder ? d : null);
  }, [pret, cle, d, garder, etat]);

  const maj = (f: (c: Brouillon) => Brouillon) => {
    if (etat === 'erreur') setEtat('repos');
    setD(f);
  };

  /** Dernière séance où cet exercice a des valeurs (le même exercice : pas celui qui l'a remplacé). */
  const precedentes = (l: LignePrescription): Record<number, Valeurs> => {
    const exerciceId = remplacements[l.id]?.exercice.id ?? l.exercice.id;
    const r = historique.find((x) => x.series.some((s) => s.ligneId === l.id && s.exerciceId === exerciceId && Object.keys(s.valeurs).length));
    const parSerie: Record<number, Valeurs> = {};
    r?.series.filter((s) => s.ligneId === l.id && s.exerciceId === exerciceId).forEach((s) => (parSerie[s.index + 1] = s.valeurs));
    return parSerie;
  };
  /** La ligne telle que le client la fait : l'exercice remplacé ne garde pas la charge indicative de l'autre. */
  const faite = (l: LignePrescription): LignePrescription => {
    const r = remplacements[l.id];
    if (!r) return l;
    // Au poids du corps (« Sans matériel ») : plus de case kg ni d'élastique.
    const libre = r.raison === RAISON_SANS_MATERIEL;
    return {
      ...l,
      exercice: { ...l.exercice, ...r.exercice, mesures: r.exercice.mesures ?? l.exercice.mesures },
      chargeIndicative: undefined,
      chargeIntensite: undefined,
      ...(libre ? { elastique: undefined } : {}),
    };
  };

  const aller = (n: number) => {
    maj((c) => ({ ...c, bloc: Math.max(0, Math.min(blocs.length, n)) }));
    defilement.current?.scrollTo({ y: 0, animated: false });
  };
  const fautifBloc = (b: Bloc) =>
    b.lignes.some((l) => {
      const champs = champsSaisie(l);
      return Object.entries(d.vals).some(([k, v]) => k.startsWith(`${l.id}:`) && champs.some((c) => invalide(c, v[c.m])));
    });
  const validerBloc = (b: Bloc) => {
    maj((c) => ({
      ...b.lignes.reduce((x, l) => validerSeries(x, faite(l), precedentes(l)), c),
      valides: [...new Set([...(c.valides ?? []), b.id])],
      bloc: Math.min(blocs.length, (c.bloc ?? 0) + 1),
    }));
    defilement.current?.scrollTo({ y: 0, animated: false });
  };

  const lancerRepos = async (secondes: number, libelle: string) => {
    if (repos) await annulerAlertes([repos.alerte]);
    const alerte = await programmerAlerte(secondes, 'Repos terminé', `On repart : ${libelle}`).catch(() => null);
    setRepos({ finMs: dansSecondes(secondes), libelle, alerte });
  };
  const arreterRepos = async () => {
    if (repos) await annulerAlertes([repos.alerte]);
    setRepos(null);
  };

  const ajouterDifficulte = (libelle: string) => {
    maj((c) => {
      if (c.com.split('\n').some((x) => x.trim() === `${libelle} :`)) return c;
      const separateur = c.com && !c.com.endsWith('\n') ? '\n' : '';
      return { ...c, com: `${c.com}${separateur}${libelle} : ` };
    });
    setDifficulte(false);
    requestAnimationFrame(() => commentaire.current?.focus());
  };

  const enregistrer = async () => {
    if (envoi.current) return;
    envoi.current = true;
    setEtat('envoi');
    setErreur('');
    try {
      await arreterRepos();
      const nbLibres = lignes.filter((l) => remplacements[l.id]?.raison === RAISON_SANS_MATERIEL).length;
      const changements = [texteAdaptation(d.adaptation, court, nbLibres), texteRemplacements(lignes, remplacements)].filter(Boolean).join('\n');
      const resultat = await entrainement.enregistrerRealisation({
        id: d.envoiId,
        clientId,
        seanceId: seance.id,
        cycleId,
        planificationId,
        debut: d.debut,
        fin: new Date().toISOString(),
        note: d.note ?? undefined,
        commentaire: [d.com.trim(), changements].filter(Boolean).join('\n\n') || (valides.length ? 'Séance faite.' : ''),
        series: seriesDuBrouillon(lignes, d),
      });
      ecrireBrouillon(cle, null);
      setEtat(resultat === 'doublon' ? 'doublon' : 'ok');
      onEnregistre({ resultat });
    } catch (e) {
      setErreur(messageErreur(e));
      setEtat('erreur');
    }
    envoi.current = false;
  };

  const b = blocs[page];
  const termine = etat === 'ok' || etat === 'doublon';
  const minuteurBloc: ConfigMinuteur | undefined = b && (b.minuteur ?? circuitAlterne(b)?.config);

  return (
    <View style={{ flex: 1, backgroundColor: nuit.fond }}>
      <Lueur couleur={fin ? nuit.vert : nuit.rouge} />
      <View style={{ paddingTop: marges.top + 10, paddingHorizontal: 16, paddingBottom: 8, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Bouton icone={X} libelle="Quitter" onPress={onQuitter} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={page > 0 && !termine ? 'Bloc précédent' : undefined}
            disabled={page === 0 || termine}
            onPress={() => aller(page - 1)}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 36 }}
          >
            {page > 0 && !termine && <ChevronLeft size={16} color={nuit.texteDiscret} />}
            <Text style={styles.enTeteDoux}>{fin ? (termine ? 'Enregistrée' : 'Terminé') : `Bloc ${page + 1} sur ${blocs.length}`}</Text>
          </Pressable>
          <Chrono debut={d.debut} arret={termine} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[styles.titreSeance, { flex: 1 }]} numberOfLines={1}>
            {titreClient(seance.titre)}
          </Text>
          {!termine && <PastilleAdaptation a={d.adaptation} court={court} onPress={() => setAdapter(true)} />}
        </View>
        <View accessibilityRole="progressbar" aria-valuemin={0} aria-valuemax={blocs.length} aria-valuenow={valides.length} style={{ flexDirection: 'row', gap: 4 }}>
          {blocs.map((x, i) => (
            <Pressable
              key={x.id}
              accessibilityRole="button"
              accessibilityLabel={`Aller au bloc ${i + 1}${valides.includes(x.id) ? ', validé' : ''}`}
              onPress={() => !termine && aller(i)}
              hitSlop={{ top: 10, bottom: 10 }}
              style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i === page ? nuit.rouge : valides.includes(x.id) ? nuit.vert : nuit.surface }}
            />
          ))}
        </View>
      </View>

      <DefilementClavier ref={defilement} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingTop: 8, paddingBottom: 140, gap: 12 }}>
        {!pret ? null : fin ? (
          <Bilan
            blocs={blocs}
            adaptation={texteAdaptation(d.adaptation, court, lignes.filter((l) => remplacements[l.id]?.raison === RAISON_SANS_MATERIEL).length)}
            d={d}
            termine={termine}
            onAller={aller}
            onNote={(n) => maj((c) => ({ ...c, note: c.note === n ? null : n }))}
            onCommentaire={(com) => maj((c) => ({ ...c, com }))}
            commentaire={commentaire}
            difficulte={difficulte}
            onDifficulte={() => setDifficulte(!difficulte)}
            onAjouterDifficulte={ajouterDifficulte}
          />
        ) : (
          <>
            <View style={{ gap: 4 }}>
              <Text style={styles.kicker}>{enTeteBloc(b)}</Text>
              <Text style={styles.titreBloc}>{titreBloc(b.titre) || `Bloc ${page + 1}`}</Text>
              {!!consigneBloc(b) && <Text style={styles.doux}>{consigneBloc(b)}</Text>}
              {!!b.description && <Text style={styles.doux}>{b.description}</Text>}
              {(!!b.tempo || !!b.contraction) && (
                <View style={styles.puces}>
                  {!!b.tempo && <Puce texte={`Tempo ${b.tempo}`} />}
                  {!!b.contraction && <Puce texte={b.contraction} />}
                </View>
              )}
              {minuteurBloc && (
                <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                  <Bouton
                    contour
                    icone={Timer}
                    libelle={`Chrono · ${resumeMinuteur(minuteurBloc)}`}
                    onPress={() =>
                      router.push({
                        pathname: '/client/minuteur',
                        params: { config: JSON.stringify(minuteurBloc), titre: b.titre, noms: JSON.stringify(b.lignes.map((l) => faite(l).exercice.nom)) },
                      })
                    }
                  />
                </View>
              )}
            </View>
            {b.lignes.map((l, i) => (
              <View key={l.id} style={{ gap: 12 }}>
                {i > 0 && enchaine(b) && <Separateur texte="puis, sans pause" />}
                <CarteExercice
                  l={faite(l)}
                  prevu={remplacements[l.id] ? l.exercice.nom : undefined}
                  tag={enchaine(b) ? lettre(i) : undefined}
                  tours={enchaine(b)}
                  marques={marques}
                  d={d}
                  precedentes={precedentes(l)}
                  references={references}
                  onChanger={(k, m, v) => maj((c) => ({ ...c, vals: { ...c.vals, [k]: { ...c.vals[k], [m]: v } } }))}
                  onValider={(n) => maj((c) => validerSeries(c, faite(l), precedentes(l), n))}
                  onRemplir={(charge) =>
                    maj((c) => {
                      const vals = { ...c.vals };
                      for (let n = 1; n <= Math.max(1, l.series); n++) {
                        const k = `${l.id}:${n}`;
                        if (!vals[k]?.charge?.trim()) vals[k] = { ...vals[k], charge: String(charge) };
                      }
                      return { ...c, vals };
                    })
                  }
                  onRemplacer={() => setARemplacer(l)}
                />
              </View>
            ))}
            {fautifBloc(b) && (
              <Text accessibilityRole="alert" style={{ fontFamily: polices.texte, fontSize: 13, color: nuit.rougeDoux }}>
                Charge : de 0 à 1 000 kg. Répétitions, durée en secondes et calories : nombres entiers. Distance en mètres.
              </Text>
            )}
          </>
        )}
      </DefilementClavier>

      <View style={[styles.pied, { paddingBottom: marges.bottom + 14 }]}>
        {repos && <BandeauRepos repos={repos} onFin={() => setRepos(null)} onPasser={arreterRepos} />}
        {etat === 'erreur' && (
          <Text accessibilityRole="alert" style={{ fontFamily: polices.texte, fontSize: 13, color: nuit.rougeDoux }}>
            {erreur} Ta séance est gardée sur ce téléphone : réessaie.
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {fin ? (
            termine ? (
              <Principal libelle="Retour à l’accueil" couleur={nuit.vert} onPress={onQuitter} />
            ) : (
              <Principal
                libelle={etat === 'envoi' ? 'Enregistrement…' : 'Enregistrer la séance'}
                couleur={nuit.vert}
                desactive={etat === 'envoi' || (!sale(d) && !valides.length)}
                onPress={enregistrer}
              />
            )
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Lancer le repos de ${dureeRepos(reposDuBloc(b))}`}
                onPress={() => lancerRepos(reposDuBloc(b), titreBloc(b.titre) || `bloc ${page + 1}`)}
                style={({ pressed }) => [styles.secondaire, pressed && { opacity: 0.8 }]}
              >
                <Timer size={16} color={nuit.texte} />
                <Text style={styles.secondaireTexte}>Repos</Text>
              </Pressable>
              <Principal
                libelle={page === blocs.length - 1 ? 'Valider et terminer' : 'Valider le bloc'}
                fleche
                desactive={fautifBloc(b)}
                onPress={() => validerBloc(b)}
              />
            </>
          )}
        </View>
      </View>

      {adapter && (
        <FeuilleAdaptation
          seance={seance}
          lignes={seance.blocs.flatMap((x) => x.lignes)}
          actuelle={d.adaptation}
          onFermer={() => setAdapter(false)}
          onAppliquer={(a, auto) => {
            maj((c) => {
              const avant = c.remplacements ?? {};
              const suite = avecSansMateriel(avant, auto);
              // Exercice changé : les valeurs saisies pour l'autre ne valent plus.
              const vals = { ...c.vals };
              for (const l of seance.blocs.flatMap((x) => x.lignes))
                if (avant[l.id]?.exercice.id !== suite[l.id]?.exercice.id) for (let n = 1; n <= Math.max(1, l.series); n++) delete vals[`${l.id}:${n}`];
              return { ...c, vals, remplacements: suite, adaptation: a.minutes || a.sansMateriel ? a : undefined };
            });
            setAdapter(false);
            defilement.current?.scrollTo({ y: 0, animated: false });
          }}
        />
      )}

      {aRemplacer && (
        <FeuilleRemplacement
          l={aRemplacer}
          actuel={remplacements[aRemplacer.id]}
          onFermer={() => setARemplacer(null)}
          onChoisir={(r) => {
            const l = aRemplacer;
            // Les valeurs saisies pour l'autre exercice ne valent plus : on repart des cases vides.
            maj((c) => {
              const vals = { ...c.vals };
              for (let n = 1; n <= Math.max(1, l.series); n++) delete vals[`${l.id}:${n}`];
              const suite = { ...(c.remplacements ?? {}) };
              if (r) suite[l.id] = r;
              else delete suite[l.id];
              return { ...c, vals, remplacements: suite };
            });
            setARemplacer(null);
          }}
        />
      )}
    </View>
  );
}

/** La lueur en haut de l'écran : rouge pendant la séance, verte au bilan. */
export function Lueur({ couleur }: { couleur: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 340 }}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="lueur" cx="50%" cy="12%" rx="75%" ry="85%" fx="50%" fy="12%">
            <Stop offset="0" stopColor={couleur} stopOpacity={0.4} />
            <Stop offset="0.65" stopColor={couleur} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#lueur)" />
      </Svg>
    </View>
  );
}

function Chrono({ debut, arret }: { debut: string; arret: boolean }) {
  const [maintenant, setMaintenant] = useState(maintenantMs);
  useEffect(() => {
    if (arret) return;
    const t = setInterval(() => setMaintenant(maintenantMs()), 1000);
    return () => clearInterval(t);
  }, [arret]);
  const s = Math.max(0, Math.floor((maintenant - new Date(debut).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const texte = `${h ? `${h}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
  return (
    <View accessibilityLabel={`Temps écoulé ${texte}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 64, justifyContent: 'flex-end' }}>
      <Timer size={14} color={nuit.texteDiscret} />
      <Text style={[styles.enTeteDoux, { fontFamily: polices.chiffres }]}>{texte}</Text>
    </View>
  );
}

function Bouton({ icone: Icone, libelle, onPress, contour }: { icone: typeof X; libelle: string; onPress: () => void; contour?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
        contour && { borderWidth: 1, borderColor: nuit.bordureChamp, borderRadius: 10, paddingHorizontal: 10, backgroundColor: nuit.carte },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Icone size={16} color={contour ? nuit.texte : nuit.texteDiscret} />
      <Text style={[styles.enTeteDoux, contour && { color: nuit.texte }]}>{libelle}</Text>
    </Pressable>
  );
}

export function Principal({ libelle, onPress, desactive, couleur = nuit.rouge, fleche }: { libelle: string; onPress: () => void; desactive?: boolean; couleur?: string; fleche?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...etatA11y({ disabled: !!desactive })}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [styles.principal, { backgroundColor: couleur, shadowColor: couleur }, desactive && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}
    >
      <Text style={[styles.principalTexte, couleur === nuit.vert && { color: nuit.fond }]}>{libelle}</Text>
      {fleche && <ChevronRight size={18} color={couleurs.blanc} />}
    </Pressable>
  );
}

const Puce = ({ texte }: { texte: string }) => <Text style={styles.puce}>{texte}</Text>;

function Separateur({ texte }: { texte: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: nuit.surface }} />
      <Text style={[styles.doux, { fontSize: 13 }]}>{texte}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: nuit.surface }} />
    </View>
  );
}

function CarteExercice({
  l,
  prevu,
  tag,
  tours,
  marques,
  d,
  precedentes,
  references,
  onChanger,
  onValider,
  onRemplir,
  onRemplacer,
}: {
  l: LignePrescription;
  /** Marques des machines du club du client : « Sur ta machine Technogym ». */
  marques: readonly string[];
  /** Nom de l'exercice prévu par le coach, quand le client l'a remplacé. */
  prevu?: string;
  tag?: string;
  /** Superset, biset, circuit : une série est un tour (T1, T2…). */
  tours?: boolean;
  d: Brouillon;
  precedentes: Record<number, Valeurs>;
  references: Reference[];
  onChanger: (k: string, m: Mesure, v: string) => void;
  onValider: (n?: number) => void;
  onRemplir: (charge: number) => void;
  onRemplacer: () => void;
}) {
  const champs = champsSaisie(l);
  const chrono = chronoDeLigne(l);
  const numeros = Array.from({ length: Math.max(1, l.series) }, (_, i) => i + 1);
  const suggestion = champs[0].m === 'charge' && !prevu ? suggestionPourcentage(l.exercice.id, l.chargeIntensite ?? '', l.consignes ?? '', references) : null;
  const notes = prescriptionClient(l).split(' · ');
  const fait = (n: number) => champs.every((c) => !!d.vals[`${l.id}:${n}`]?.[c.m]?.trim() || proposition(l, c.m, precedentes[n]?.[c.m]) === undefined);
  const titre = (c: (typeof champs)[number]) => (c.m === 'charge' ? 'kg' : c.m === 'repetitions' ? 'Reps' : c.titre);

  return (
    <View accessibilityLabel={l.exercice.nom} style={styles.carte}>
      {l.exercice.videoUrl ? (
        <View>
          <VideoIntegree url={l.exercice.videoUrl} nom={l.exercice.nom} />
          {tag && <Text style={[styles.tag, { position: 'absolute', left: 10, top: 10 }]}>{tag}</Text>}
        </View>
      ) : null}
      <View style={{ padding: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          {tag && !l.exercice.videoUrl && <Text style={styles.tag}>{tag}</Text>}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={styles.nom}>{l.exercice.nom}</Text>
            {prevu && <Text style={{ fontFamily: polices.texte, fontSize: 13, color: nuit.orange }}>⇄ À la place de {prevu}</Text>}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remplacer ${l.exercice.nom}`}
            onPress={onRemplacer}
            hitSlop={6}
            style={({ pressed }) => [styles.remplacer, pressed && { opacity: 0.7 }]}
          >
            <ArrowLeftRight size={13} color={nuit.rougeDoux} />
            <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.rougeDoux }}>Remplacer</Text>
          </Pressable>
        </View>
        <View style={styles.puces}>
          {notes.map((n) => (
            <Puce key={n} texte={n} />
          ))}
        </View>
        <SurTaMachine exercice={l.exercice} marques={marques} sombre />
        {l.elastique && <PastilleElastique e={l.elastique} sombre />}
        {!!l.consignes?.trim() && <Text style={[styles.doux, { color: nuit.texteTertiaire }]}>{l.consignes.trim()}</Text>}
        <CetteSemaine ligne={l} sombre />
        <AllureVma sombre texte={`${semaineDe(l)} ${l.chargeIntensite ?? ''} ${l.consignes ?? ''}`} />
        <ZoneCardio sombre texte={`${semaineDe(l)} ${l.chargeIntensite ?? ''} ${l.consignes ?? ''}`} />
        <RemplirAvecMontre l={l} dejaRempli={!!d.vals[`${l.id}:1`]?.duree?.trim()} onChanger={onChanger} />
        {chrono && (
          <View style={{ alignSelf: 'flex-start' }}>
            <Bouton
              contour
              icone={Timer}
              libelle={`Chrono · ${l.minuteur ? resumeMinuteur(chrono) : resumeChronoCourse(chrono)}`}
              onPress={() => router.push({ pathname: '/client/minuteur', params: { config: JSON.stringify(chrono), titre: l.exercice.nom } })}
            />
          </View>
        )}
        {suggestion?.rm != null && suggestion.chargeMin !== null && (
          <Pressable accessibilityRole="button" onPress={() => onRemplir(suggestion.chargeMin!)} style={styles.suggestion}>
            <Text style={{ fontFamily: polices.texte, fontSize: 13, color: nuit.texteSecondaire, flex: 1 }}>
              Suggestion : {suggestion.chargeMin}
              {suggestion.chargeMax !== suggestion.chargeMin ? `–${suggestion.chargeMax}` : ''} kg ({suggestion.pourcentMin} % de ton 1RM)
            </Text>
            <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.rougeDoux }}>Utiliser</Text>
          </Pressable>
        )}

        <View style={{ flexDirection: 'row', gap: 6, marginTop: 2 }}>
          <View style={{ width: 28 }} />
          {champs.map((c) => (
            <Text key={c.m} numberOfLines={1} style={[styles.doux, { flex: 1, fontSize: 13 }]}>
              {titre(c)}
            </Text>
          ))}
          <View style={{ width: 36 }} />
        </View>
        {numeros.map((n) => {
          const k = `${l.id}:${n}`;
          const v = d.vals[k] ?? {};
          const ok = fait(n) && champs.some((c) => !!v[c.m]?.trim());
          return (
            <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ width: 28, fontFamily: polices.texteGras, fontSize: 13, color: nuit.texteTertiaire }}>{tours ? `T${n}` : `S${n}`}</Text>
              {champs.map((c) => {
                const p = proposition(l, c.m, precedentes[n]?.[c.m]);
                return (
                  <TextInput
                    key={c.m}
                    accessibilityLabel={`${l.exercice.nom}, série ${n}, ${c.titre.toLowerCase().replace(/ \(.*\)/, '')}`}
                    aria-invalid={invalide(c, v[c.m])}
                    {...clavier(c)}
                    placeholder={p !== undefined ? ecrit(p, c.m) : c.unite}
                    placeholderTextColor={nuit.propose}
                    value={v[c.m] ?? ''}
                    onChangeText={(x) => onChanger(k, c.m, x)}
                    style={[styles.champ, invalide(c, v[c.m]) && { borderColor: nuit.rouge }]}
                  />
                );
              })}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ok ? `Série ${n} validée` : `Valider la série ${n} de ${l.exercice.nom}`}
                onPress={() => onValider(n)}
                hitSlop={6}
                style={[styles.coche, ok && { backgroundColor: nuit.vert, borderColor: nuit.vert }]}
              >
                <Check size={15} color={ok ? nuit.fond : '#4A4E59'} strokeWidth={3} />
              </Pressable>
            </View>
          );
        })}
        {champs.some((c) => c.m === 'distance') && (
          <AllureReelle sombre texte={`${semaineDe(l)} ${l.chargeIntensite ?? ''} ${l.consignes ?? ''}`} series={numeros.map((n) => d.vals[`${l.id}:${n}`] ?? {})} prevuS={l.dureeS ?? dureePrevue(l)} />
        )}
      </View>
    </View>
  );
}

function BandeauRepos({ repos, onFin, onPasser }: { repos: Repos; onFin: () => void; onPasser: () => void }) {
  const [maintenant, setMaintenant] = useState(maintenantMs);
  useEffect(() => {
    const t = setInterval(() => setMaintenant(maintenantMs()), 250);
    return () => clearInterval(t);
  }, []);
  // Calculé depuis l'heure de fin : reste juste si l'appli passe en arrière-plan.
  const restant = Math.max(0, Math.ceil((repos.finMs - maintenant) / 1000));
  useEffect(() => {
    if (restant === 0) {
      vibrer();
      onFin();
    }
  }, [restant, onFin]);
  return (
    <View accessibilityRole={'timer' as never} style={styles.repos}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.doux, { fontSize: 13 }]}>Repos · {repos.libelle}</Text>
        <Text style={{ fontFamily: polices.chiffres, fontSize: 26, color: nuit.texte }}>
          {Math.floor(restant / 60)}:{String(restant % 60).padStart(2, '0')}
        </Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onPasser} style={({ pressed }) => [styles.secondaire, { flex: 0, paddingHorizontal: 16 }, pressed && { opacity: 0.8 }]}>
        <Text style={styles.secondaireTexte}>Passer</Text>
      </Pressable>
    </View>
  );
}

function Bilan({
  blocs,
  adaptation,
  d,
  termine,
  onAller,
  onNote,
  onCommentaire,
  commentaire,
  difficulte,
  onDifficulte,
  onAjouterDifficulte,
}: {
  blocs: Bloc[];
  /** Version courte, sans matériel : ce que le coach lira. */
  adaptation: string;
  d: Brouillon;
  termine: boolean;
  onAller: (n: number) => void;
  onNote: (n: number) => void;
  onCommentaire: (v: string) => void;
  commentaire: React.RefObject<ComponentRef<typeof TextInput> | null>;
  difficulte: boolean;
  onDifficulte: () => void;
  onAjouterDifficulte: (x: string) => void;
}) {
  const valides = d.valides ?? [];
  const kg = tonnage(d.vals);
  const [fin] = useState(maintenantMs);
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text style={[styles.kicker, { color: nuit.vert }]}>{termine ? 'Séance enregistrée' : 'Bravo !'}</Text>
        <Text style={styles.titreBloc}>{termine ? 'À la prochaine !' : 'Séance terminée'}</Text>
        {termine && <Text style={styles.doux}>Ton coach voit ta séance, tes charges et ton ressenti.</Text>}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Stat valeur={dureeSeance(d.debut, fin)} libelle="durée" />
        <Stat valeur={`${blocs.filter((b) => valides.includes(b.id)).length}/${blocs.length}`} libelle="blocs" />
        {kg > 0 && <Stat valeur={`${kg.toLocaleString('fr-FR')} kg`} libelle="soulevés" />}
      </View>
      <View style={[styles.carte, { padding: 12, gap: 8 }]}>
        {!!adaptation && <Text style={styles.changement}>{adaptation}</Text>}
        {blocs.map((b, i) => {
          const ok = valides.includes(b.id);
          return (
            <View key={b.id} style={{ gap: 6 }}>
              <Pressable accessibilityRole="button" disabled={termine} onPress={() => onAller(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 }}>
                <Text style={{ flex: 1, fontFamily: polices.texte, fontSize: 14, color: nuit.texteSecondaire }} numberOfLines={1}>
                  {i + 1} · {titreBloc(b.titre) || b.lignes.map((l) => l.exercice.nom).join(' + ')}
                </Text>
                {ok ? <CheckCircle2 size={18} color={nuit.vert} /> : <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.rougeDoux }}>à faire</Text>}
              </Pressable>
              {b.lignes
                .filter((l) => d.remplacements?.[l.id])
                .map((l) => (
                  <Text key={l.id} style={styles.changement}>
                    ⇄ {l.exercice.nom} → {d.remplacements![l.id].exercice.nom} ({d.remplacements![l.id].raison.toLowerCase()})
                  </Text>
                ))}
            </View>
          );
        })}
      </View>
      {!termine && (
        <View style={[styles.carte, { padding: 12, gap: 10 }]}>
          <Text style={styles.nom}>
            Ressenti (effort perçu) <Text style={{ fontFamily: polices.chiffres, color: nuit.doux }}>{d.note ?? '—'}/10</Text>
          </Text>
          <Text style={[styles.doux, { fontSize: 13 }]}>1 = très facile · 10 = effort maximal. Facultatif.</Text>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' }}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={`Ressenti ${n} sur 10`}
                {...etatA11y({ checked: d.note === n })}
                onPress={() => onNote(n)}
                style={[styles.note, d.note === n && { backgroundColor: nuit.rouge, borderColor: nuit.rouge }]}
              >
                <Text style={{ fontFamily: polices.texteMoyen, fontSize: 14, color: d.note === n ? couleurs.blanc : nuit.texteSecondaire }}>{n}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" onPress={onDifficulte} style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
            <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.rougeDoux }}>Signaler une difficulté</Text>
          </Pressable>
          {difficulte && (
            <View style={styles.puces}>
              {DIFFICULTES.map((x) => (
                <Pressable key={x} accessibilityRole="button" onPress={() => onAjouterDifficulte(x)} style={styles.choix}>
                  <Text style={styles.choixTexte}>{x}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <TextInput
            ref={commentaire}
            multiline
            maxLength={1000}
            accessibilityLabel="Commentaire pour le coach"
            placeholder="Un mot pour ton coach (facultatif)"
            placeholderTextColor={nuit.propose}
            value={d.com}
            onChangeText={onCommentaire}
            style={[styles.champ, { height: undefined, minHeight: 72, paddingTop: 10, textAlignVertical: 'top', flex: 0 }]}
          />
        </View>
      )}
    </>
  );
}

function Stat({ valeur, libelle }: { valeur: string; libelle: string }) {
  return (
    <View style={[styles.carte, { flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4 }]}>
      <Text style={{ fontFamily: polices.titre, fontSize: 26, color: nuit.texte, letterSpacing: 0.5 }} numberOfLines={1} adjustsFontSizeToFit>
        {valeur}
      </Text>
      <Text style={[styles.doux, { fontSize: 13 }]}>{libelle}</Text>
    </View>
  );
}

/** En haut de la séance : « Adapter » (pas le temps, pas de matériel), ou ce qui est déjà adapté. */
function PastilleAdaptation({ a, court, onPress }: { a?: Adaptation; court: ReturnType<typeof versionCourte> | null; onPress: () => void }) {
  const morceaux = [a?.minutes && court ? `~${court.apresMin} min` : '', a?.sansMateriel ? 'sans matériel' : ''].filter(Boolean);
  const actif = morceaux.length > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={actif ? `Séance adaptée : ${morceaux.join(', ')}. Modifier` : 'Adapter ma séance : version courte ou sans matériel'}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.pastille, actif && { borderColor: nuit.orange, backgroundColor: '#2B1C10' }, pressed && { opacity: 0.75 }]}
    >
      {a?.sansMateriel && !a.minutes ? <Home size={14} color={nuit.orange} /> : <Clock size={14} color={actif ? nuit.orange : nuit.texte} />}
      <Text style={[styles.pastilleTexte, actif && { color: nuit.orange }]} numberOfLines={1}>
        {actif ? morceaux.join(' · ') : 'Adapter'}
      </Text>
    </Pressable>
  );
}

/**
 * « Je n'ai que 30 minutes », « je suis à l'hôtel » : le client choisit, voit tout de suite ce qui change, puis
 * applique. La séance du coach n'est pas modifiée, seulement celle d'aujourd'hui ; le coach lit l'adaptation.
 */
function FeuilleAdaptation({
  seance,
  lignes,
  actuelle,
  onFermer,
  onAppliquer,
}: {
  seance: Seance;
  lignes: LignePrescription[];
  actuelle?: Adaptation;
  onFermer: () => void;
  /** auto : remplacements « Sans matériel » à poser (null : les retirer). */
  onAppliquer: (a: Adaptation, auto: Record<string, Remplacement> | null) => void;
}) {
  const catalogue = useCharger(() => depot.catalogue(), 'catalogue');
  const [minutes, setMinutes] = useState<number | undefined>(actuelle?.minutes);
  const [libre, setLibre] = useState(!!actuelle?.sansMateriel);
  const marges = useSafeAreaInsets();
  const complet = useMemo(() => estimerMinutes(seance, seance.blocs.filter((b) => b.lignes.length)), [seance]);
  const durees = DUREES_COURTES.filter((m) => m <= complet - 5);
  const court = useMemo(() => (minutes ? versionCourte(seance, minutes) : null), [seance, minutes]);
  const auto = useMemo(() => (libre && catalogue.donnee ? remplacementsSansMateriel(lignes, catalogue.donnee) : null), [libre, catalogue.donnee, lignes]);
  const gardees = new Set((court?.blocs ?? seance.blocs).flatMap((b) => b.lignes.map((l) => l.id)));
  const remplaces = auto ? lignes.filter((l) => gardees.has(l.id) && auto.remplacements[l.id]) : [];
  const sansEquivalent = auto ? lignes.filter((l) => gardees.has(l.id) && auto.sansEquivalent.includes(l.exercice.nom)) : [];
  const attente = libre && !catalogue.donnee;
  const choix = (actif: boolean, libelle: string, onPress: () => void, detail?: string) => (
    <Pressable
      key={libelle}
      accessibilityRole="radio"
      {...etatA11y({ checked: actif })}
      onPress={onPress}
      style={[styles.choix, { alignItems: 'center' }, actif && { backgroundColor: nuit.rouge, borderColor: nuit.rouge }]}
    >
      <Text style={[styles.choixTexte, actif && { color: couleurs.blanc }]}>{libelle}</Text>
      {!!detail && <Text style={[styles.doux, { fontSize: 13 }, actif && { color: '#FFD9DA' }]}>{detail}</Text>}
    </Pressable>
  );

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onFermer}>
      <Pressable accessibilityLabel="Fermer" onPress={onFermer} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} />
      <View style={[styles.feuille, { paddingBottom: marges.bottom + 16, maxHeight: '88%' }]}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: nuit.bordureForte, alignSelf: 'center' }} />
        <Text style={[styles.nom, { fontSize: 17 }]}>Adapter ma séance d’aujourd’hui</Text>
        <ScrollView contentContainerStyle={{ gap: 12 }}>
          <View style={{ gap: 6 }}>
            <Text style={[styles.doux, { fontSize: 13 }]}>Combien de temps as-tu ?</Text>
            <View accessibilityRole="radiogroup" style={styles.puces}>
              {choix(!minutes, 'Séance complète', () => setMinutes(undefined), `~${complet} min`)}
              {durees.map((m) => choix(minutes === m, `${m} min`, () => setMinutes(m)))}
            </View>
            {!durees.length && <Text style={[styles.doux, { fontSize: 13 }]}>Ta séance est déjà courte (~{complet} min).</Text>}
          </View>
          <View style={{ gap: 6 }}>
            <Text style={[styles.doux, { fontSize: 13 }]}>Où t’entraînes-tu ?</Text>
            <View accessibilityRole="radiogroup" style={styles.puces}>
              {choix(!libre, 'Avec mon matériel', () => setLibre(false))}
              {choix(libre, 'Sans matériel', () => setLibre(true), 'hôtel, maison')}
            </View>
          </View>

          {(court || libre) && (
            <View style={[styles.carte, { padding: 12, gap: 6, backgroundColor: nuit.champ }]}>
              {court && (
                <>
                  <Text style={styles.nom}>
                    ~{court.apresMin} min <Text style={styles.doux}>au lieu de ~{court.avantMin}</Text>
                  </Text>
                  {!!(court.blocsRetires.length + court.exercicesRetires.length) && (
                    <Text style={styles.apercu}>Retirés : {[...court.blocsRetires, ...court.exercicesRetires].join(', ')}</Text>
                  )}
                  {!!court.seriesReduites.length && <Text style={styles.apercu}>Une série de moins : {court.seriesReduites.join(', ')}</Text>}
                  <Text style={styles.apercu}>
                    Tu gardes {court.blocs.length} bloc{court.blocs.length > 1 ? 's' : ''} : {court.blocs.map((b) => titreBloc(b.titre) || b.lignes[0]?.exercice.nom).join(', ')}.
                  </Text>
                  {court.depasse && <Text style={[styles.apercu, { color: nuit.orange }]}>Au plus court, l’échauffement et le mouvement principal restent : compte ~{court.apresMin} min.</Text>}
                </>
              )}
              {libre &&
                (attente ? (
                  <Text style={styles.apercu}>{catalogue.erreur ?? 'Recherche des exercices sans matériel…'}</Text>
                ) : remplaces.length ? (
                  <>
                    <Text style={[styles.nom, { fontSize: 14, marginTop: court ? 4 : 0 }]}>
                      {remplaces.length} exercice{remplaces.length > 1 ? 's' : ''} au poids du corps
                    </Text>
                    {remplaces.map((l) => (
                      <Text key={l.id} style={styles.apercu}>
                        ⇄ {l.exercice.nom} → {auto!.remplacements[l.id].exercice.nom}
                      </Text>
                    ))}
                  </>
                ) : (
                  <Text style={styles.apercu}>Ta séance se fait déjà sans matériel.</Text>
                ))}
              {!!sansEquivalent.length && (
                <Text style={[styles.apercu, { color: nuit.orange }]}>
                  Pas d’équivalent trouvé pour {sansEquivalent.map((l) => l.exercice.nom).join(', ')} : touche « Remplacer » sur l’exercice, ou passe-le.
                </Text>
              )}
            </View>
          )}
          <Text style={styles.info}>Seulement pour aujourd’hui : ton programme ne change pas. Ton coach verra ce que tu as adapté.</Text>
          {actuelle && (
            <Pressable accessibilityRole="button" onPress={() => onAppliquer({}, null)} style={{ alignSelf: 'center', minHeight: 32, justifyContent: 'center' }}>
              <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.orange }}>Revenir à la séance prévue par mon coach</Text>
            </Pressable>
          )}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" onPress={onFermer} style={({ pressed }) => [styles.secondaire, pressed && { opacity: 0.8 }]}>
            <Text style={styles.secondaireTexte}>Annuler</Text>
          </Pressable>
          <Principal
            libelle="Appliquer"
            desactive={attente}
            onPress={() => onAppliquer({ ...(minutes ? { minutes } : {}), ...(libre ? { sansMateriel: true } : {}) }, auto?.remplacements ?? null)}
          />
        </View>
      </View>
    </Modal>
  );
}

/** Choisir un autre exercice : la raison, les exercices similaires du catalogue, ou une recherche par nom. */
function FeuilleRemplacement({
  l,
  actuel,
  onFermer,
  onChoisir,
}: {
  l: LignePrescription;
  actuel?: Remplacement;
  onFermer: () => void;
  /** null : revenir à l'exercice prévu par le coach. */
  onChoisir: (r: Remplacement | null) => void;
}) {
  const catalogue = useCharger(() => depot.catalogue(), 'catalogue');
  const [raison, setRaison] = useState<string>(actuel?.raison ?? RAISONS_REMPLACEMENT[0]);
  const [recherche, setRecherche] = useState('');
  const [choisi, setChoisi] = useState<Exercice | undefined>();
  const marges = useSafeAreaInsets();
  const proposes = useMemo(() => {
    const liste = catalogue.donnee ?? [];
    return recherche.trim() ? rechercherExercices(liste, recherche, undefined, 20).exercices.filter((e) => e.id !== l.exercice.id) : similaires(liste, l.exercice, 4);
  }, [catalogue.donnee, recherche, l.exercice]);

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onFermer}>
      <Pressable accessibilityLabel="Fermer" onPress={onFermer} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} />
      <View style={[styles.feuille, { paddingBottom: marges.bottom + 16 }]}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: nuit.bordureForte, alignSelf: 'center' }} />
        <Text style={[styles.nom, { fontSize: 17 }]}>Remplacer « {l.exercice.nom} »</Text>
        <View style={{ gap: 6 }}>
          <Text style={[styles.doux, { fontSize: 13 }]}>Pourquoi ?</Text>
          <View style={styles.puces}>
            {RAISONS_REMPLACEMENT.map((x) => (
              <Pressable
                key={x}
                accessibilityRole="radio"
                {...etatA11y({ checked: raison === x })}
                onPress={() => setRaison(x)}
                style={[styles.choix, raison === x && { backgroundColor: nuit.rouge, borderColor: nuit.rouge }]}
              >
                <Text style={[styles.choixTexte, raison === x && { color: couleurs.blanc }]}>{x}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={[styles.recherche, !!recherche && { borderColor: nuit.rouge }]}>
          <Search size={16} color={nuit.propose} />
          <TextInput
            accessibilityLabel="Chercher un exercice par son nom"
            placeholder="Chercher un exercice par son nom…"
            placeholderTextColor={nuit.propose}
            value={recherche}
            onChangeText={setRecherche}
            autoCorrect={false}
            style={{ flex: 1, height: 42, fontFamily: polices.texte, fontSize: 15, color: nuit.texte }}
          />
          {!!recherche && (
            <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" onPress={() => setRecherche('')} hitSlop={8}>
              <X size={16} color={nuit.doux} />
            </Pressable>
          )}
        </View>
        <Text style={[styles.doux, { fontSize: 13 }]}>
          {catalogue.erreur
            ? catalogue.erreur
            : !catalogue.donnee
              ? 'Chargement des exercices…'
              : recherche.trim()
                ? `${proposes.length} résultat${proposes.length > 1 ? 's' : ''}`
                : proposes.length
                  ? 'Similaires (mêmes muscles) :'
                  : 'Tape le nom d’un exercice pour le trouver.'}
        </Text>
        <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
          {proposes.map((e) => (
            <Pressable
              key={e.id}
              accessibilityRole="radio"
              {...etatA11y({ checked: choisi?.id === e.id })}
              onPress={() => setChoisi(e)}
              style={[styles.alternative, choisi?.id === e.id && { borderColor: nuit.rouge, backgroundColor: '#2A1416' }]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.nom, { fontSize: 14 }]}>{e.nom}</Text>
                <Text style={[styles.doux, { fontSize: 13 }]} numberOfLines={1}>
                  {[e.famille, ...(e.materiel ?? [])].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {choisi?.id === e.id && <CheckCircle2 size={18} color={nuit.rouge} />}
            </Pressable>
          ))}
        </ScrollView>
        <Text style={styles.info}>Mêmes séries et répétitions que prévu. Ton coach verra le remplacement et la raison.</Text>
        {actuel && (
          <Pressable accessibilityRole="button" onPress={() => onChoisir(null)} style={{ alignSelf: 'center', minHeight: 32, justifyContent: 'center' }}>
            <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.orange }}>Revenir à l’exercice prévu par mon coach</Text>
          </Pressable>
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" onPress={onFermer} style={({ pressed }) => [styles.secondaire, pressed && { opacity: 0.8 }]}>
            <Text style={styles.secondaireTexte}>Annuler</Text>
          </Pressable>
          <Principal
            libelle="Remplacer"
            desactive={!choisi}
            onPress={() =>
              choisi &&
              onChoisir({
                exercice: { id: choisi.id, nom: choisi.nom, videoUrl: choisi.videoUrl, famille: choisi.famille, materiel: choisi.materiel, muscles: choisi.muscles },
                raison,
              })
            }
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  enTeteDoux: { fontFamily: polices.texte, fontSize: 13.5, color: nuit.texteDiscret },
  titreSeance: { fontFamily: polices.titre, fontSize: 20, letterSpacing: 0.8, color: couleurs.blanc },
  kicker: { fontFamily: polices.texteGras, fontSize: 13, letterSpacing: 0.9, textTransform: 'uppercase', color: '#FF5A5F' },
  titreBloc: { fontFamily: polices.titre, fontSize: 32, letterSpacing: 0.6, lineHeight: 34, color: couleurs.blanc },
  doux: { fontFamily: polices.texte, fontSize: 13, color: nuit.doux },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  puce: { fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.texteSecondaire, backgroundColor: nuit.bordure, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  carte: { backgroundColor: nuit.carte, borderWidth: 1, borderColor: nuit.bordure, borderRadius: 14, overflow: 'hidden' },
  tag: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.blanc, backgroundColor: nuit.rouge, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  nom: { fontFamily: polices.texteGras, fontSize: 15.5, color: couleurs.blanc },
  remplacer: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#5A2427', borderRadius: 8, paddingHorizontal: 8, minHeight: 30 },
  champ: {
    flex: 1,
    minWidth: 0,
    height: 42,
    borderWidth: 1,
    borderColor: nuit.bordureChamp,
    backgroundColor: nuit.champ,
    borderRadius: 9,
    paddingHorizontal: 10,
    fontFamily: polices.texte,
    fontSize: 16,
    color: couleurs.blanc,
  },
  coche: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: nuit.bordureForte, alignItems: 'center', justifyContent: 'center' },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1, borderColor: '#5A2427', backgroundColor: '#2A1416', padding: 10 },
  pied: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 12, gap: 10, backgroundColor: 'rgba(14,15,19,0.96)', borderTopWidth: 1, borderTopColor: '#1E2027' },
  principal: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  principalTexte: { fontFamily: polices.texteGras, fontSize: 16, color: couleurs.blanc },
  secondaire: { flex: 0, minWidth: 96, height: 52, borderRadius: 12, borderWidth: 1, borderColor: nuit.bordureChamp, backgroundColor: '#1C1E25', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  secondaireTexte: { fontFamily: polices.texteGras, fontSize: 15, color: nuit.texte },
  repos: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: nuit.carte, borderWidth: 1, borderColor: nuit.bordure, borderRadius: 14, padding: 12 },
  note: { width: '18%', height: 38, borderRadius: 8, borderWidth: 1, borderColor: nuit.bordureChamp, alignItems: 'center', justifyContent: 'center' },
  choix: { borderWidth: 1, borderColor: nuit.bordureForte, borderRadius: 18, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  choixTexte: { fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.texteSecondaire },
  changement: { fontFamily: polices.texte, fontSize: 13, color: nuit.orange, backgroundColor: '#2B1C10', borderRadius: 8, padding: 8, overflow: 'hidden' },
  feuille: { backgroundColor: nuit.carte, borderTopWidth: 1, borderTopColor: nuit.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, gap: 12 },
  recherche: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: nuit.bordureForte, backgroundColor: nuit.champ, borderRadius: 10, paddingHorizontal: 12 },
  alternative: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: nuit.surface, backgroundColor: nuit.champ, borderRadius: 12, padding: 10, minHeight: 52 },
  pastille: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: nuit.bordureChamp, backgroundColor: nuit.carte, borderRadius: 16, paddingHorizontal: 10, minHeight: 32, maxWidth: 190 },
  pastilleTexte: { fontFamily: polices.texteMoyen, fontSize: 13, color: nuit.texte },
  apercu: { fontFamily: polices.texte, fontSize: 13, color: nuit.texteSecondaire },
  info: { fontFamily: polices.texte, fontSize: 13, color: '#7FDCA4', backgroundColor: '#11281B', borderRadius: 10, padding: 10, overflow: 'hidden' },
});
