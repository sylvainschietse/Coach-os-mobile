// Rubrique « Sport » du suivi : courses, sorties vélo, marches, séances sur les machines Technogym… lues dans
// Health Connect (Android) ou Apple Santé (iPhone), et activités libres ajoutées par le client (cours collectif, muscu à lui…).
// Le client autorise la lecture, synchronise et ajoute ; son coach voit la même liste et les totaux.
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { activites } from '@/data/activites';
import { derniereSynchro, nomServiceSante, synchroniserSport } from '@/data/synchro-sport';
import { estLibre, estTechnogym, formaterDistance, formaterDuree, libelleSport, rythme, SOURCES, SPORTS, totauxParSemaine, type Activite } from '@/domain/activites';
import * as appleSante from '@/lib/apple-sante';
import { jourParis, lundiDe } from '@/domain/entrainement';
import { accesAccordes, demanderAcces, diagnostiquer, etatHealthConnect, ouvrirReglages, type DiagnosticHealthConnect, type EtatHealthConnect } from '@/lib/health-connect';
import { messageErreur, useCharger } from '@/lib/useCharger';

import { Bouton, Carte, Chargement, Erreur, SousTitre, Texte } from '../composants';
import { couleurs, espace } from '../theme';
import { CommentaireCoach, commenteeActivite, infosActivite, MotDuCoach } from '../entrainement/commentaire-seance';
import { AjoutActiviteLibre, DetailActiviteLibre, FormulaireActiviteLibre } from './activite-libre';

const APPLIS: Record<string, string> = {
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.strava': 'Strava',
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.suunto.android': 'Suunto',
  'com.polar.polarflow': 'Polar Flow',
  'com.coros.coros': 'COROS',
};
const nomAppli = (p?: string) => (!p ? '' : estTechnogym(p) ? 'Technogym' : (APPLIS[p] ?? p.replace(/ \(.*\)$/, '')));

const quand = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const quandJour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
const jourCourt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });

const LIBELLES_ACCES: Record<string, string> = {
  ExerciseSession: 'séances',
  Distance: 'distance',
  ElevationGained: 'dénivelé',
  HeartRate: 'fréquence cardiaque',
  TotalCaloriesBurned: 'calories',
  Steps: 'pas',
  SleepSession: 'sommeil',
  Weight: 'poids',
  BodyFat: 'masse grasse',
  LeanBodyMass: 'masse maigre',
  BodyWaterMass: 'eau corporelle',
  BoneMass: 'masse osseuse',
  BasalMetabolicRate: 'métabolisme de base',
};
const parAppli = (r: Record<string, number>, unite: (n: number) => string) => {
  const l = Object.entries(r).sort((a, b) => b[1] - a[1]);
  return l.length ? l.map(([o, n]) => `${nomAppli(o) || o} : ${unite(n)}`).join(' · ') : 'rien';
};

/** Ce que CoachGo voit dans Health Connect : pour comprendre une synchro qui ne ramène rien. */
function Verification() {
  const [d, setD] = useState<DiagnosticHealthConnect | null>(null);
  const [occupe, setOccupe] = useState(false);
  async function verifier() {
    setOccupe(true);
    try {
      setD(await diagnostiquer());
    } finally {
      setOccupe(false);
    }
  }
  const manquants = d ? Object.keys(LIBELLES_ACCES).filter((t) => !d.accordes.includes(t as never)) : [];
  return (
    <>
      <Bouton variante="discret" libelle="Vérifier Health Connect" onPress={verifier} chargement={occupe} />
      {d && (
        <View style={{ gap: espace(1) }}>
          <Texte style={{ fontSize: 13 }}>Health Connect : {d.etat === 'disponible' ? 'disponible' : d.etat === 'a_installer' ? 'à installer ou mettre à jour' : 'indisponible'}</Texte>
          <Texte style={{ fontSize: 13 }}>
            Accès accordés : {d.accordes.length ? d.accordes.map((t) => LIBELLES_ACCES[t]).join(', ') : 'aucun'}
            {manquants.length && d.accordes.length ? ` (manquent : ${manquants.map((t) => LIBELLES_ACCES[t]).join(', ')})` : ''}
          </Texte>
          <Texte style={{ fontSize: 13 }}>Séances sur 30 jours : {parAppli(d.seances, (n) => String(n))}</Texte>
          <Texte style={{ fontSize: 13 }}>Pas sur 7 jours : {parAppli(d.pas, (n) => n.toLocaleString('fr-FR'))}</Texte>
          <Texte style={{ fontSize: 13 }}>Nuits sur 7 jours : {parAppli(d.nuits, (n) => String(n))}</Texte>
          {!!d.erreur && <Erreur message={d.erreur} />}
          <Texte doux style={{ fontSize: 12 }}>
            Si ta montre n’apparaît pas ici, c’est l’appli de la montre qui n’envoie pas vers Health Connect : vérifie ses réglages, puis synchronise la montre.
          </Texte>
        </View>
      )}
    </>
  );
}

