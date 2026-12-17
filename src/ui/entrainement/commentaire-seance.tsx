// Mot du coach sous une séance faite par son client (programme, séance ajoutée ou montre).
// Côté coach : des réponses proposées d'après la séance, à toucher puis retoucher, et l'envoi.
// Côté client : le mot de son coach, sous la séance.
import { MessageCircle, Pencil, Send } from '@/ui/icones';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { commentairesSeances, useCommentairesSeances, type SeanceCommentee } from '@/data/commentaires-seances';
import { estLibre, titreActivite, type Activite } from '@/domain/activites';
import { cleCible, MAX_COMMENTAIRE, propositionsCommentaire, verifierCommentaire, type CibleSeance, type InfosSeance } from '@/domain/commentaires-seances';
import { titreClient } from '@/domain/entrainement';
import type { RealisationLue } from '@/domain/entrainement-etat';
import { detailSeance } from '@/domain/suivi-entrainement';
import { messageErreur } from '@/lib/useCharger';

import { ChampTexte } from '../composants';
import { couleurs, polices } from '../theme';
import { Action, Etat, Ligne, ts } from './commun';

const jourCourtFr = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' }).format(new Date(iso));

/** Une séance du programme faite par le client. */
export const commenteeRealisation = (r: RealisationLue): SeanceCommentee => ({
  clientId: r.clientId,
  cible: { type: 'programme', id: r.id },
  titre: titreClient(r.seanceTitre || 'Séance'),
  jourLisible: jourCourtFr(r.fin),
});

/** Progrès et reculs par rapport à la fois précédente, ressenti et mot du client. */
export function infosRealisation(
  r: RealisationLue,
  toutes: RealisationLue[],
  prescriptions: Record<string, { series: number; repetitions?: string }>,
  prenom?: string,
): InfosSeance {
  // Les exercices chargés d'abord : « Belle progression sur Squat » parle plus que « sur Dead bug ».
  const exercices = detailSeance(r, toutes, prescriptions).sort(
    (x, y) => Number(y.series.some((v) => !!v.valeurs.charge)) - Number(x.series.some((v) => !!v.valeurs.charge)),
  );
  return {
    prenom,
    type: 'programme',
    ressenti: r.note ?? undefined,
    noteClient: !!r.commentaire?.trim(),
    progres: exercices.filter((e) => e.evolution === 'hausse').map((e) => e.nom),
    reculs: exercices.filter((e) => e.evolution === 'baisse').map((e) => e.nom),
  };
}

/** Une séance hors programme : ajoutée par le client ou venue de sa montre. */
export const commenteeActivite = (a: Activite): SeanceCommentee => ({
  clientId: a.clientId,
  cible: { type: 'activite', id: a.id },
  titre: titreActivite(a),
  jourLisible: jourCourtFr(a.debut),
});

export const infosActivite = (a: Activite, prenom?: string): InfosSeance => ({
  prenom,
  type: 'activite',
  ressenti: a.ressenti,
  noteClient: !!a.note?.trim(),
  sport: a.sport,
  distanceM: a.distanceM,
  dureeS: a.dureeS,
  montre: !estLibre(a),
});

