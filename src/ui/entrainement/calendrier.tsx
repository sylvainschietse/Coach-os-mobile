// « Mon agenda » du client (onglet Entraînement) : sa semaine du lundi au dimanche, un jour par ligne.
// - Il place une séance de son programme en la maintenant appuyée puis en la glissant sur un jour (tiroir « À placer »),
//   ou en touchant un jour vide. Il ajoute aussi une activité hors programme (course, padel, yoga…), même sans cycle.
// - En touchant une séance, il voit son contenu, la démarre, la décale en deux appuis (« Demain », « sam. 19 »…),
//   change l'heure ou la saute. Une séance placée se glisse aussi directement sur un autre jour.
// - Les activités de la montre, d'Apple Santé, de Health Connect ou notées à la main s'affichent au bon jour, et
//   cochent une activité prévue du même sport ce jour-là.
// - Le rappel sur le téléphone suit tout seul : 1 h avant une séance qui a une heure, à 8 h sinon.
import * as Haptics from 'expo-haptics';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { activites } from '@/data/activites';
import { entrainement } from '@/data/entrainement';
import { libelleSport, SPORTS, titreActivite, type Activite, type Sport } from '@/domain/activites';
import {
  activitesFaites,
  choixRapides,
  detailCreneau,
  HEURES_RAPIDES,
  JOURS_COURTS,
  jourSousLeDoigt,
  joursDeLaSemaine,
  lignesDeSeance,
  seancesAPlacer,
  type ZoneJour,
} from '@/domain/agenda-client';
import { ajouterJours, aujourdhuiParis, jourParis, lundiDe, titreClient } from '@/domain/entrainement';
import type { EspaceEntrainement, Planification } from '@/domain/entrainement-etat';
import { ecrireBrouillon } from '@/lib/brouillon';
import { signalerAgendaChange } from '@/lib/agenda-change';
import { nouvelId } from '@/lib/identifiant';
import { useCharger } from '@/lib/useCharger';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Plus, Watch, X } from '@/ui/icones';

import { Puce, Puces } from '../composants';
import { Saisie } from '../crm/dossier';
import { DetailActiviteLibre, resumeActivite } from '../suivi/activite-libre';
import { couleurs, polices, titreSection } from '../theme';
import { Action, Confirmation, Etat, ts } from './commun';

const court = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const long = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const puce = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const numero = (d: string) => String(Number(d.slice(8, 10)));
const HEURE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
/** Jours proposés pour une séance du programme : du premier jour possible à la fin du cycle, six semaines au plus. */
const MAX_JOURS = 42;
/** Une activité hors programme se place jusqu'à deux mois à l'avance dans les choix d'un appui (un an côté base). */
const JOURS_LIBRES = 60;
const SOURCES: Record<string, string> = { health_connect: 'Health Connect', apple_sante: 'Apple Santé', manuel: 'notée à la main', fichier: 'fichier' };
const sourceDe = (a: Activite) => SOURCES[a.source] ?? 'ta montre';

/** Le jour où compte un créneau : celui de la réalisation pour une séance faite. */
export const jourDuCreneau = (e: Planification) => (e.statut === 'Réalisée' && e.realiseeLe ? jourParis(e.realiseeLe) : e.date);

/** Ce qu'on glisse : une séance du tiroir (nouvelle) ou une séance déjà placée (déplacée). */
type Glisse = { titre: string; seanceId?: string; creneau?: Planification; x: number; y: number; ox: number | null; oy: number };
/** Fenêtre d'ajout : une séance du programme, ou une activité hors programme. */
type Ajout = { genre: 'seance'; seanceId: string; date: string; heure: string; envoiId: string } | { genre: 'activite'; sport: Sport | ''; titre: string; date: string; heure: string; envoiId: string };
/** Ce que la fiche montre : un créneau de l'agenda, ou une activité arrivée de la montre. */
type Fiche = { creneau: Planification; activite?: Activite } | { creneau?: undefined; activite: Activite };

const heureSaisie = (h: string) => {
  const v = h.trim().replace(/[h.]/i, ':').replace(/^(\d):/, '0$1:');
  if (v && !HEURE.test(v)) throw new Error('Heure invalide : écris-la comme 18:30');
  return v || undefined;
};