/** Accès à Health Connect et synchronisation, sur le téléphone du client seulement. */
function Connexion({ clientId, onSynchro }: { clientId: string; onSynchro: () => void }) {
  const [etat, setEtat] = useState<EtatHealthConnect | null>(null);
  const [acces, setAcces] = useState(false);
  const [derniere, setDerniere] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');
  const auto = useRef(false);

  const synchroniser = useCallback(async () => {
    setOccupe(true);
    setErreur('');
    try {
      const r = await synchroniserSport(clientId);
      setMessage(r.lues ? `${r.lues} séance${r.lues > 1 ? 's' : ''} lue${r.lues > 1 ? 's' : ''} dans ${nomServiceSante}.` : `Aucune nouvelle séance dans ${nomServiceSante}.`);
      setDerniere(await derniereSynchro(clientId));
      onSynchro();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }, [clientId, onSynchro]);

  useEffect(() => {
    let annule = false;
    (async () => {
      const e = await etatHealthConnect();
      const a = e === 'disponible' && (await accesAccordes()).includes('ExerciseSession');
      if (annule) return;
      setEtat(e);
      setAcces(a);
      setDerniere(await derniereSynchro(clientId));
      // Synchro automatique à l'ouverture de la rubrique, une fois.
      if (a && !auto.current) {
        auto.current = true;
        synchroniser();
      }
    })();
    return () => {
      annule = true;
    };
  }, [clientId, synchroniser]);

  async function autoriser() {
    setErreur('');
    try {
      const ok = (await demanderAcces()).includes('ExerciseSession');
      setAcces(ok);
      if (ok) await synchroniser();
      else setErreur('Accès non accordé : sans lui, CoachGo ne peut pas lire tes séances.');
    } catch (e) {
      setErreur(messageErreur(e));
    }
  }

  if (!etat) return null;
  if (etat === 'indisponible')
    return (
      <Carte>
        <SousTitre>Montre et applis de sport</SousTitre>
        <Texte doux style={{ fontSize: 14 }}>
          {Platform.OS === 'android'
            ? 'Health Connect n’est pas disponible : il faut Android 8 ou plus et la dernière version de CoachGo.'
            : 'La lecture automatique de tes séances se fait sur ton téléphone, avec Apple Santé (iPhone) ou Health Connect (Android). Ouvre CoachGo sur ton téléphone.'}
        </Texte>
      </Carte>
    );
  if (etat === 'a_installer')
    return (
      <Carte>
        <SousTitre>Montre et applis de sport</SousTitre>
        <Texte doux style={{ fontSize: 14 }}>Installe ou mets à jour Health Connect pour que CoachGo lise tes courses.</Texte>
        <Bouton libelle="Installer Health Connect" onPress={() => Linking.openURL('market://details?id=com.google.android.apps.healthdata')} />
      </Carte>
    );
  return (
    <Carte>
      <SousTitre>Montre et applis de sport</SousTitre>
      {acces ? (
        <>
          <Texte doux style={{ fontSize: 14 }}>
            Tes séances arrivent depuis Health Connect{derniere ? ` · dernière synchro ${quand(derniere)}` : ''}. Ton coach les voit aussi.
          </Texte>
          <Bouton libelle="Synchroniser maintenant" onPress={synchroniser} chargement={occupe} />
          <Bouton variante="discret" libelle="Réglages Health Connect" onPress={ouvrirReglages} />
        </>
      ) : (
        <>
          <Texte style={{ fontSize: 15 }}>
            CoachGo peut lire tes courses, sorties vélo, marches et séances sur les machines Technogym : distance, durée, allure, fréquence cardiaque et dénivelé.
          </Texte>
          <Texte doux style={{ fontSize: 14 }}>
            Dans Garmin Connect, Strava, Samsung Health ou l’appli Technogym, active d’abord l’envoi vers Health Connect (Réglages, Applis connectées, Health Connect). Les 30 derniers jours seront importés.
          </Texte>
          <Bouton libelle="Autoriser la lecture" onPress={autoriser} />
        </>
      )}
      {!!message && <Texte doux style={{ fontSize: 13 }}>{message}</Texte>}
      {!!erreur && <Erreur message={erreur} />}
      <Verification />
    </Carte>
  );
}

/** Accès à Apple Santé et synchronisation, sur l'iPhone du client. */
function ConnexionAppleSante({ clientId, onSynchro }: { clientId: string; onSynchro: () => void }) {
  const [dispo, setDispo] = useState<boolean | null>(null);
  const [posee, setPosee] = useState(false);
  const [derniere, setDerniere] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');
  const auto = useRef(false);

  const synchroniser = useCallback(async () => {
    setOccupe(true);
    setErreur('');
    try {
      const r = await synchroniserSport(clientId);
      setMessage(
        r.lues
          ? `${r.lues} séance${r.lues > 1 ? 's' : ''} lue${r.lues > 1 ? 's' : ''} dans Apple Santé.`
          : 'Aucune nouvelle séance dans Apple Santé. Si tu en attendais, vérifie dans Réglages › Santé › Accès aux données que CoachGo peut lire les entraînements.',
      );
      setDerniere(await derniereSynchro(clientId));
      onSynchro();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }, [clientId, onSynchro]);

  useEffect(() => {
    let annule = false;
    (async () => {
      const d = await appleSante.appleSanteDisponible();
      const p = d && (await appleSante.questionDejaPosee());
      if (annule) return;
      setDispo(d);
      setPosee(p);
      setDerniere(await derniereSynchro(clientId));
      if (p && !auto.current) {
        auto.current = true;
        synchroniser();
      }
    })();
    return () => {
      annule = true;
    };
  }, [clientId, synchroniser]);

  async function autoriser() {
    setErreur('');
    try {
      const ok = await appleSante.demanderAcces();
      setPosee(ok);
      if (ok) await synchroniser();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  }

  if (dispo === null) return null;
  if (!dispo)
    return (
      <Carte>
        <SousTitre>Montre, applis et machines</SousTitre>
        <Texte doux style={{ fontSize: 14 }}>Apple Santé n’est pas disponible : installe la dernière version de CoachGo depuis l’App Store.</Texte>
      </Carte>
    );
  return (
    <Carte>
      <SousTitre>Montre, applis et machines</SousTitre>
      {posee ? (
        <>
          <Texte doux style={{ fontSize: 14 }}>
            Tes séances arrivent depuis Apple Santé{derniere ? ` · dernière synchro ${quand(derniere)}` : ''}. Ton coach les voit aussi.
          </Texte>
          <Bouton libelle="Synchroniser maintenant" onPress={synchroniser} chargement={occupe} />
          <Bouton variante="discret" libelle="Réglages de l’iPhone" onPress={() => Linking.openSettings()} />
        </>
      ) : (
        <>
          <Texte style={{ fontSize: 15 }}>
            CoachGo peut lire tes courses, sorties vélo, marches et séances sur les machines Technogym : distance, durée, allure et fréquence cardiaque.
          </Texte>
          <Texte doux style={{ fontSize: 14 }}>
            Dans l’appli Technogym, Garmin Connect ou Strava, active d’abord l’envoi vers Apple Santé. Les 30 derniers jours seront importés.
          </Texte>
          <Bouton libelle="Autoriser la lecture" onPress={autoriser} />
        </>
      )}
      {!!message && <Texte doux style={{ fontSize: 13 }}>{message}</Texte>}
      {!!erreur && <Erreur message={erreur} />}
    </Carte>
  );
}

/** Une activité (montre, appli, machine ou saisie libre) avec son détail. Sans `onRetirer` : lecture seule. */
export function LigneActivite({
  a,
  proprietaire,
  onRetirer,
  onModifier,
}: {
  a: Activite;
  proprietaire: boolean;
  onRetirer?: () => void;
  onModifier?: () => void;
}) {
  const [confirmer, setConfirmer] = useState(false);
  const libre = estLibre(a);
  const r = rythme(a);
  const details = [
    a.distanceM ? formaterDistance(a.distanceM) : '',
    formaterDuree(a.dureeS),
    r,
    a.fcMoy ? `FC ${a.fcMoy}${a.fcMax ? `/${a.fcMax}` : ''} bpm` : '',
    a.deniveleM ? `D+ ${a.deniveleM} m` : '',
    libre && a.calories ? `≈ ${a.calories} kcal` : '',
  ].filter(Boolean);
  return (
    <View style={{ gap: espace(1), paddingVertical: espace(2), borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espace(2) }}>
        <Texte style={{ fontSize: 16, fontWeight: '600', flex: 1 }}>
          {libre && a.titre ? a.titre : libelleSport(a.sport)}
          {!libre && a.titre ? ` · ${a.titre}` : ''}
        </Texte>
        <Texte doux style={{ fontSize: 13 }}>{libre ? quandJour(a.debut) : quand(a.debut)}</Texte>
      </View>
      <Texte style={{ fontSize: 15 }}>{[libre && a.titre ? libelleSport(a.sport) : '', ...details].filter(Boolean).join(' · ')}</Texte>
      {libre && <DetailActiviteLibre a={a} />}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espace(2) }}>
        <Texte doux style={{ fontSize: 12, color: libre ? couleurs.bleu : couleurs.texteDoux }}>
          {libre ? (proprietaire ? 'Ajoutée par toi' : 'Saisie par le client') : nomAppli(a.appareil) || SOURCES[a.source]}
        </Texte>
        {proprietaire && onRetirer && (
          <View style={{ flexDirection: 'row', gap: espace(4) }}>
            {libre && !confirmer && onModifier && (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={onModifier}>
                <Texte style={{ fontSize: 13, color: couleurs.rouge }}>Modifier</Texte>
              </Pressable>
            )}
            {confirmer ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={onRetirer}>
                <Texte style={{ fontSize: 13, color: couleurs.rouge }}>Confirmer le retrait</Texte>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setConfirmer(true)}>
                <Texte doux style={{ fontSize: 13 }}>Retirer</Texte>
              </Pressable>
            )}
          </View>
        )}
      </View>
      {proprietaire ? (
        <MotDuCoach clientId={a.clientId} cible={{ type: 'activite', id: a.id }} />
      ) : (
        <CommentaireCoach replie seance={commenteeActivite(a)} infos={infosActivite(a)} />
      )}
    </View>
  );
}

