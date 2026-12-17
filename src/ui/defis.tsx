// Défis entre clients. Côté coach (Clients › Défis) : lancer un défi depuis une idée toute prête ou à la main, choisir
// les participants, suivre les classements. Côté client (accueil) : ses défis en cours, sa place, le classement,
// et « Quitter ce défi ». Les participants ne voient des autres que le prénom, l'initiale et le score.
import { Check, Flag, Gift, Plus, Trash2, Trophy } from '@/ui/icones';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { depot } from '@/data';
import { defis, type DefiAvecParticipants } from '@/data/defis';
import { groupesDefi } from '@/data/groupes-defi';
import {
  basculerGroupe,
  classer,
  erreursDefi,
  etatDefi,
  formaterScore,
  gagnants,
  groupeCoche,
  groupesDesDefis,
  IDEES_RECOMPENSE,
  messageParticipant,
  MESURES_DEFI,
  modelesDefi,
  ordinal,
  texteEtat,
  texteRecompense,
  type Defi,
  type GroupeParticipants,
  type MesureDefi,
  type Rang,
} from '@/domain/defis';
import { aujourdhuiParis } from '@/domain/entrainement';
import { useCharger } from '@/lib/useCharger';

import { Selecteur } from './coque';
import { Puce, Puces } from './composants';
import { CaseACocher, Repliable, Saisie } from './crm/dossier';
import { Action, Confirmation, Etat, ts } from './entrainement/commun';
import { Bloc, doux } from './nutrition/commun';
import { couleurs, polices, titreSection } from './theme';

const OR = '#B7791F';

