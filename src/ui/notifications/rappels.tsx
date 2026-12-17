// Notifications du client : les alertes envoyées par le serveur (messages, programme, séances…) se règlent dans
// AlertesTelephone ; ses rappels sont recalculés à chaque ouverture de l'appli (séances prévues, rendez-vous,
// repas notés, bilan rempli) et il les règle depuis « Moi › Mes notifications ».
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bell } from '@/ui/icones';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import * as Notifications from 'expo-notifications';

import { depot } from '@/data';
import { agenda } from '@/data/agenda';
import { reglerAlerte } from '@/data/alertes';
import { alimentation } from '@/data/alimentation';
import { entrainement } from '@/data/entrainement';
import { nutrition } from '@/data/nutrition';
import { suiviHebdo } from '@/data/suivi-hebdo';
import { aujourdhuiParis, titreClient } from '@/domain/entrainement';
import type { Entry } from '@/domain/nutrition/personnel';
import {
  heureValide,
  lireHeures,
  MAX_RAPPELS_PAR_JOUR,
  heureAutorisee,
  planifierRappels,
  rappelsAFaire,
  rappelsQuotidiens,
  texteHeures,
  type ContexteRappels,
  type PreferencesRappels,
  type Rappel,
} from '@/domain/rappels';
import { lundiCourant } from '@/domain/suivi-hebdo';
import type { MomentRepas } from '@/domain/types';
import { ecouterAgendaChange } from '@/lib/agenda-change';
import { enregistrerPreferences, inscrireMessages, lirePreferences, programmerRappels } from '@/lib/rappels';
import { useCharger } from '@/lib/useCharger';

import { Bouton, Carte, Chargement, SousTitre, Texte } from '../composants';
import { CaseACocher, Saisie } from '../crm/dossier';
import { AlertesTelephone } from './alertes';
import { BoutonCloche } from './cloche';
import { couleurs, espace } from '../theme';

const CLE_DEMANDE = 'coachgo.notifications.demandees';
const MOMENT_DU_REPAS: Record<Entry['meal'], MomentRepas> = {
  'Petit déjeuner': 'petit_dejeuner',
  Déjeuner: 'dejeuner',
  Dîner: 'diner',
  Collation: 'collation',
};

/** Ce qu'il faut savoir pour les rappels du client. Les sources indisponibles (hors ligne) sont simplement ignorées. */
async function contexte(clientId: string, prenom: string) {
  const prefs = await lirePreferences(clientId);
  const aujourdhui = aujourdhuiParis();
  const [seances, rdv, repas, bilans, journal, creneaux] = await Promise.all([
    depot.seancesDuClient(clientId).catch(() => []),
    agenda.mesRendezVous(clientId).catch(() => []),
    alimentation.repas(clientId, aujourdhui).catch(() => []),
    suiviHebdo.bilansClient(clientId).catch(() => []),
    nutrition.personnel(clientId, 'diary', aujourdhui).catch(() => null),
    entrainement.creneauxAVenir(clientId, aujourdhui).catch(() => []),
  ]);
  const ctx: ContexteRappels = {
    maintenant: new Date(),
    prenom,
    seances,
    creneaux: creneaux.map((p) => ({ id: p.id, seanceId: p.seanceId, titre: titreClient(p.seanceTitre), date: p.date, heure: p.heure })),
    rendezVous: rdv,
    // L'ancien journal des repas et le journal alimentaire de Nutrition › Aujourd'hui : un repas noté dans l'un ou l'autre ne se rappelle plus.
    repasDuJour: [...repas.filter((r) => r.date === aujourdhui).map((r) => r.moment), ...(journal?.entries ?? []).map((e) => MOMENT_DU_REPAS[e.meal])],
    bilanFait: bilans.some((b) => b.semaine === lundiCourant()),
    journalRepas: true,
  };
  return { prefs, ctx };
}

/** Calcule et programme les rappels du client. */
export async function replanifier(clientId: string, prenom: string, demander = false) {
  if (Platform.OS === 'web') return 0;
  const { prefs, ctx } = await contexte(clientId, prenom);
  return programmerRappels(planifierRappels(prefs, ctx), demander, rappelsQuotidiens(prefs));
}

/** Pour la cloche : les rappels d'aujourd'hui déjà passés et toujours à faire. */
export async function rappelsDuJour(clientId: string, prenom: string): Promise<Rappel[]> {
  const { prefs, ctx } = await contexte(clientId, prenom);
  return rappelsAFaire(prefs, ctx);
}

/** Cloche du client : ses alertes, et en tête ce qu'il lui reste à faire aujourd'hui. */
export function ClocheClient({ clientId, prenom }: { clientId: string; prenom: string }) {
  const aFaire = useCallback(() => rappelsDuJour(clientId, prenom), [clientId, prenom]);
  return (
    <BoutonCloche
      aFaire={aFaire}
      cle={clientId}
      texteVide="Rien de neuf pour l’instant. Tu verras ici ton nouveau programme, les séances proposées par ton coach, ses retours, tes rappels du jour…"
    />
  );
}