/** Coach : son mot sur la séance, ou de quoi l'écrire. `replie` : un simple bouton tant qu'on ne l'ouvre pas (listes). */
export function CommentaireCoach({ seance, infos, replie }: { seance: SeanceCommentee; infos: InfosSeance; replie?: boolean }) {
  const { donnee, recharger } = useCommentairesSeances(seance.clientId);
  const existant = donnee?.[cleCible(seance.cible)];
  const [ouvert, setOuvert] = useState(!replie);
  const [edition, setEdition] = useState(false);
  const [texte, setTexte] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [etat, setEtat] = useState<{ message?: string; erreur?: string }>({});

  if (!donnee) return null;

  const envoyer = async () => {
    const refus = verifierCommentaire(texte);
    if (refus) return setEtat({ erreur: refus });
    setEnvoi(true);
    setEtat({});
    try {
      const premier = !existant;
      await commentairesSeances.enregistrer(seance, texte);
      setEdition(false);
      setEtat({ message: premier ? 'Envoyé : ton client est prévenu par un message.' : 'Commentaire modifié.' });
      recharger();
    } catch (e) {
      setEtat({ erreur: messageErreur(e) });
    } finally {
      setEnvoi(false);
    }
  };

  const retirer = async () => {
    if (!existant) return;
    try {
      await commentairesSeances.retirer(existant);
      setEtat({ message: 'Commentaire retiré.' });
      recharger();
    } catch (e) {
      setEtat({ erreur: messageErreur(e) });
    }
  };

  if (existant && !edition)
    return (
      <View style={{ gap: 6 }}>
        <BulleMot texte={existant.texte} titre="Ton commentaire" date={existant.modifieLe} />
        <Ligne>
          <Action
            petit
            variante="contour"
            icone={Pencil}
            libelle="Modifier"
            onPress={() => {
              setTexte(existant.texte);
              setEdition(true);
              setEtat({});
            }}
          />
          <Action petit variante="fantome" libelle="Retirer" onPress={retirer} />
        </Ligne>
        <Etat {...etat} />
      </View>
    );

  if (!ouvert)
    return (
      <View style={{ alignSelf: 'flex-start' }}>
        <Action petit variante="contour" icone={MessageCircle} libelle="Commenter la séance" onPress={() => setOuvert(true)} />
      </View>
    );

  const propositions = propositionsCommentaire(infos);
  return (
    <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: couleurs.bordure, paddingTop: 12 }}>
      <Text style={ts.titreChamp}>{existant ? 'Modifier ton commentaire' : 'Ton commentaire sur la séance'}</Text>
      <Text style={ts.doux}>Touche une proposition pour la reprendre, puis retouche-la si tu veux.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {propositions.map((p) => (
          <Pressable
            key={p}
            accessibilityRole="button"
            accessibilityLabel={`Reprendre : ${p}`}
            onPress={() => {
              setTexte((t) => (t.trim() && !propositions.includes(t.trim()) ? `${t.trim()} ${p}` : p));
              setEtat({});
            }}
            style={({ pressed }) => [
              {
                minHeight: 36,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: texte.trim() === p ? couleurs.rouge : couleurs.bordure,
                backgroundColor: texte.trim() === p ? couleurs.rougeClair : couleurs.carte,
                justifyContent: 'center',
                maxWidth: '100%',
              },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={{ fontFamily: polices.texte, fontSize: 13, color: couleurs.texte }}>{p}</Text>
          </Pressable>
        ))}
      </View>
      <ChampTexte
        libelle="Commentaire"
        valeur={texte}
        onChange={(t) => setTexte(t.slice(0, MAX_COMMENTAIRE))}
        placeholder="Écris ton mot, ou choisis une proposition"
        multiligne
        aide={existant ? 'Le client voit la nouvelle version sous sa séance.' : 'Ton client le verra sous sa séance et sera prévenu par un message.'}
      />
      <Ligne>
        <Action petit icone={Send} libelle={existant ? 'Enregistrer' : 'Envoyer'} onPress={envoyer} chargement={envoi} desactive={!texte.trim()} />
        <Action
          petit
          variante="fantome"
          libelle="Annuler"
          onPress={() => {
            setEdition(false);
            setTexte('');
            setEtat({});
            if (replie) setOuvert(false);
          }}
        />
      </Ligne>
      <Etat {...etat} />
    </View>
  );
}

/** Client : le mot de son coach sous la séance, s'il y en a un. */
export function MotDuCoach({ clientId, cible }: { clientId: string; cible: CibleSeance }) {
  const { donnee } = useCommentairesSeances(clientId);
  const c = donnee?.[cleCible(cible)];
  if (!c) return null;
  return <BulleMot texte={c.texte} titre="Mot de ton coach" date={c.modifieLe} />;
}

function BulleMot({ texte, titre, date }: { texte: string; titre: string; date: string }) {
  return (
    <View
      accessibilityLabel={`${titre} : ${texte}`}
      style={{ backgroundColor: couleurs.rougeClair, borderRadius: 12, borderLeftWidth: 3, borderLeftColor: couleurs.rouge, padding: 12, gap: 4 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MessageCircle size={14} color={couleurs.rouge} />
        <Text style={{ fontFamily: polices.texteGras, fontSize: 12, color: couleurs.rougeTexte, flex: 1 }}>{titre}</Text>
        <Text style={ts.doux}>{jourCourtFr(date)}</Text>
      </View>
      <Text style={ts.texte}>{texte}</Text>
    </View>
  );
}
