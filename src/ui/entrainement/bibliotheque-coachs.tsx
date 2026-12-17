// Programmes des coachs : ce que les autres coachs partagent, en lecture seule. On ouvre un aperçu (séances et
// exercices), puis « Copier dans mes programmes » crée une copie à soi, en brouillon, à adapter librement.
// L'original ne change jamais : il reste à son auteur.
import { ArrowLeft, ChevronRight, Copy } from '@/ui/icones';
import { useMemo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';

import { entrainement } from '@/data/entrainement';
import { correspondRecherche, titreClient } from '@/domain/entrainement';
import type { ApercuPartage, ProgrammePartage } from '@/domain/entrainement-etat';
import { roleWeb } from '@/lib/role-web';
import { useCharger } from '@/lib/useCharger';

import { Kicker, TitreDisplay } from '../coque';
import { Recherche, Repliable } from '../crm/dossier';
import { couleurs, polices, titreSection } from '../theme';
import { Action, Etat, Ligne, PhotoProgramme, Puce, TexteLong, ts } from './commun';

const prescription = (e: ApercuPartage['seances'][number]['exercices'][number]) =>
  e.repetitions ? `${e.series} × ${e.repetitions}` : e.dureeS ? `${e.series} × ${e.dureeS} s` : `${e.series} série${e.series > 1 ? 's' : ''}`;

export function BibliothequeCoachs({ coachId, onOuvrirCopie }: { coachId: string; onOuvrirCopie: (id: string) => void }) {
  const { width } = useWindowDimensions();
  const { donnee, erreur, recharger } = useCharger(() => entrainement.bibliothequePartagee(coachId), `bibliotheque-partagee-${coachId}`);
  const [q, setQ] = useState('');
  const [ouvert, setOuvert] = useState<ProgrammePartage>();
  const liste = useMemo(() => (donnee ?? []).filter((p) => correspondRecherche(`${p.titre} ${p.auteur}`, q)), [donnee, q]);
  const deuxColonnes = width >= 768;

  if (ouvert)
    return (
      <ApercuProgrammePartage
        coachId={coachId}
        programme={ouvert}
        onRetour={() => {
          setOuvert(undefined);
          recharger();
        }}
        onOuvrirCopie={onOuvrirCopie}
      />
    );

  return (
    <View>
      <TitreDisplay taille={30}>Programmes des coachs</TitreDisplay>
      <Text style={[ts.doux, { marginTop: 4, fontSize: 14 }]}>
        Les programmes que les autres coachs partagent. Tu les consultes ici, et tu en copies un chez toi pour l’adapter : l’original reste à son auteur.
      </Text>
      <View style={{ marginTop: 16, flexDirection: 'row' }}>
        <Recherche valeur={q} onChange={setQ} libelle="Rechercher un programme ou un coach" placeholder="Rechercher un programme ou un coach…" />
      </View>
      {erreur && (
        <Text accessibilityRole="alert" style={[ts.erreur, { marginTop: 20, borderWidth: 1, borderColor: 'rgba(195,24,30,0.4)', borderRadius: 12, padding: 16, fontSize: 14 }]}>
          {erreur}
        </Text>
      )}
      <View style={{ marginTop: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {!donnee && !erreur && [0, 1].map((i) => <View key={i} style={{ height: 128, borderRadius: 12, backgroundColor: couleurs.discret, flexBasis: deuxColonnes ? '48%' : '100%', flexGrow: 1 }} />)}
        {donnee && donnee.length === 0 && (
          <View style={[ts.carte, { borderStyle: 'dashed', flexBasis: '100%' }]}>
            <Text style={ts.titre}>Aucun programme partagé pour l’instant</Text>
            <Text style={ts.texte}>Quand un coach partagera ses programmes, ils apparaîtront ici.</Text>
          </View>
        )}
        {donnee && donnee.length > 0 && liste.length === 0 && <Text style={[ts.doux, { fontSize: 14 }]}>Aucun programme ne correspond à la recherche.</Text>}
        {liste.map((p) => (
          <View key={p.id} style={{ flexBasis: deuxColonnes ? '48%' : '100%', flexGrow: 1, minWidth: 0 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${titreClient(p.titre)}, partagé par ${p.auteur}`}
              onPress={() => setOuvert(p)}
              style={(e) => [ts.carte, { gap: 0 }, ((e as { hovered?: boolean }).hovered || e.pressed) && { borderColor: 'rgba(195,24,30,0.4)' }]}
            >
              <PhotoProgramme programme={p} hauteur={160} style={{ marginBottom: 12 }} />
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ flex: 1, fontFamily: polices.texteGras, fontSize: 16, lineHeight: 21, color: couleurs.texte }}>{titreClient(p.titre)}</Text>
                <ChevronRight size={20} color={couleurs.texteDoux} />
              </View>
              <Text style={[ts.doux, { marginTop: 4 }]}>Partagé par {p.auteur}</Text>
              <Ligne style={{ marginTop: 10, gap: 6 }}>
                {p.objectif && <Puce libelle={p.objectif} variante="accent" />}
                {p.niveau && <Puce libelle={p.niveau} />}
                {!!p.seancesParSemaine && <Puce libelle={`${p.seancesParSemaine}×/sem.`} />}
                {!!p.dureeSemaines && <Puce libelle={`${p.dureeSemaines} sem.`} />}
                {p.dejaCopie && <Puce libelle="Déjà dans mes programmes" variante="secondaire" />}
              </Ligne>
              <Text style={[ts.doux, { marginTop: 10 }]}>{p.nbSeances} séance(s)</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

function ApercuProgrammePartage({
  coachId,
  programme,
  onRetour,
  onOuvrirCopie,
}: {
  coachId: string;
  programme: ProgrammePartage;
  onRetour: () => void;
  onOuvrirCopie: (id: string) => void;
}) {
  const { donnee: a, erreur, recharger } = useCharger(() => entrainement.apercuPartage(programme.id), `apercu-partage-${programme.id}`);
  const [copie, setCopie] = useState<string>();
  const [enCours, setEnCours] = useState(false);
  const [erreurCopie, setErreurCopie] = useState('');

  async function copier() {
    setEnCours(true);
    setErreurCopie('');
    try {
      setCopie(await entrainement.copierProgrammePartage(coachId, programme.id));
    } catch (e) {
      setErreurCopie(e instanceof Error ? e.message : 'Copie impossible');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <View>
      <View style={{ alignSelf: 'flex-start', marginLeft: -8, marginBottom: 12 }}>
        <Action petit variante="fantome" icone={ArrowLeft} libelle="Retour aux programmes des coachs" onPress={onRetour} />
      </View>
      <Kicker>Programme partagé · lecture seule</Kicker>
      <TitreDisplay taille={30}>{titreClient(programme.titre)}</TitreDisplay>
      <Text style={[ts.doux, { fontSize: 14 }]}>Partagé par {programme.auteur}</Text>
      <PhotoProgramme programme={programme} hauteur={260} style={{ marginTop: 12, maxWidth: 768 }} />

      <View style={[ts.carte, { marginTop: 16, maxWidth: 768, gap: 10, borderColor: 'rgba(195,24,30,0.25)', backgroundColor: 'rgba(195,24,30,0.04)' }]}>
        <Text style={[ts.texte, { fontFamily: polices.texteGras }]}>Tu veux l’utiliser avec tes clients ?</Text>
        <Text style={ts.texte}>
          Copie-le dans tes programmes : tu obtiens ta propre version, en brouillon, que tu modifies comme tu veux. Le programme de {programme.auteur} ne change pas.
        </Text>
        {copie ? (
          <Ligne>
            <Text {...roleWeb('status')} style={[ts.texte, { color: couleurs.vert, fontFamily: polices.texteMoyen }]}>
              Copié dans tes programmes.
            </Text>
            <Action libelle="Ouvrir ma copie" onPress={() => onOuvrirCopie(copie)} />
          </Ligne>
        ) : (
          <View style={{ alignSelf: 'flex-start' }}>
            <Action
              icone={Copy}
              libelle={programme.dejaCopie ? 'Copier encore une fois' : 'Copier dans mes programmes'}
              chargement={enCours}
              desactive={!a}
              onPress={copier}
            />
          </View>
        )}
        {programme.dejaCopie && !copie && <Text style={ts.doux}>Tu as déjà une copie de ce programme dans ta bibliothèque.</Text>}
        <Etat erreur={erreurCopie} />
      </View>

      {erreur && (
        <View accessibilityRole="alert" style={[ts.carte, { marginTop: 16, borderStyle: 'dashed' }]}>
          <Text style={ts.texte}>{erreur}</Text>
          <Action libelle="Réessayer" onPress={recharger} />
        </View>
      )}
      {!a && !erreur && <View style={{ marginTop: 16, height: 160, borderRadius: 12, backgroundColor: couleurs.discret }} />}
      {a && (
        <>
          <Ligne style={{ marginTop: 16, gap: 6 }}>
            {a.objectif && <Puce libelle={a.objectif} variante="accent" />}
            {a.niveau && <Puce libelle={a.niveau} />}
            {!!a.seancesParSemaine && <Puce libelle={`${a.seancesParSemaine} séances / semaine`} />}
            {!!a.dureeSemaines && <Puce libelle={`${a.dureeSemaines} semaines`} />}
            {a.environnement && <Puce libelle={a.environnement} />}
          </Ligne>
          {(a.materiel || a.consignes) && (
            <View style={[ts.carte, { marginTop: 16, maxWidth: 768, gap: 8 }]}>
              {a.materiel && (
                <Text style={ts.texte}>
                  <Text style={{ fontFamily: polices.texteMoyen }}>Matériel : </Text>
                  {a.materiel}
                </Text>
              )}
              <TexteLong texte={a.consignes} libelle="Déroulement et consignes" />
            </View>
          )}
          <Text accessibilityRole="header" style={[titreSection, { marginTop: 24 }]}>
            Séances ({a.seances.length})
          </Text>
          <View style={{ marginTop: 12, gap: 10, maxWidth: 768 }}>
            {a.seances.map((s, i) => (
              <View key={s.id} style={[ts.carte, { gap: 6 }]}>
                <Repliable
                  ouvert={i === 0}
                  resume={
                    <Text style={[ts.texte, { fontFamily: polices.texteGras }]}>
                      {i + 1} · {titreClient(s.titre)}
                      <Text style={[ts.doux, { fontFamily: polices.texte }]}>
                        {'  '}
                        {s.exercices.length} exercice(s){s.dureeMin ? ` · ${s.dureeMin} min` : ''}
                      </Text>
                    </Text>
                  }
                >
                  <View style={{ gap: 6, paddingTop: 6 }}>
                    {s.exercices.map((e, j) => (
                      <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                        <Text style={[ts.texte, { flex: 1 }]}>{e.nom}</Text>
                        <Text style={ts.doux}>{prescription(e)}</Text>
                      </View>
                    ))}
                    {s.exercices.length === 0 && <Text style={ts.doux}>Séance sans exercice.</Text>}
                  </View>
                </Repliable>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}