/** Client connecté : la première fois, demande l'autorisation ; ensuite, reprogramme à chaque retour sur l'appli. */
export function useRappelsClient(clientId: string, prenom: string) {
  useEffect(() => {
    if (Platform.OS === 'web' || !clientId) return;
    const lancer = async () => {
      const demandees = await AsyncStorage.getItem(CLE_DEMANDE).catch(() => null);
      if (!demandees) await AsyncStorage.setItem(CLE_DEMANDE, '1').catch(() => undefined);
      await replanifier(clientId, prenom, !demandees).catch(() => undefined);
      // Ce téléphone reçoit les alertes du serveur ; chacune se coupe dans « Alertes de mon coach ».
      await inscrireMessages(true).catch(() => undefined);
      // Ancien réglage « Messages de mon coach » coupé sur le téléphone : il passe côté serveur, une fois.
      const prefs = await lirePreferences(clientId);
      if (!prefs.messages) {
        await reglerAlerte('message', false)
          .then(() => enregistrerPreferences(clientId, { ...prefs, messages: true }))
          .catch(() => undefined);
      }
    };
    void lancer();
    const s = AppState.addEventListener('change', (e) => e === 'active' && void replanifier(clientId, prenom).catch(() => undefined));
    // Une séance placée ou décalée dans l'agenda : son rappel suit aussitôt.
    const arret = ecouterAgendaChange(() => void replanifier(clientId, prenom).catch(() => undefined));
    return () => {
      s.remove();
      arret();
    };
  }, [clientId, prenom]);
}

const TYPES: { cle: keyof PreferencesRappels; titre: string; detail: string }[] = [
  { cle: 'seances', titre: 'Mes séances', detail: '1 h avant une séance placée dans ton agenda (le matin si elle n’a pas d’heure), et 2 h avant un rendez-vous avec ton coach.' },
  { cle: 'repas', titre: 'Noter mes repas', detail: 'Le midi et le soir, seulement si le repas n’est pas encore noté.' },
  { cle: 'motivation', titre: 'Motivation', detail: 'Un petit mot d’encouragement le mardi et le vendredi matin.' },
  { cle: 'bilan', titre: 'Bilan de la semaine', detail: 'Le dimanche à 18 h, s’il n’est pas encore rempli.' },
];