export function MonCalendrier({
  clientId,
  espace,
  creneaux,
  erreurChargement,
  apercu,
  onDemarrer,
  onChange,
}: {
  clientId: string;
  espace: EspaceEntrainement;
  /** Créneaux du cycle, lus par l'écran parent : servent seulement à l'aperçu du coach. */
  creneaux: Planification[] | null;
  erreurChargement?: string | null;
  apercu?: boolean;
  onDemarrer: (seanceId: string, planificationId?: string) => void;
  /** Un créneau a été ajouté, déplacé ou annulé : l'écran parent se relit. */
  onChange: () => void;
}) {
  const c = espace.cycle;
  const aujourdhui = aujourdhuiParis();
  const [semaine, setSemaine] = useState(lundiDe(aujourdhui));
  const fin = ajouterJours(semaine, 6);
  const agenda = useCharger(() => (apercu ? Promise.resolve([]) : entrainement.agenda(clientId, semaine, fin)), `agenda-client-${clientId}-${semaine}`);
  const montre = useCharger(() => (apercu ? Promise.resolve([]) : activites.liste(clientId, 150)), `agenda-activites-${clientId}`);
  const [ajout, setAjout] = useState<Ajout | null>(null);
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const verrou = useRef(false);
  const racine = useRef<ComponentRef<typeof View>>(null);
  const lignes = useRef<Record<string, ComponentRef<typeof View> | null>>({});
  const zones = useRef<ZoneJour[]>([]);
  // Après un glisser, le doigt levé ne doit pas aussi « toucher » la séance.
  const apresGlisse = useRef(false);

  // L'ancien formulaire replié gardait un brouillon sur l'appareil : on l'efface.
  const cycleId = c?.id;
  useEffect(() => {
    if (cycleId) ecrireBrouillon(`coachos-calendar:${clientId}:${cycleId}`, null);
  }, [clientId, cycleId]);

  const programmeOuvert = !!c && c.statut === 'Actif' && c.etat !== 'depasse' && espace.seances.length > 0 && !apercu;
  const joursSeance: string[] = [];
  if (programmeOuvert)
    for (let j = [aujourdhui, c.debut].sort().pop()!; j <= c.fin && joursSeance.length < MAX_JOURS; j = ajouterJours(j, 1)) joursSeance.push(j);
  const joursLibres = Array.from({ length: JOURS_LIBRES }, (_, i) => ajouterJours(aujourdhui, i));
  const possible = (g: { seanceId?: string; creneau?: Planification }, jour: string) =>
    (g.seanceId || g.creneau?.seanceId ? joursSeance.includes(jour) : jour >= aujourdhui && jour <= ajouterJours(aujourdhui, 366));

  // ---------- Ce qui s'affiche cette semaine ----------
  const liste = (apercu ? creneaux : agenda.donnee) ?? null;
  const jours = joursDeLaSemaine(semaine);
  const visibles = (liste ?? []).filter((e) => e.statut !== 'Annulée' && jourDuCreneau(e) >= semaine && jourDuCreneau(e) <= fin);
  const activitesSemaine = (montre.donnee ?? [])
    .map((a) => ({ a, jour: jourParis(a.debut) }))
    .filter((x) => x.jour >= semaine && x.jour <= fin);
  const cochees = activitesFaites(
    visibles.filter((e) => !e.seanceId && e.statut === 'Prévue'),
    activitesSemaine.map((x) => ({ id: x.a.id, sport: x.a.sport, jour: x.jour })),
  );
  const utilisees = new Set(cochees.values());
  const seanceDe = (id: string) => espace.seances.find((s) => s.id === id);
  const faites = visibles.filter((e) => e.seanceId && e.statut === 'Réalisée').length;
  const prevues = visibles.filter((e) => e.seanceId && e.statut === 'Prévue' && e.date >= aujourdhui).length;
  const objectif = espace.programme?.seancesParSemaine || 0;
  const aPlacer = programmeOuvert ? seancesAPlacer(espace.seances, visibles.filter((e) => !!e.seanceId)) : [];
  const s = (n: number) => (n > 1 ? 's' : '');

  // ---------- Enregistrer ----------
  const rafraichir = () => {
    agenda.recharger();
    onChange();
    signalerAgendaChange();
  };
  const agir = async (faire: () => Promise<void>, reussite: string) => {
    if (verrou.current || apercu) return;
    verrou.current = true;
    setOccupe(true);
    setErreur('');
    setMessage('');
    try {
      await faire();
      setMessage(reussite);
      rafraichir();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible, réessaie.');
    } finally {
      setOccupe(false);
      verrou.current = false;
    }
  };

  /** Place une séance (nouvelle ou déjà prévue) sur un jour, en gardant son heure. */
  const placer = (g: { seanceId?: string; creneau?: Planification; titre: string }, jour: string, heure = g.creneau?.heure) =>
    agir(async () => {
      if (g.creneau && !g.creneau.seanceId)
        await entrainement.planifierActivite(clientId, { id: g.creneau.id, sport: g.creneau.sport ?? 'autre', titre: g.creneau.seanceTitre, date: jour, heure, envoiId: nouvelId() });
      else {
        if (!c) throw new Error('Ton coach doit d’abord activer ton programme');
        await entrainement.planifier(clientId, { id: g.creneau?.id, cycleId: c.id, seanceId: g.seanceId ?? g.creneau!.seanceId, date: jour, heure, envoiId: nouvelId() });
      }
    }, `${titreClient(g.titre)} : ${long(jour)}${heure ? ` à ${heure}` : ''}.`);

  const sauter = (p: Planification) => agir(() => entrainement.annulerCreneau(clientId, p.id), `${titreClient(p.seanceTitre)} retirée de ton agenda.`);

  const enregistrerAjout = async () => {
    if (!ajout || apercu) return;
    const heure = heureSaisie(ajout.heure);
    if (!ajout.date) throw new Error('Choisis un jour');
    if (ajout.genre === 'seance') {
      if (!ajout.seanceId || !c) throw new Error('Choisis une séance');
      await entrainement.planifier(clientId, { cycleId: c.id, seanceId: ajout.seanceId, date: ajout.date, heure, envoiId: ajout.envoiId });
      setMessage(`${titreClient(seanceDe(ajout.seanceId)?.titre ?? 'Séance')} : ${long(ajout.date)}.`);
    } else {
      if (!ajout.sport) throw new Error('Choisis le type d’activité');
      await entrainement.planifierActivite(clientId, { sport: ajout.sport, titre: ajout.titre.trim() || libelleSport(ajout.sport), date: ajout.date, heure, envoiId: ajout.envoiId });
      setMessage(`${ajout.titre.trim() || libelleSport(ajout.sport)} : ${long(ajout.date)}.`);
    }
    setErreur('');
    setSemaine(lundiDe(ajout.date));
    rafraichir();
  };

  const nouvelleSeance = (seanceId?: string, date?: string) => {
    setMessage('');
    setErreur('');
    setAjout({ genre: 'seance', seanceId: seanceId ?? aPlacer[0]?.id ?? '', date: date && joursSeance.includes(date) ? date : (joursSeance[0] ?? ''), heure: '', envoiId: nouvelId() });
  };
  const nouvelleActivite = (date?: string) => {
    setMessage('');
    setErreur('');
    setAjout({ genre: 'activite', sport: '', titre: '', date: date && date >= aujourdhui ? date : aujourdhui, heure: '', envoiId: nouvelId() });
  };

  // ---------- Glisser-déposer ----------
  const debutGlisse = (g: Omit<Glisse, 'x' | 'y' | 'ox' | 'oy'>, x: number, y: number) => {
    if (apercu || occupe) return;
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    zones.current = [];
    for (const jour of jours)
      lignes.current[jour]?.measureInWindow((zx, zy, largeur, hauteur) => zones.current.push({ jour, x: zx, y: zy, largeur, hauteur }));
    setMessage('');
    setErreur('');
    setGlisse({ ...g, x, y, ox: null, oy: 0 });
    setSurvol(null);
    // La fantôme se dessine dans l'agenda : il faut savoir où il commence à l'écran.
    racine.current?.measureInWindow((ox, oy) => setGlisse((v) => (v ? { ...v, ox, oy } : v)));
  };
  const bougeGlisse = (x: number, y: number) => {
    setGlisse((g) => (g ? { ...g, x, y } : g));
    setSurvol(jourSousLeDoigt(zones.current, x, y));
  };
  const finDuGlisse = (x: number, y: number, annule: boolean) => {
    const g = glisse;
    apresGlisse.current = true;
    setTimeout(() => (apresGlisse.current = false), 400);
    setGlisse(null);
    setSurvol(null);
    if (!g || annule) return;
    const jour = jourSousLeDoigt(zones.current, x, y);
    if (!jour) return;
    if (!possible(g, jour)) {
      setErreur(jour < aujourdhui ? 'Ce jour est passé : choisis un jour à venir.' : 'Ce jour est en dehors de ton cycle en cours.');
      return;
    }
    if (g.creneau && g.creneau.date === jour) return;
    void placer(g, jour);
  };
  const glisseRef = useRef({ debutGlisse, bougeGlisse, finDuGlisse });
  useLayoutEffect(() => {
    glisseRef.current = { debutGlisse, bougeGlisse, finDuGlisse };
  });
  const touche = (faire: () => void) => () => {
    if (!apresGlisse.current) faire();
  };

  // ---------- Rendu ----------
  const carteCreneau = (e: Planification) => {
    const libre = !e.seanceId;
    const cochee = cochees.get(e.id);
    const faite = e.statut === 'Réalisée' || !!cochee;
    const passee = !faite && e.date < aujourdhui;
    const deplacable = e.statut === 'Prévue' && !cochee && !apercu && (libre || programmeOuvert);
    const sousTitre = faite
      ? cochee
        ? `Faite · ${sourceDe(activitesSemaine.find((x) => x.a.id === cochee)!.a)}`
        : 'Faite'
      : `${libre ? `${libelleSport(e.sport ?? 'autre')} · ` : ''}${detailCreneau(e, aujourdhui)}`;
    const carte = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${titreClient(e.seanceTitre)}, ${sousTitre}${deplacable ? '. Maintiens pour la glisser sur un autre jour.' : ''}`}
        onPress={touche(() => setFiche({ creneau: e, activite: cochee ? activitesSemaine.find((x) => x.a.id === cochee)?.a : undefined }))}
        style={({ pressed }) => [
          {
            minHeight: 48,
            borderRadius: 12,
            paddingVertical: 8,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: faite ? couleurs.vertClair : passee ? couleurs.discret : couleurs.carte,
            borderWidth: faite || passee ? 0 : 1,
            borderColor: couleurs.bordure,
            borderLeftWidth: faite || passee ? 0 : 4,
            borderLeftColor: libre ? couleurs.bleu : couleurs.rouge,
            opacity: glisse?.creneau?.id === e.id ? 0.35 : 1,
          },
          pressed && { opacity: 0.8 },
        ]}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: polices.texteGras, fontSize: 14, color: passee ? couleurs.texteDoux : couleurs.texte }}>
            {titreClient(e.seanceTitre)}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: polices.texte, fontSize: 12, color: faite ? couleurs.vert : couleurs.texteDoux }}>
            {sousTitre}
          </Text>
        </View>
        {faite && <Check size={18} color={couleurs.vert} />}
      </Pressable>
    );
    return deplacable ? (
      <Glissable key={e.id} actif={!occupe} onDebut={(x, y) => glisseRef.current.debutGlisse({ titre: e.seanceTitre, creneau: e }, x, y)} glisse={glisseRef}>
        {carte}
      </Glissable>
    ) : (
      <View key={e.id}>{carte}</View>
    );
  };

  const carteActivite = (a: Activite) => (
    <Pressable
      key={a.id}
      accessibilityRole="button"
      onPress={() => setFiche({ activite: a })}
      style={({ pressed }) => [
        { minHeight: 48, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: couleurs.vertClair },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Watch size={16} color={couleurs.vert} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte }}>
          {titreActivite(a)}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: polices.texte, fontSize: 12, color: couleurs.vert }}>
          {resumeActivite(a).replace(`${titreActivite(a)} · `, '')} · {sourceDe(a)}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View ref={racine} style={[ts.carte, { borderRadius: 16, padding: 16, gap: 14, zIndex: glisse ? 10 : undefined }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <CalendarDays size={20} color={couleurs.rouge} />
        <Text accessibilityRole="header" style={titreSection}>
          Mon agenda
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Action variante="contour" icone={ChevronLeft} nom="Semaine précédente" onPress={() => setSemaine(ajouterJours(semaine, -7))} />
        <View style={{ alignItems: 'center', flexShrink: 1 }}>
          <Text style={[ts.texte, { fontFamily: polices.texteGras }]}>
            {court(semaine)} – {court(fin)}
          </Text>
          {semaine !== lundiDe(aujourdhui) ? (
            <Text accessibilityRole="button" onPress={() => setSemaine(lundiDe(aujourdhui))} style={{ marginTop: 2, fontFamily: polices.texte, fontSize: 12, color: couleurs.rouge, textDecorationLine: 'underline' }}>
              Revenir à cette semaine
            </Text>
          ) : (
            !!objectif && (
              <Text style={ts.doux}>
                {faites} / {objectif} séance{s(objectif)} faite{s(faites)}
                {prevues ? ` · ${prevues} prévue${s(prevues)}` : ''}
              </Text>
            )
          )}
        </View>
        <Action variante="contour" icone={ChevronRight} nom="Semaine suivante" onPress={() => setSemaine(ajouterJours(semaine, 7))} />
      </View>

      <Etat erreur={erreur || erreurChargement || agenda.erreur || undefined} message={message} />

      {!liste && !agenda.erreur ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <ActivityIndicator size="small" color={couleurs.rouge} />
          <Text style={ts.texte}>Chargement de ton agenda…</Text>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          {jours.map((jour, i) => {
            const auj = jour === aujourdhui;
            const duJour = visibles.filter((e) => jourDuCreneau(e) === jour).sort((a, b) => (a.heure ?? '99').localeCompare(b.heure ?? '99'));
            const activitesDuJour = activitesSemaine.filter((x) => x.jour === jour && !utilisees.has(x.a.id)).map((x) => x.a);
            const vide = !duJour.length && !activitesDuJour.length;
            const cible = !!glisse && survol === jour;
            const refusee = !!glisse && !possible(glisse, jour);
            const ouvert = !apercu && jour >= aujourdhui;
            return (
              <View
                key={jour}
                ref={(v) => {
                  lignes.current[jour] = v;
                }}
                style={{ flexDirection: 'row', gap: 10, opacity: refusee ? 0.4 : 1 }}
              >
                <View style={{ width: 40, paddingTop: 6, alignItems: 'center' }}>
                  <Text style={{ fontFamily: auj ? polices.texteGras : polices.texte, fontSize: 11, color: auj ? couleurs.rouge : couleurs.texteDoux }}>{JOURS_COURTS[i]}</Text>
                  <Text style={{ fontFamily: polices.texteGras, fontSize: 18, color: auj ? couleurs.rouge : couleurs.texte }}>{numero(jour)}</Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    gap: 6,
                    borderRadius: 14,
                    padding: cible ? 4 : 0,
                    backgroundColor: cible ? couleurs.rougeClair : undefined,
                    borderWidth: cible ? 2 : 0,
                    borderStyle: 'dashed',
                    borderColor: couleurs.rouge,
                  }}
                >
                  {duJour.map(carteCreneau)}
                  {activitesDuJour.map(carteActivite)}
                  {cible ? (
                    <Text style={{ textAlign: 'center', paddingVertical: 6, fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.rougeTexte }}>Lâcher ici : {long(jour)}</Text>
                  ) : (
                    vide &&
                    (ouvert ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Ajouter une séance ${long(jour)}`}
                        onPress={() => (programmeOuvert && joursSeance.includes(jour) ? nouvelleSeance(undefined, jour) : nouvelleActivite(jour))}
                        style={{ minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: couleurs.bordure, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Plus size={16} color={couleurs.suggestion} />
                      </Pressable>
                    ) : (
                      <View style={{ minHeight: 44, justifyContent: 'center' }}>
                        <Text style={{ fontFamily: polices.texte, fontSize: 12, color: couleurs.suggestion }}>{jour < aujourdhui ? '—' : ''}</Text>
                      </View>
                    ))
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {!apercu && (
        <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: couleurs.bordure, paddingTop: 12 }}>
          <View style={{ gap: 2 }}>
            <Text style={[ts.texte, { fontFamily: polices.texteGras }]}>À placer</Text>
            <Text style={ts.doux}>
              {aPlacer.length ? 'Maintiens une séance appuyée, puis glisse-la sur un jour. Ou touche-la pour choisir.' : 'Ajoute une activité en dehors de ton programme : course, vélo, padel, cours collectif…'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {aPlacer.map((x) => (
              <Glissable key={x.id} actif={!occupe} onDebut={(gx, gy) => glisseRef.current.debutGlisse({ titre: x.titre, seanceId: x.id }, gx, gy)} glisse={glisseRef}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${titreClient(x.titre)}${x.placee ? ', déjà placée cette semaine' : ''}. Maintiens pour la glisser sur un jour.`}
                  onPress={touche(() => nouvelleSeance(x.id))}
                  style={({ pressed }) => [
                    {
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      borderRadius: 999,
                      paddingHorizontal: 14,
                      borderWidth: 1,
                      borderColor: x.placee ? couleurs.bordure : couleurs.rouge,
                      backgroundColor: x.placee ? couleurs.fond : couleurs.rougeClair,
                      opacity: glisse?.seanceId === x.id ? 0.35 : 1,
                    },
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  {x.placee && <Check size={14} color={couleurs.vert} />}
                  <Text style={{ fontFamily: polices.texteMoyen, fontSize: 14, color: x.placee ? couleurs.texteDoux : couleurs.rougeTexte }}>{titreClient(x.titre)}</Text>
                </Pressable>
              </Glissable>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => nouvelleActivite()}
              style={({ pressed }) => [
                { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 14, borderWidth: 1, borderColor: couleurs.bleu, backgroundColor: '#EEF3FF' },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Plus size={14} color={couleurs.bleu} />
              <Text style={{ fontFamily: polices.texteMoyen, fontSize: 14, color: '#1D4ED8' }}>Autre activité</Text>
            </Pressable>
          </View>
        </View>
      )}

      {glisse && glisse.ox !== null && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: Math.max(8, glisse.x - glisse.ox - 100),
            top: glisse.y - glisse.oy - 30,
            width: 200,
            borderRadius: 12,
            paddingVertical: 10,
            paddingHorizontal: 12,
            backgroundColor: couleurs.carte,
            borderWidth: 2,
            borderColor: couleurs.rouge,
            transform: [{ rotate: '-3deg' }],
            boxShadow: '0 12px 28px rgba(17,18,22,0.28)',
          }}
        >
          <Text numberOfLines={1} style={{ fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte }}>
            {titreClient(glisse.titre)}
          </Text>
          <Text style={{ fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux }}>{survol ? long(survol) : 'Glisse-la sur un jour'}</Text>
        </View>
      )}

      {ajout && (
        <Confirmation
          titre={ajout.genre === 'seance' ? 'Placer une séance' : 'Ajouter une activité'}
          action="Ajouter à mon agenda"
          onConfirmer={enregistrerAjout}
          onFermer={() => setAjout(null)}
        >
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 14 }}>
            {ajout.genre === 'seance' ? (
              <View style={{ gap: 8 }}>
                <Text style={ts.titreChamp}>Quelle séance ?</Text>
                <Puces>
                  {espace.seances.map((x) => (
                    <Puce key={x.id} libelle={titreClient(x.titre)} actif={ajout.seanceId === x.id} onPress={() => setAjout({ ...ajout, seanceId: x.id })} />
                  ))}
                </Puces>
                <Text accessibilityRole="button" onPress={() => nouvelleActivite(ajout.date)} style={{ fontFamily: polices.texte, fontSize: 13, color: couleurs.bleu, textDecorationLine: 'underline' }}>
                  Plutôt une activité hors programme
                </Text>
              </View>
            ) : (
              <>
                <View style={{ gap: 8 }}>
                  <Text style={ts.titreChamp}>Quelle activité ?</Text>
                  <Puces>
                    {SPORTS.map((x) => (
                      <Puce key={x.cle} libelle={x.libelle} actif={ajout.sport === x.cle} onPress={() => setAjout({ ...ajout, sport: x.cle })} />
                    ))}
                  </Puces>
                </View>
                <Saisie libelle="Nom (facultatif)" placeholder="Padel avec Julie" valeur={ajout.titre} max={80} onChange={(v) => setAjout({ ...ajout, titre: v })} />
              </>
            )}
            <View style={{ gap: 8 }}>
              <Text style={ts.titreChamp}>Quel jour ?</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {(ajout.genre === 'seance' ? joursSeance : joursLibres).map((j) => (
                  <Puce key={j} libelle={j === aujourdhui ? 'Aujourd’hui' : puce(j)} actif={ajout.date === j} onPress={() => setAjout({ ...ajout, date: j })} />
                ))}
              </ScrollView>
              {!!ajout.date && <Text style={ts.doux}>{long(ajout.date)}</Text>}
            </View>
            <ChoixHeure heure={ajout.heure} onChange={(h) => setAjout({ ...ajout, heure: h })} />
          </ScrollView>
        </Confirmation>
      )}

      {fiche && (
        <FicheSeance
          fiche={fiche}
          espace={espace}
          aujourdhui={aujourdhui}
          joursSeance={joursSeance}
          joursLibres={joursLibres}
          programmeOuvert={programmeOuvert}
          apercu={apercu}
          occupe={occupe}
          onFermer={() => setFiche(null)}
          onDemarrer={(p) => {
            setFiche(null);
            onDemarrer(p.seanceId, p.id);
          }}
          onPlacer={async (p, jour, heure) => {
            setFiche(null);
            await placer({ creneau: p, titre: p.seanceTitre }, jour, heure);
            setSemaine(lundiDe(jour));
          }}
          onSauter={async (p) => {
            setFiche(null);
            await sauter(p);
          }}
        />
      )}
    </View>
  );
}

/**
 * Rend son contenu déplaçable : appui long (0,3 s) puis glisser. Un appui court reste un simple toucher, et un
 * glissement rapide fait toujours défiler l'écran.
 */
function Glissable({
  actif,
  onDebut,
  glisse,
  children,
}: {
  actif: boolean;
  onDebut: (x: number, y: number) => void;
  glisse: { current: { bougeGlisse: (x: number, y: number) => void; finDuGlisse: (x: number, y: number, annule: boolean) => void } };
  children: ReactNode;
}) {
  const debut = useRef(onDebut);
  useLayoutEffect(() => {
    debut.current = onDebut;
  });
  const geste = usePanGesture({
    enabled: actif,
    activateAfterLongPress: 300,
    runOnJS: true,
    onActivate: (e) => debut.current(e.absoluteX, e.absoluteY),
    onUpdate: (e) => glisse.current.bougeGlisse(e.absoluteX, e.absoluteY),
    onDeactivate: (e) => glisse.current.finDuGlisse(e.absoluteX, e.absoluteY, e.canceled),
  });
  return (
    <GestureDetector gesture={geste}>
      <View collapsable={false}>{children}</View>
    </GestureDetector>
  );
}

/** Heure d'un appui (Matin, Midi, Soir, Sans heure) ou tapée. */
function ChoixHeure({ heure, onChange }: { heure: string; onChange: (h: string) => void }) {
  const rapide = HEURES_RAPIDES.some((h) => h.heure === heure);
  return (
    <View style={{ gap: 8 }}>
      <Text style={ts.titreChamp}>À quelle heure ?</Text>
      <Puces>
        {HEURES_RAPIDES.map((h) => (
          <Puce key={h.heure} libelle={`${h.libelle} · ${h.heure.replace(':', 'h')}`} actif={heure === h.heure} onPress={() => onChange(h.heure)} />
        ))}
        <Puce libelle="Sans heure" actif={!heure} onPress={() => onChange('')} />
      </Puces>
      <Saisie libelle="Ou une autre heure" placeholder="17:45" valeur={rapide ? '' : heure} onChange={onChange} />
      <Text style={ts.doux}>{heure ? 'Rappel sur ton téléphone 1 h avant.' : 'Rappel sur ton téléphone à 8 h le jour même.'}</Text>
    </View>
  );
}

/** La fiche qui s'ouvre en touchant une séance : son contenu, puis Démarrer, Décaler, l'heure ou Sauter. */
function FicheSeance({
  fiche,
  espace,
  aujourdhui,
  joursSeance,
  joursLibres,
  programmeOuvert,
  apercu,
  occupe,
  onFermer,
  onDemarrer,
  onPlacer,
  onSauter,
}: {
  fiche: Fiche;
  espace: EspaceEntrainement;
  aujourdhui: string;
  joursSeance: string[];
  joursLibres: string[];
  programmeOuvert: boolean;
  apercu?: boolean;
  occupe: boolean;
  onFermer: () => void;
  onDemarrer: (p: Planification) => void;
  onPlacer: (p: Planification, jour: string, heure?: string) => Promise<void>;
  onSauter: (p: Planification) => Promise<void>;
}) {
  const p = fiche.creneau;
  const a = fiche.activite;
  const [jour, setJour] = useState(p?.date ?? aujourdhui);
  const [heure, setHeure] = useState(p?.heure ?? '');
  const [autreJour, setAutreJour] = useState(false);
  const [erreur, setErreur] = useState('');
  const seance = p?.seanceId ? espace.seances.find((s) => s.id === p.seanceId) : undefined;
  const libre = !!p && !p.seanceId;
  const modifiable = !!p && p.statut === 'Prévue' && !a && !apercu && (libre || programmeOuvert);
  const possibles = libre ? joursLibres : joursSeance;
  const rapides = choixRapides(p?.date ?? '', possibles, aujourdhui);
  const change = !!p && (jour !== p.date || (heure || undefined) !== (p.heure || undefined));
  const titre = p ? titreClient(p.seanceTitre) : titreActivite(a!);
  const kicker = p
    ? `${p.date === aujourdhui ? 'Aujourd’hui' : long(p.date)}${p.heure ? ` · ${p.heure}` : ''}`
    : long(jourParis(a!.debut));

  const enregistrer = async () => {
    if (!p) return;
    try {
      setErreur('');
      if (jour < aujourdhui) throw new Error('Choisis un jour à venir');
      await onPlacer(p, jour, heureSaisie(heure));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible');
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onFermer}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(17,18,22,0.45)' }}>
        <Pressable accessibilityLabel="Fermer" onPress={onFermer} style={{ flex: 1 }} />
        <View accessibilityViewIsModal style={{ maxHeight: '88%', backgroundColor: couleurs.carte, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10 }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: couleurs.saisie, alignSelf: 'center' }} />
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: polices.texteGras, fontSize: 12, letterSpacing: 0.6, color: libre ? couleurs.bleu : couleurs.rouge }}>{kicker.toUpperCase()}</Text>
                <Text accessibilityRole="header" style={{ fontFamily: polices.titre, fontSize: 28, color: couleurs.texte }}>
                  {titre}
                </Text>
                {libre && <Text style={ts.doux}>{libelleSport(p!.sport ?? 'autre')} · hors programme</Text>}
              </View>
              <Action variante="contour" icone={X} nom="Fermer" onPress={onFermer} />
            </View>

            {/* Le contenu d'abord : ce qu'elle va faire. */}
            {seance && <ContenuSeance seance={seance} />}
            {p?.seanceId && !seance && <Text style={ts.doux}>Cette séance ne fait plus partie de ton programme en cours.</Text>}
            {a && (
              <View style={{ gap: 8, borderRadius: 12, backgroundColor: couleurs.vertClair, padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Watch size={16} color={couleurs.vert} />
                  <Text style={{ fontFamily: polices.texteGras, fontSize: 14, color: couleurs.vert }}>Faite · {sourceDe(a)}</Text>
                </View>
                <Text style={ts.texte}>{resumeActivite(a)}</Text>
                {!!a.fcMoy && <Text style={ts.doux}>Cardio moyen {a.fcMoy} bpm{a.fcMax ? ` · max ${a.fcMax}` : ''}</Text>}
                <DetailActiviteLibre a={a} />
              </View>
            )}
            {p?.statut === 'Réalisée' && <Text style={{ fontFamily: polices.texteGras, fontSize: 14, color: couleurs.vert }}>Séance faite. Bravo !</Text>}

            {modifiable && (
              <>
                {!!p.seanceId && seance && (
                  <Action libelle={p.date === aujourdhui ? 'Démarrer la séance' : 'La faire maintenant'} desactive={occupe} onPress={() => onDemarrer(p)} />
                )}
                <View style={{ gap: 8 }}>
                  <Text style={ts.titreChamp}>{p.date < aujourdhui ? 'Pas faite ? Je la replace…' : 'Un imprévu ? Je la décale…'}</Text>
                  <Puces>
                    {rapides.map((r) => (
                      <Puce key={r.jour} libelle={r.libelle} actif={jour === r.jour} onPress={() => (setJour(r.jour), setAutreJour(false))} />
                    ))}
                    <Puce libelle="Autre jour…" actif={autreJour} onPress={() => setAutreJour(!autreJour)} />
                  </Puces>
                  {autreJour && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                      {possibles.map((j) => (
                        <Puce key={j} libelle={j === aujourdhui ? 'Aujourd’hui' : puce(j)} actif={jour === j} onPress={() => setJour(j)} />
                      ))}
                    </ScrollView>
                  )}
                  {jour !== p.date && <Text style={ts.doux}>Nouveau jour : {long(jour)}</Text>}
                </View>
                <ChoixHeure heure={heure} onChange={setHeure} />
                {!!erreur && (
                  <Text accessibilityRole="alert" style={{ fontFamily: polices.texte, fontSize: 13, color: couleurs.rouge }}>
                    {erreur}
                  </Text>
                )}
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 140 }}>
                    <Action variante="contour" libelle="Je la saute" desactive={occupe} onPress={() => void onSauter(p)} />
                  </View>
                  <View style={{ flex: 1, minWidth: 140 }}>
                    <Action libelle="Enregistrer" desactive={occupe || !change} onPress={() => void enregistrer()} />
                  </View>
                </View>
                <Text style={ts.doux}>Ton coach voit ton agenda. Le rappel suit le nouveau jour et la nouvelle heure.</Text>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Le contenu d'une séance du programme, bloc par bloc, en lignes courtes : les 5 premiers exercices, puis « Voir tout ». */
const APERCU_EXERCICES = 5;
function ContenuSeance({ seance }: { seance: EspaceEntrainement['seances'][number] }) {
  const [tout, setTout] = useState(false);
  const blocs = lignesDeSeance(seance).filter((b) => b.exercices.length);
  const nb = blocs.reduce((n, b) => n + b.exercices.length, 0);
  const limite = tout ? Infinity : APERCU_EXERCICES;
  // Nombre d'exercices avant chaque bloc : on coupe au 5e exercice, tous blocs confondus.
  const avant = blocs.map((_, i) => blocs.slice(0, i).reduce((n, x) => n + x.exercices.length, 0));
  const visibles = blocs.map((b, i) => ({ ...b, exercices: b.exercices.slice(0, Math.max(0, limite - avant[i])) })).filter((b) => b.exercices.length);
  return (
    <View style={{ gap: 10, borderRadius: 12, backgroundColor: couleurs.fond, padding: 12 }}>
      <Text style={ts.doux}>
        {nb} exercice{nb > 1 ? 's' : ''}
        {seance.dureeMin ? ` · environ ${seance.dureeMin} min` : ''}
      </Text>
      {visibles.map((b, i) => (
        <View key={`${b.titre}-${i}`} style={{ gap: 4 }}>
          {blocs.length > 1 && <Text style={{ fontFamily: polices.texteGras, fontSize: 13, color: couleurs.texte }}>{b.titre}</Text>}
          {b.exercices.map((x, j) => (
            <Text key={j} style={ts.texte}>
              {x}
            </Text>
          ))}
        </View>
      ))}
      {tout && !!seance.consignes?.trim() && <Text style={[ts.doux, { fontStyle: 'italic' }]}>{seance.consignes.trim()}</Text>}
      {(nb > APERCU_EXERCICES || !!seance.consignes?.trim()) && (
        <Text accessibilityRole="button" onPress={() => setTout(!tout)} style={{ fontFamily: polices.texteMoyen, fontSize: 14, color: couleurs.rouge, textDecorationLine: 'underline' }}>
          {tout ? 'Voir moins' : nb > APERCU_EXERCICES ? `Voir les ${nb} exercices et les consignes` : 'Voir les consignes du coach'}
        </Text>
      )}
    </View>
  );
}