/** `proprietaire` : le client sur son téléphone (accès Health Connect, retrait) ; sinon le coach, en lecture. */
export function Sport({ clientId, proprietaire = true }: { clientId: string; proprietaire?: boolean }) {
  const { donnee, erreur, recharger } = useCharger(() => activites.liste(clientId, 200), `activites-${clientId}`);
  const [erreurRetrait, setErreurRetrait] = useState('');
  const [modifiee, setModifiee] = useState<Activite>();
  const semaines = donnee ? totauxParSemaine(donnee, (i) => lundiDe(jourParis(i))).slice(0, 4) : [];

  async function retirer(id: string) {
    setErreurRetrait('');
    try {
      await activites.retirer(clientId, id);
      recharger();
    } catch (e) {
      setErreurRetrait(messageErreur(e));
    }
  }

  return (
    <View style={{ gap: espace(4) }}>
      {proprietaire &&
        (modifiee ? (
          <FormulaireActiviteLibre
            clientId={clientId}
            existante={modifiee}
            onFermer={() => setModifiee(undefined)}
            onEnregistre={() => {
              setModifiee(undefined);
              recharger();
            }}
          />
        ) : (
          <AjoutActiviteLibre clientId={clientId} onEnregistre={recharger} />
        ))}
      {proprietaire && (Platform.OS === 'ios' ? <ConnexionAppleSante clientId={clientId} onSynchro={recharger} /> : <Connexion clientId={clientId} onSynchro={recharger} />)}
      {erreur && <Erreur message={erreur} onReessayer={recharger} />}
      {!donnee && !erreur && <Chargement />}
      {donnee?.length === 0 && (
        <Texte doux>{proprietaire ? 'Aucune activité pour l’instant.' : 'Aucune activité importée ou ajoutée par ce client pour l’instant.'}</Texte>
      )}
      {semaines.length > 0 && (
        <Carte>
          <SousTitre>Par semaine</SousTitre>
          {semaines.map((s) => (
            <View key={s.lundi} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espace(2), flexWrap: 'wrap' }}>
              <Texte doux style={{ fontSize: 14 }}>Semaine du {jourCourt(s.lundi)}</Texte>
              <Texte style={{ fontSize: 14 }}>
                {[
                  `${s.nombre} séance${s.nombre > 1 ? 's' : ''}`,
                  formaterDuree(s.dureeS),
                  ...SPORTS.filter((x) => s.distanceParSport[x.cle]).map((x) => `${x.libelle.toLowerCase()} ${formaterDistance(s.distanceParSport[x.cle]!)}`),
                ].join(' · ')}
                {s.deniveleM ? ` · D+ ${s.deniveleM} m` : ''}
              </Texte>
            </View>
          ))}
        </Carte>
      )}
      {!!donnee?.length && (
        <Carte>
          <SousTitre>Séances</SousTitre>
          {erreurRetrait ? <Erreur message={erreurRetrait} /> : null}
          {donnee.map((a) => (
            <LigneActivite key={a.id} a={a} proprietaire={proprietaire} onRetirer={() => retirer(a.id)} onModifier={() => setModifiee(a)} />
          ))}
        </Carte>
      )}
    </View>
  );
}