/** « Moi › Mes notifications » : ce que le client veut recevoir. */
export function ReglagesNotifications({ clientId, prenom }: { clientId: string; prenom: string }) {
  const prefs = useCharger(() => lirePreferences(clientId), `prefs-rappels-${clientId}`);
  const permission = useCharger(
    () => (Platform.OS === 'web' ? Promise.resolve(null) : Notifications.getPermissionsAsync()),
    'permission-notifications',
  );
  const [p, setP] = useState<PreferencesRappels | null>(null);
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'ok'>('repos');
  const [erreur, setErreur] = useState('');
  const [nb, setNb] = useState<number>();
  const [texteEau, setTexteEau] = useState<string>();
  const [texteManger, setTexteManger] = useState<string>();
  const valeur = p ?? prefs.donnee;
  if (!valeur) return <Chargement />;

  if (Platform.OS === 'web')
    return (
      <Carte>
        <Texte>Les notifications arrivent sur ton téléphone : règle-les depuis l’appli CoachGo.</Texte>
      </Carte>
    );

  const changer = (m: Partial<PreferencesRappels>) => {
    setP({ ...valeur, ...m });
    setEtat('repos');
  };
  const refusees = permission.donnee && !permission.donnee.granted && !permission.donnee.canAskAgain;

  const enregistrer = async () => {
    if (!heureValide(valeur.heureDejeuner) || !heureValide(valeur.heureDiner)) return setErreur('Heure illisible : écris-la comme 13:30.');
    const heuresEau = texteEau === undefined ? valeur.heuresEau : lireHeures(texteEau);
    const heuresManger = texteManger === undefined ? valeur.heuresManger : lireHeures(texteManger);
    if (!heuresEau || !heuresManger) return setErreur('Heure illisible : sépare les heures par des virgules, comme 10:00, 15:30.');
    if ([...heuresEau, ...heuresManger].some((t) => !heureAutorisee(t))) return setErreur('Choisis des heures entre 7 h et 20 h.');
    if ((valeur.eau ? heuresEau.length : 0) + (valeur.manger ? heuresManger.length : 0) > MAX_RAPPELS_PAR_JOUR)
      return setErreur(`${MAX_RAPPELS_PAR_JOUR} rappels par jour au plus, eau et repas compris.`);
    if ((valeur.eau && !heuresEau.length) || (valeur.manger && !heuresManger.length)) return setErreur('Indique au moins une heure.');
    const aEnregistrer = { ...valeur, heuresEau, heuresManger };
    setP(aEnregistrer);
    setTexteEau(undefined);
    setTexteManger(undefined);
    setErreur('');
    setEtat('envoi');
    try {
      await enregistrerPreferences(clientId, aEnregistrer);
      setNb(await replanifier(clientId, prenom, true));
      await inscrireMessages(true);
      permission.recharger();
      setEtat('ok');
    } catch {
      setErreur('Réglages non enregistrés, réessaie.');
      setEtat('repos');
    }
  };

  return (
    <View style={{ gap: espace(4) }}>
      {refusees && (
        <Carte style={{ borderColor: couleurs.rouge }}>
          <Texte>Les notifications de CoachGo sont coupées dans les réglages du téléphone. Active-les pour recevoir tes rappels.</Texte>
          <Bouton variante="discret" libelle="Ouvrir les réglages" onPress={() => Linking.openSettings()} />
        </Carte>
      )}
      <Carte>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(2) }}>
          <Bell size={18} color={couleurs.texte} />
          <SousTitre>Mes rappels</SousTitre>
        </View>
        {TYPES.map((t) => (
          <View key={t.cle} style={{ gap: 2 }}>
            <CaseACocher libelle={t.titre} valeur={!!valeur[t.cle]} onChange={(v) => changer({ [t.cle]: v })} />
            <Texte doux style={{ fontSize: 13, marginLeft: 32 }}>
              {t.detail}
            </Texte>
          </View>
        ))}
        {valeur.repas && (
          <View style={{ flexDirection: 'row', gap: espace(3) }}>
            <View style={{ flex: 1 }}>
              <Saisie libelle="Rappel du midi" valeur={valeur.heureDejeuner} onChange={(heureDejeuner) => changer({ heureDejeuner })} placeholder="14:00" />
            </View>
            <View style={{ flex: 1 }}>
              <Saisie libelle="Rappel du soir" valeur={valeur.heureDiner} onChange={(heureDiner) => changer({ heureDiner })} placeholder="21:00" />
            </View>
          </View>
        )}
        <View style={{ gap: 2 }}>
          <CaseACocher libelle="Boire de l’eau" valeur={!!valeur.eau} onChange={(eau) => changer({ eau })} />
          <Texte doux style={{ fontSize: 13, marginLeft: 32 }}>
            Tous les jours{valeur.heuresEau?.length ? ` à ${texteHeures(valeur.heuresEau)}` : ''} : « Bois un verre d’eau ».
          </Texte>
        </View>
        {valeur.eau && (
          <Saisie
            libelle="Heures des rappels d’eau"
            valeur={texteEau ?? (valeur.heuresEau ?? []).join(', ')}
            onChange={(t) => {
              setTexteEau(t);
              setEtat('repos');
            }}
            placeholder="11:00, 15:30"
          />
        )}
        <View style={{ gap: 2 }}>
          <CaseACocher libelle="Penser à manger" valeur={!!valeur.manger} onChange={(manger) => changer({ manger })} />
          <Texte doux style={{ fontSize: 13, marginLeft: 32 }}>
            Tous les jours{valeur.heuresManger?.length ? ` à ${texteHeures(valeur.heuresManger)}` : ''} : petit déjeuner, collation ou repas, selon l’heure.
          </Texte>
        </View>
        {valeur.manger && (
          <Saisie
            libelle="Heures des rappels de repas"
            valeur={texteManger ?? (valeur.heuresManger ?? []).join(', ')}
            onChange={(t) => {
              setTexteManger(t);
              setEtat('repos');
            }}
            placeholder="08:00, 16:30"
          />
        )}
        {(valeur.eau || valeur.manger) && (
          <Texte doux style={{ fontSize: 13 }}>
            {MAX_RAPPELS_PAR_JOUR} rappels par jour au plus, eau et repas compris, entre 7 h et 20 h : rien tôt le matin ni le soir.
          </Texte>
        )}
        {!!erreur && <Texte style={{ fontSize: 14, color: couleurs.rouge }}>{erreur}</Texte>}
        <Bouton libelle="Enregistrer" onPress={enregistrer} chargement={etat === 'envoi'} />
        {etat === 'ok' && (
          <Texte style={{ fontSize: 14, color: couleurs.vert }}>
            {nb ? `C’est noté : ${nb} rappel${nb > 1 ? 's' : ''} programmé${nb > 1 ? 's' : ''} sur ce téléphone.` : 'C’est noté.'}
          </Texte>
        )}
      </Carte>
      <AlertesTelephone role="client" titre="Alertes de mon coach" />
    </View>
  );
}