function Classement({ defi, lignes }: { defi: Defi; lignes: Rang[] }) {
  if (!lignes.length) return <Text style={doux}>Personne dans ce défi pour le moment.</Text>;
  return (
    <View style={{ gap: 8 }}>
      {lignes.map((l) => (
        <View
          key={l.clientId}
          style={{ gap: 4 }}
          accessible
          accessibilityLabel={`${ordinal(l.rang)} : ${l.nom}, ${formaterScore(l.score, defi.mesure)}${l.atteint ? ', objectif atteint' : ''}`}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text
              style={{
                width: 28,
                fontFamily: polices.texteGras,
                fontSize: 16,
                color: l.rang <= 3 ? OR : couleurs.texteDoux,
                textAlign: 'center',
              }}
            >
              {l.rang}
            </Text>
            <Text
              style={[
                ts.texte,
                {
                  flex: 1,
                  fontFamily: l.moi ? polices.texteGras : polices.texte,
                },
              ]}
              numberOfLines={1}
            >
              {l.nom}
              {l.moi ? ' (toi)' : ''}
            </Text>
            {l.atteint && <Trophy size={16} color={OR} />}
            <Text
              style={{
                fontFamily: polices.texteGras,
                fontSize: 14,
                color: couleurs.texte,
              }}
            >
              {formaterScore(l.score, defi.mesure)}
            </Text>
          </View>
          {l.progression !== null && (
            <View
              style={{
                marginLeft: 38,
                height: 6,
                borderRadius: 3,
                backgroundColor: couleurs.discret,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  height: 6,
                  width: `${l.progression}%`,
                  backgroundColor: l.atteint ? OR : couleurs.rouge,
                }}
              />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function LigneRecompense({ texte, fort }: { texte: string; fort?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Gift size={16} color={OR} />
      <Text
        style={[
          fort ? ts.texte : doux,
          {
            flex: 1,
            fontFamily: fort ? polices.texteGras : polices.texte,
            color: fort ? OR : couleurs.texteDoux,
          },
        ]}
      >
        {texte}
      </Text>
    </View>
  );
}

function enteteDefi(d: Defi, aujourdhui: string) {
  const m = MESURES_DEFI.find((x) => x.cle === d.mesure)!;
  return `${m.libelle}${d.objectif ? ` · objectif ${formaterScore(d.objectif, d.mesure)}` : ''} · ${texteEtat(etatDefi(d, aujourdhui))}`;
}

// ———————————— Client ————————————

function DefiClient({ defi, clientId, onQuitte }: { defi: Defi; clientId: string; onQuitte: () => void }) {
  const { donnee, erreur, recharger } = useCharger(() => defis.classement(defi.id, clientId), `defi-classement-${defi.id}-${clientId}`);
  const [quitter, setQuitter] = useState(false);
  const aujourdhui = aujourdhuiParis();
  const lignes = donnee ? classer(donnee, defi.objectif) : [];
  const moi = lignes.find((l) => l.moi);
  return (
    <Bloc style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Flag size={18} color={couleurs.rouge} />
        <Text style={[ts.titre, { flex: 1 }]}>{defi.titre}</Text>
      </View>
      <Text style={doux}>{enteteDefi(defi, aujourdhui)}</Text>
      {defi.recompense && <LigneRecompense texte={texteRecompense(defi)} />}
      {erreur && <Etat erreur={erreur} />}
      {moi && gagnants(defi, lignes).some((g) => g.moi) && (defi.recompensePour === 'objectif' || etatDefi(defi, aujourdhui).etat === 'termine') && (
        <LigneRecompense fort texte={`Tu gagnes : ${defi.recompense}${defi.recompenseRemise ? ' (remise par ton coach)' : '. Ton coach va te la remettre.'}`} />
      )}
      {moi && (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text
            style={{
              fontFamily: polices.texteGras,
              fontSize: 28,
              color: moi.rang <= 3 ? OR : couleurs.texte,
            }}
          >
            {ordinal(moi.rang)}
          </Text>
          <Text style={[ts.texte, { flexShrink: 1 }]}>
            {formaterScore(moi.score, defi.mesure)} · {messageParticipant(moi, lignes.length, etatDefi(defi, aujourdhui))}
          </Text>
        </View>
      )}
      <Repliable resume="Voir le classement">
        <View style={{ gap: 12 }}>
          <Classement defi={defi} lignes={lignes} />
          <Text style={doux}>Les autres participants voient ton prénom, l’initiale de ton nom et ton score, rien d’autre.</Text>
          <View style={{ alignSelf: 'flex-start' }}>
            <Action petit variante="fantome" libelle="Quitter ce défi" onPress={() => setQuitter(true)} />
          </View>
        </View>
      </Repliable>
      {quitter && (
        <Confirmation
          titre="Quitter ce défi ?"
          texte="Tu n’apparaîtras plus dans le classement. Ton coach pourra t’y remettre si tu changes d’avis."
          action="Quitter"
          danger
          onConfirmer={async () => {
            await defis.quitter(defi.id, clientId);
            recharger();
            onQuitte();
          }}
          onFermer={() => setQuitter(false)}
        />
      )}
    </Bloc>
  );
}

/** Accueil du client : ses défis en cours ou à venir (rien s'il n'en a pas). */
export function MesDefis({ clientId }: { clientId: string }) {
  const { donnee, recharger } = useCharger(() => defis.defisDuClient(clientId), `mes-defis-${clientId}`);
  const aujourdhui = aujourdhuiParis();
  const actifs = (donnee ?? []).filter((d) => etatDefi(d, aujourdhui).etat !== 'termine' || d.fin >= decalerJours(aujourdhui, -3));
  if (!actifs.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={[titreSection, { marginTop: 8 }]}>
        {actifs.length > 1 ? 'Mes défis' : 'Mon défi'}
      </Text>
      {actifs.map((d) => (
        <DefiClient key={d.id} defi={d} clientId={clientId} onQuitte={recharger} />
      ))}
    </View>
  );
}

const decalerJours = (s: string, n: number) => {
  const d = new Date(`${s}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// ———————————— Coach ————————————

function DefiCoach({ defi, noms, onSupprime }: { defi: DefiAvecParticipants; noms: Record<string, string>; onSupprime: () => void }) {
  const [remise, setRemise] = useState(!!defi.recompenseRemise);
  const { donnee, erreur } = useCharger(() => defis.classement(defi.id), `defi-classement-coach-${defi.id}-${defi.participants.length}`);
  const [supprimer, setSupprimer] = useState(false);
  const lignes = donnee ? classer(donnee, defi.objectif) : [];
  return (
    <Bloc style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Flag size={18} color={couleurs.rouge} />
        <Text style={[ts.titre, { flex: 1 }]}>{defi.titre}</Text>
        <Action petit variante="fantome" icone={Trash2} nom={`Supprimer le défi ${defi.titre}`} onPress={() => setSupprimer(true)} />
      </View>
      <Text style={doux}>
        {enteteDefi(defi, aujourdhuiParis())} · du{' '}
        {new Date(`${defi.debut}T12:00:00Z`).toLocaleDateString('fr-FR', {
          day: 'numeric',
          month: 'short',
        })}{' '}
        au{' '}
        {new Date(`${defi.fin}T12:00:00Z`).toLocaleDateString('fr-FR', {
          day: 'numeric',
          month: 'short',
        })}{' '}
        · {defi.participants.length} participants
      </Text>
      {defi.recompense && <LigneRecompense texte={texteRecompense(defi)} />}
      {erreur && <Etat erreur={erreur} />}
      <Classement defi={defi} lignes={lignes} />
      {defi.recompense && etatDefi(defi, aujourdhuiParis()).etat === 'termine' && donnee && (
        <View
          style={{
            gap: 8,
            padding: 12,
            borderRadius: 12,
            backgroundColor: '#FDF6E7',
          }}
        >
          <LigneRecompense
            fort
            texte={
              gagnants(defi, lignes).length
                ? `${defi.recompense} pour ${gagnants(defi, lignes)
                    .map((g) => g.nom)
                    .join(', ')}`
                : `Personne ne remporte « ${defi.recompense} » cette fois.`
            }
          />
          {gagnants(defi, lignes).length > 0 && (
            <View style={{ alignSelf: 'flex-start' }}>
              <Action
                petit
                variante={remise ? 'fantome' : 'contour'}
                icone={Check}
                libelle={remise ? 'Récompense remise' : 'Marquer comme remise'}
                onPress={async () => {
                  await defis.marquerRecompenseRemise(defi.id, !remise);
                  setRemise(!remise);
                }}
              />
            </View>
          )}
        </View>
      )}
      {lignes.length < defi.participants.length && (
        <Text style={doux}>
          Sorti du défi :{' '}
          {defi.participants
            .filter((p) => !lignes.some((l) => l.clientId === p))
            .map((p) => noms[p] ?? 'un client')
            .join(', ')}
          .
        </Text>
      )}
      {supprimer && (
        <Confirmation
          titre="Supprimer ce défi ?"
          texte="Le défi et son classement disparaissent pour tous les participants. Leurs pas, séances et relevés restent."
          action="Supprimer"
          danger
          onConfirmer={async () => {
            await defis.supprimer(defi.id);
            onSupprime();
          }}
          onFermer={() => setSupprimer(false)}
        />
      )}
    </Bloc>
  );
}

type Brouillon = {
  titre: string;
  mesure: MesureDefi;
  objectif: string;
  debut: string;
  fin: string;
  participants: string[];
  recompense: string;
  recompensePour: 'premier' | 'objectif';
};

function NouveauDefi({
  coachId,
  clients,
  anciens,
  onCree,
  onAnnuler,
}: {
  coachId: string;
  clients: { id: string; nom: string }[];
  /** Les défis déjà lancés : leurs participants servent de groupes tout prêts. */
  anciens: DefiAvecParticipants[];
  onCree: () => void;
  onAnnuler: () => void;
}) {
  const aujourdhui = aujourdhuiParis();
  const idees = modelesDefi(aujourdhui);
  const [b, setB] = useState<Brouillon>({
    titre: idees[0].titre,
    mesure: idees[0].mesure,
    objectif: String(idees[0].objectif),
    debut: idees[0].debut,
    fin: idees[0].fin,
    participants: [],
    recompense: '',
    recompensePour: 'premier',
  });
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const maj = (x: Partial<Brouillon>) => setB((avant) => ({ ...avant, ...x }));
  const objectif = b.objectif.trim() ? Number(b.objectif.replace(',', '.')) : null;

  const lancer = async () => {
    const d = {
      coachId,
      titre: b.titre,
      mesure: b.mesure,
      objectif,
      debut: b.debut,
      fin: b.fin,
      recompense: b.recompense.trim() || null,
      recompensePour: b.recompensePour,
    };
    const e = erreursDefi(d, b.participants.length);
    setErreurs(e);
    if (e.length) return;
    setEnvoi(true);
    try {
      await defis.creer(d, b.participants);
      onCree();
    } catch (x) {
      setErreurs([x instanceof Error ? x.message : 'Création impossible pour le moment.']);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Bloc style={{ gap: 14 }}>
      <Text style={ts.titre}>Nouveau défi</Text>
      <View style={{ gap: 6 }}>
        <Text style={ts.titreChamp}>Idées prêtes à lancer</Text>
        <Puces>
          {idees.map((i) => (
            <Puce
              key={i.titre}
              libelle={i.titre}
              actif={b.titre === i.titre}
              onPress={() =>
                maj({
                  titre: i.titre,
                  mesure: i.mesure,
                  objectif: i.objectif ? String(i.objectif) : '',
                  debut: i.debut,
                  fin: i.fin,
                })
              }
            />
          ))}
        </Puces>
      </View>
      <Saisie libelle="Nom du défi" max={80} valeur={b.titre} onChange={(t) => maj({ titre: t })} />
      <Selecteur
        libelle="Ce qui compte"
        options={MESURES_DEFI.map((m) => ({ cle: m.cle, libelle: m.libelle }))}
        valeur={b.mesure}
        onChange={(m) => maj({ mesure: m })}
      />
      <Text style={doux}>{MESURES_DEFI.find((m) => m.cle === b.mesure)!.aide}</Text>
      <Saisie
        libelle={`Objectif par personne (${MESURES_DEFI.find((m) => m.cle === b.mesure)!.unite}, facultatif)`}
        type="nombre"
        valeur={b.objectif}
        onChange={(t) => maj({ objectif: t })}
        aide="Chacun voit s’il l’a atteint. Laisse vide pour un simple classement."
      />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Saisie libelle="Début" placeholder="AAAA-MM-JJ" valeur={b.debut} onChange={(t) => maj({ debut: t })} />
        </View>
        <View style={{ flex: 1 }}>
          <Saisie libelle="Fin" placeholder="AAAA-MM-JJ" valeur={b.fin} onChange={(t) => maj({ fin: t })} />
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={ts.titreChamp}>Récompense (facultatif)</Text>
        <Puces>
          {IDEES_RECOMPENSE.map((r) => (
            <Puce key={r} libelle={r} actif={b.recompense === r} onPress={() => maj({ recompense: b.recompense === r ? '' : r })} />
          ))}
        </Puces>
        <Saisie libelle="Ou écris la tienne" max={120} valeur={b.recompense} onChange={(t) => maj({ recompense: t })} />
        {!!b.recompense.trim() && (
          <Selecteur
            libelle="Pour qui"
            options={[
              { cle: 'premier', libelle: 'Le premier' },
              { cle: 'objectif', libelle: 'Objectif atteint' },
            ]}
            valeur={b.recompensePour}
            onChange={(v) => maj({ recompensePour: v as 'premier' | 'objectif' })}
          />
        )}
        {!!b.recompense.trim() && (
          <Text style={doux}>
            {b.recompensePour === 'premier'
              ? 'Le premier à la fin du défi la gagne (tous les ex aequo aussi).'
              : 'Chaque participant qui atteint l’objectif la gagne.'}{' '}
            Tu la remets toi-même, puis tu coches « remise ».
          </Text>
        )}
      </View>
      <View style={{ gap: 6 }}>
        <Text style={ts.titreChamp}>
          Participants ({b.participants.length}
          {clients.length ? ` sur ${clients.length}` : ''})
        </Text>
        <ChoixParticipants
          coachId={coachId}
          clients={clients}
          anciens={anciens}
          selection={b.participants}
          onChange={(participants) => maj({ participants })}
        />
        <Text style={doux}>
          Les participants verront le prénom, l’initiale du nom et le score des autres. Préviens-les avant de les inscrire ; chacun peut quitter le défi depuis
          son appli.
        </Text>
      </View>
      {erreurs.length > 0 && <Etat erreur={erreurs.join(' ')} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action icone={Flag} libelle="Lancer le défi" chargement={envoi} desactive={envoi} onPress={lancer} />
        <Action variante="contour" libelle="Annuler" onPress={onAnnuler} />
      </View>
    </Bloc>
  );
}

/**
 * La liste des clients à cocher, avec de quoi aller vite : « Tout sélectionner », les groupes enregistrés par le coach
 * et les participants des derniers défis. Toucher un groupe coche ses membres ; le retoucher les décoche.
 */
function ChoixParticipants({
  coachId,
  clients,
  anciens,
  selection,
  onChange,
}: {
  coachId: string;
  clients: { id: string; nom: string }[];
  anciens: DefiAvecParticipants[];
  selection: string[];
  onChange: (s: string[]) => void;
}) {
  const ids = clients.map((c) => c.id);
  const [mesGroupes, setMesGroupes] = useState<GroupeParticipants[]>([]);
  const [nomGroupe, setNomGroupe] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<GroupeParticipants | null>(null);
  const [erreurGroupe, setErreurGroupe] = useState<string | null>(null);
  const essayer = async (f: () => Promise<GroupeParticipants[]>) => {
    try {
      setMesGroupes(await f());
      setErreurGroupe(null);
      return true;
    } catch (x) {
      setErreurGroupe(x instanceof Error ? x.message : 'Groupes indisponibles pour le moment.');
      return false;
    }
  };
  useEffect(() => {
    groupesDefi
      .lire(coachId)
      .then(setMesGroupes)
      .catch((x: unknown) => setErreurGroupe(x instanceof Error ? x.message : 'Groupes indisponibles pour le moment.'));
  }, [coachId]);

  const tous = ids.length > 0 && ids.every((id) => selection.includes(id));
  const groupes = [...mesGroupes, ...groupesDesDefis(anciens)].filter((g) => g.membres.some((m) => ids.includes(m)));
  const enregistrer = async () => {
    const nom = (nomGroupe ?? '').trim();
    if (!nom || !selection.length) return;
    if (await essayer(() => groupesDefi.enregistrer(coachId, nom, selection))) setNomGroupe(null);
  };

  if (!clients.length) return <Text style={doux}>Aucun client actif pour le moment.</Text>;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action petit variante="contour" icone={Check} libelle={tous ? 'Tout désélectionner' : 'Tout sélectionner'} onPress={() => onChange(tous ? [] : ids)} />
        {selection.length > 0 && !tous && <Action petit variante="fantome" libelle="Tout décocher" onPress={() => onChange([])} />}
      </View>
      {groupes.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text style={doux}>Groupes : touche pour cocher tout le groupe, retouche pour le décocher.</Text>
          <Puces>
            {groupes.map((g) => (
              <Puce
                key={g.id}
                libelle={`${g.nom} (${g.membres.filter((m) => ids.includes(m)).length})`}
                actif={groupeCoche(selection, g.membres, ids)}
                onPress={() => onChange(basculerGroupe(selection, g.membres, ids))}
              />
            ))}
          </Puces>
        </View>
      )}
      {clients.map((c) => (
        <CaseACocher
          key={c.id}
          libelle={c.nom}
          valeur={selection.includes(c.id)}
          onChange={(v) => onChange(v ? ids.filter((id) => id === c.id || selection.includes(id)) : selection.filter((p) => p !== c.id))}
        />
      ))}
      {nomGroupe === null ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {selection.length > 1 && (
            <Action petit variante="contour" icone={Plus} libelle="Enregistrer ces clients comme groupe" onPress={() => setNomGroupe('')} />
          )}
          {mesGroupes.length > 0 && (
            <Action petit variante="fantome" icone={Trash2} libelle="Supprimer un groupe" onPress={() => setASupprimer(mesGroupes[0])} />
          )}
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Saisie
            libelle={`Nom du groupe (${selection.length} clients)`}
            placeholder="Ex. : Groupe du mardi, Running, Les ados…"
            max={40}
            valeur={nomGroupe}
            onChange={setNomGroupe}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action petit libelle="Enregistrer le groupe" desactive={!nomGroupe.trim()} onPress={enregistrer} />
            <Action petit variante="contour" libelle="Annuler" onPress={() => setNomGroupe(null)} />
          </View>
        </View>
      )}
      {erreurGroupe && <Etat erreur={erreurGroupe} />}
      {aSupprimer && (
        <View style={{ gap: 6 }}>
          <Text style={doux}>Quel groupe supprimer ? Les clients ne sont pas touchés.</Text>
          <Puces>
            {mesGroupes.map((g) => (
              <Puce key={g.id} libelle={g.nom} actif={aSupprimer.id === g.id} onPress={() => setASupprimer(g)} />
            ))}
          </Puces>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action
              petit
              variante="danger"
              libelle={`Supprimer « ${aSupprimer.nom} »`}
              onPress={async () => {
                if (await essayer(() => groupesDefi.supprimer(coachId, aSupprimer.id))) setASupprimer(null);
              }}
            />
            <Action petit variante="contour" libelle="Annuler" onPress={() => setASupprimer(null)} />
          </View>
        </View>
      )}
    </View>
  );
}

/** Clients › Défis : les défis du coach et le bouton pour en lancer un. */
export function DefisCoach({ coachId }: { coachId: string }) {
  const { donnee, erreur, recharger } = useCharger(async () => {
    const [liste, clients] = await Promise.all([defis.defisDuCoach(coachId), depot.clientsDuCoach(coachId)]);
    return {
      liste,
      clients: clients.map((c) => ({
        id: c.id,
        nom: `${c.prenom}${c.nom ? ` ${c.nom}` : ''}`,
      })),
    };
  }, `defis-coach-${coachId}`);
  const [nouveau, setNouveau] = useState(false);
  const aujourdhui = aujourdhuiParis();
  const noms = Object.fromEntries((donnee?.clients ?? []).map((c) => [c.id, c.nom]));
  const enCours = (donnee?.liste ?? []).filter((d) => etatDefi(d, aujourdhui).etat !== 'termine');
  const termines = (donnee?.liste ?? []).filter((d) => etatDefi(d, aujourdhui).etat === 'termine');

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={titreSection}>
          Défis entre clients
        </Text>
        <Text style={doux}>
          Un classement pour motiver tes clients : pas, séances, jours actifs ou eau. Les scores se remplissent tout seuls avec ce qu’ils notent déjà et leur
          montre.
        </Text>
      </View>
      {erreur && <Etat erreur={erreur} />}
      {nouveau && donnee ? (
        <NouveauDefi
          coachId={coachId}
          clients={donnee.clients}
          anciens={donnee.liste}
          onAnnuler={() => setNouveau(false)}
          onCree={() => {
            setNouveau(false);
            recharger();
          }}
        />
      ) : (
        <View style={{ alignSelf: 'flex-start' }}>
          <Action icone={Plus} libelle="Lancer un défi" desactive={!donnee} onPress={() => setNouveau(true)} />
        </View>
      )}
      {enCours.map((d) => (
        <DefiCoach key={d.id} defi={d} noms={noms} onSupprime={recharger} />
      ))}
      {donnee && !donnee.liste.length && !nouveau && <Text style={doux}>Aucun défi pour l’instant.</Text>}
      {termines.length > 0 && (
        <Repliable resume={`Défis terminés (${termines.length})`}>
          <View style={{ gap: 12 }}>
            {termines.map((d) => (
              <DefiCoach key={d.id} defi={d} noms={noms} onSupprime={recharger} />
            ))}
          </View>
        </Repliable>
      )}
    </View>
  );
}
