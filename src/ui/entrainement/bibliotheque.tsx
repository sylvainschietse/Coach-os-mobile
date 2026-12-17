// AirtableLibrary.tsx d'origine (C09) : « Mes programmes et séances », recherche, thèmes, filtres (collection, sport,
// niveau, objectif, lieu, durée, séances par semaine), cartes à badges rangées par thème comme les newsletters,
// sélection pour supprimer (50 au plus) et corbeille.
import { ChevronRight, MoreHorizontal, Share2, SlidersHorizontal } from '@/ui/icones';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { entrainement } from '@/data/entrainement';
import { codeModele, collectionDe, COLLECTIONS, correspondRecherche, NIVEAUX, sourceEntrainement, titreClient } from '@/domain/entrainement';
import type { ElementCorbeille, ModeleResume } from '@/domain/entrainement-etat';
import { classerProgramme, parTheme, sportsPresents, type CleTheme, type ThemeProgramme } from '@/domain/themes-programmes';
import { roleWeb } from '@/lib/role-web';
import { useCharger } from '@/lib/useCharger';

import { TitreDisplay } from '../coque';
import { Puce as PuceChoix, Puces } from '../composants';
import { Choix, Recherche } from '../crm/dossier';
import { couleurs, polices } from '../theme';
import { Action, CaseSelection, Confirmation, Ligne, PhotoProgramme, Puce, ts } from './commun';
import { Corbeille, SuppressionEntrainement } from './corbeille';
import { CreationEntrainement } from './creation';
import { SeancesLibresClients } from './seances-libres';

const TOUS = '';

function Filtre({ libelle, valeur, options, onChange }: { libelle: string; valeur: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 200, minWidth: 0 }}>
      <Choix libelle={libelle} sansLibelle choix={options} valeur={valeur || undefined} vide={`${libelle} : tous`} onChange={(v) => onChange(v ?? TOUS)} />
    </View>
  );
}

export function Bibliotheque({ coachId, onOuvrir }: { coachId: string; onOuvrir: (id: string) => void }) {
  const { width } = useWindowDimensions();
  const { donnee, erreur, recharger } = useCharger(() => entrainement.bibliotheque(coachId), `bibliotheque-${coachId}`);
  const [creation, setCreation] = useState<'programme' | 'seance'>();
  const [libres, setLibres] = useState(false);
  // Filtres et actions rares rangés : les programmes arrivent tout de suite (audit design, point 4).
  const [filtres, setFiltres] = useState(false);
  const [plus, setPlus] = useState(false);
  const [selection, setSelection] = useState(false);
  const [choisis, setChoisis] = useState<string[]>([]);
  const [suppression, setSuppression] = useState<ElementCorbeille[]>();
  const [message, setMessage] = useState('');
  const [q, setQ] = useState('');
  const [collection, setCollection] = useState(TOUS);
  const [niveau, setNiveau] = useState(TOUS);
  const [objectif, setObjectif] = useState(TOUS);
  const [frequence, setFrequence] = useState(TOUS);
  const [sport, setSport] = useState(TOUS);
  const [lieu, setLieu] = useState(TOUS);
  const [duree, setDuree] = useState(TOUS);
  const [theme, setTheme] = useState<CleTheme>();

  const options = (k: 'niveau' | 'objectif' | 'seancesParSemaine' | 'environnement' | 'dureeSemaines') => {
    const vals = [...new Set((donnee ?? []).map((p) => String(p[k] ?? '')).filter((v) => v && v !== '0'))];
    return k === 'niveau' ? NIVEAUX.filter((n) => vals.includes(n)) : k === 'seancesParSemaine' || k === 'dureeSemaines' ? vals.sort((a, b) => +a - +b) : vals.sort();
  };
  // Tous les filtres sauf le thème : les puces de thème montrent combien chaque thème garde de programmes.
  const filtree = useMemo(
    () =>
      (donnee ?? []).filter(
        (p) =>
          (!collection || collectionDe(p.titre) === collection) &&
          (!sport || classerProgramme(p).sport === sport) &&
          (!niveau || p.niveau === niveau) &&
          (!objectif || p.objectif === objectif) &&
          (!lieu || p.environnement === lieu) &&
          (!duree || String(p.dureeSemaines ?? '') === duree) &&
          (!frequence || String(p.seancesParSemaine ?? '') === frequence) &&
          correspondRecherche(p.titre, q),
      ),
    [donnee, q, collection, sport, niveau, objectif, lieu, duree, frequence],
  );
  const groupesTous = useMemo(() => parTheme(filtree), [filtree]);
  const groupes = theme ? groupesTous.filter((g) => g.theme.cle === theme) : groupesTous;
  const liste = groupes.flatMap((g) => g.programmes);
  const deuxColonnes = width >= 768;
  // Plusieurs thèmes à l'écran : une rangée qui défile par thème. Un seul : la grille habituelle.
  const enRangees = groupes.length > 1;
  const largeurCarte = Math.min(340, width - 72);
  const actifs = [collection, sport, niveau, objectif, lieu, duree, frequence].filter(Boolean).length;
  const effacer = () => [setCollection, setSport, setNiveau, setObjectif, setLieu, setDuree, setFrequence].forEach((f) => f(TOUS));
  const [toutPartager, setToutPartager] = useState<boolean>();
  const partageables = (donnee ?? []).filter((p) => !p.copieAuteur);
  const nbPartages = partageables.filter((p) => p.partage).length;

  return (
    <View>
      <TitreDisplay taille={30}>Mes programmes et séances</TitreDisplay>
      <Ligne style={{ marginTop: 12 }}>
        <Action libelle="Créer un programme" onPress={() => setCreation('programme')} />
        <Action libelle="Créer une séance seule" variante="contour" onPress={() => setCreation('seance')} />
        <Action variante="fantome" icone={MoreHorizontal} libelle={plus || selection || libres ? 'Moins d’actions' : 'Plus d’actions'} onPress={() => setPlus(!plus)} />
      </Ligne>
      {(plus || selection || libres) && (
        <Ligne style={{ marginTop: 8 }}>
          <Action petit libelle={libres ? 'Fermer les séances libres des clients' : 'Séances libres des clients'} variante="contour" onPress={() => setLibres(!libres)} />
          <Action
            petit
            variante="contour"
            libelle={selection ? 'Fin de sélection' : 'Sélectionner pour supprimer'}
            onPress={() => {
              setSelection(!selection);
              setChoisis([]);
            }}
          />
        </Ligne>
      )}
      {libres && (
        <View style={{ marginTop: 16 }}>
          <SeancesLibresClients
            coachId={coachId}
            onOuvrirModele={(id) => {
              recharger();
              onOuvrir(id);
            }}
          />
        </View>
      )}
      {selection && (
        <Ligne style={{ marginTop: 12 }}>
          <>
            <Action petit variante="fantome" libelle="Sélectionner les éléments affichés (max. 50)" onPress={() => setChoisis(liste.slice(0, 50).map((p) => p.id))} />
            <Action
              petit
              variante="danger"
              libelle={`Supprimer (${choisis.length})`}
              desactive={!choisis.length}
              onPress={() => setSuppression((donnee ?? []).filter((p) => choisis.includes(p.id)).map((p) => ({ kind: 'programme', id: p.id, nom: p.titre })))}
            />
          </>
        </Ligne>
      )}
      {donnee && partageables.length > 0 && (
        <View style={[ts.carte, { marginTop: 12, gap: 8, padding: 14 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Share2 size={16} color={couleurs.texte} />
            <Text style={[ts.titreChamp, { flex: 1 }]}>Partage avec les autres coachs</Text>
          </View>
          <Text style={ts.doux}>
            {nbPartages === 0
              ? 'Tous tes programmes sont privés : toi seul les vois.'
              : `${nbPartages} programme${nbPartages > 1 ? 's' : ''} sur ${partageables.length} visible${nbPartages > 1 ? 's' : ''} des autres coachs, en lecture seule. Ils peuvent en copier un chez eux ; ton original ne change jamais.`}{' '}
            Tu choisis aussi programme par programme, depuis sa fiche.
          </Text>
          <Ligne style={{ gap: 8 }}>
            <Action petit variante="contour" libelle="Tout partager" desactive={nbPartages === partageables.length} onPress={() => setToutPartager(true)} />
            <Action petit variante="contour" libelle="Tout garder pour moi" desactive={nbPartages === 0} onPress={() => setToutPartager(false)} />
          </Ligne>
        </View>
      )}
      {toutPartager !== undefined && (
        <Confirmation
          titre={toutPartager ? 'Partager tous tes programmes ?' : 'Garder tous tes programmes pour toi ?'}
          texte={
            toutPartager
              ? 'Les autres coachs de l’appli pourront les consulter et en copier un chez eux. Tes originaux restent à toi : personne d’autre ne peut les modifier. Les programmes de tes clients ne sont jamais partagés.'
              : 'Plus aucun de tes programmes ne sera visible des autres coachs. Les copies qu’ils ont déjà faites restent chez eux.'
          }
          action={toutPartager ? 'Tout partager' : 'Tout garder pour moi'}
          onFermer={() => setToutPartager(undefined)}
          onConfirmer={async () => {
            const n = await entrainement.partagerTout(coachId, toutPartager);
            setMessage(toutPartager ? `${n} programme(s) partagé(s) avec les autres coachs.` : `${n} programme(s) repassé(s) en privé.`);
            recharger();
          }}
        />
      )}
      {message ? (
        <Text {...roleWeb('status')} style={[ts.doux, { color: couleurs.vert, marginTop: 8 }]}>
          {message}
        </Text>
      ) : null}
      <Text style={[ts.doux, { marginTop: 4, fontSize: 14 }]}>
        Modèles et créations libres · {donnee ? `${liste.length} / ${donnee.length} modèles` : 'chargement…'}
      </Text>

      <View style={{ marginTop: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <View style={{ flexGrow: 1, flexBasis: 180, minWidth: 0, flexDirection: 'row' }}>
          <Recherche valeur={q} onChange={setQ} libelle="Rechercher un programme" placeholder="Rechercher un programme…" />
        </View>
        <Action
          variante="contour"
          icone={SlidersHorizontal}
          libelle={actifs ? `Filtrer (${actifs})` : 'Filtrer'}
          onPress={() => setFiltres(!filtres)}
        />
      </View>
      {filtres && (
        <View style={{ marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Filtre libelle="Sport" valeur={sport} options={sportsPresents(donnee ?? [])} onChange={setSport} />
          <Filtre libelle="Niveau" valeur={niveau} options={options('niveau')} onChange={setNiveau} />
          <Filtre libelle="Objectif" valeur={objectif} options={options('objectif')} onChange={setObjectif} />
          <Filtre libelle="Lieu" valeur={lieu} options={options('environnement')} onChange={setLieu} />
          <Filtre libelle="Durée (sem.)" valeur={duree} options={options('dureeSemaines')} onChange={setDuree} />
          <Filtre libelle="Séances/sem." valeur={frequence} options={options('seancesParSemaine')} onChange={setFrequence} />
          <Filtre libelle="Collection" valeur={collection} options={COLLECTIONS} onChange={setCollection} />
          {actifs > 0 && <Action petit variante="fantome" libelle="Effacer les filtres" onPress={effacer} />}
        </View>
      )}
      {donnee && groupesTous.length > 1 && (
        <View style={{ marginTop: 12 }}>
          <Puces>
            <PuceChoix libelle={`Tous les thèmes · ${filtree.length}`} actif={!theme} onPress={() => setTheme(undefined)} />
            {groupesTous.map((g) => (
              <PuceChoix
                key={g.theme.cle}
                libelle={`${g.theme.nom} · ${g.programmes.length}`}
                actif={theme === g.theme.cle}
                onPress={() => setTheme(theme === g.theme.cle ? undefined : g.theme.cle)}
              />
            ))}
          </Puces>
        </View>
      )}

      {erreur && (
        <Text accessibilityRole="alert" style={[ts.erreur, { marginTop: 20, borderWidth: 1, borderColor: 'rgba(195,24,30,0.4)', borderRadius: 12, padding: 16, fontSize: 14 }]}>
          {erreur}
        </Text>
      )}
      <View style={{ marginTop: 20, gap: 28 }}>
        {!donnee && !erreur && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ height: 128, borderRadius: 12, backgroundColor: couleurs.discret, flexBasis: deuxColonnes ? '48%' : '100%', flexGrow: 1 }} />
            ))}
          </View>
        )}
        {donnee && liste.length === 0 && <Text style={[ts.doux, { fontSize: 14 }]}>Aucun modèle ne correspond aux filtres.</Text>}
        {groupes.map((g) => {
          const carte = (p: ModeleResume) => (
            <CarteModele
              key={p.id}
              p={p}
              demi={deuxColonnes}
              largeur={enRangees ? largeurCarte : undefined}
              selection={selection}
              choisi={choisis.includes(p.id)}
              plein={choisis.length >= 50}
              onChoisir={(v) => setChoisis((c) => (v ? [...c, p.id] : c.filter((id) => id !== p.id)))}
              onOuvrir={() => onOuvrir(p.id)}
            />
          );
          return (
            <View key={g.theme.cle} style={{ gap: 12 }}>
              <EnTeteTheme t={g.theme} nombre={g.programmes.length} />
              {enRangees ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
                  {g.programmes.map(carte)}
                </ScrollView>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{g.programmes.map(carte)}</View>
              )}
            </View>
          );
        })}
      </View>
      <Corbeille
        coachId={coachId}
        onRestaure={() => {
          recharger();
          setChoisis([]);
        }}
      />

      {suppression && (
        <SuppressionEntrainement
          items={suppression}
          onFermer={() => setSuppression(undefined)}
          onSupprime={() => {
            setMessage('Sélection déplacée dans la corbeille.');
            setChoisis([]);
            setSelection(false);
            recharger();
          }}
        />
      )}
      {creation && (
        <CreationEntrainement
          coachId={coachId}
          action={creation}
          onFermer={() => setCreation(undefined)}
          onEnregistre={(r) => {
            recharger();
            onOuvrir(r.programmeId);
          }}
        />
      )}
    </View>
  );
}

/** En-tête d'un thème, comme celui des catégories de newsletters : filet de couleur, nom, accroche, nombre. */
function EnTeteTheme({ t, nombre }: { t: ThemeProgramme; nombre: number }) {
  return (
    <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: t.couleur }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: polices.texteGras, fontSize: 18, color: couleurs.texte }}>{t.nom}</Text>
        <Text style={[ts.doux, { fontSize: 13 }]}>{t.accroche}</Text>
      </View>
      <Text style={{ fontFamily: polices.texteGras, fontSize: 15, color: t.couleur }}>{nombre}</Text>
    </View>
  );
}

function CarteModele({
  p,
  demi,
  largeur,
  selection,
  choisi,
  plein,
  onChoisir,
  onOuvrir,
}: {
  p: ModeleResume;
  demi: boolean;
  /** Largeur fixe, dans une rangée qui défile ; sinon la carte remplit sa colonne. */
  largeur?: number;
  selection: boolean;
  choisi: boolean;
  plein: boolean;
  onChoisir: (v: boolean) => void;
  onOuvrir: () => void;
}) {
  const source = sourceEntrainement(p.titre);
  const sport = classerProgramme(p).sport;
  return (
    <View style={largeur ? { width: largeur } : { flexBasis: demi ? '48%' : '100%', flexGrow: 1, minWidth: 0 }}>
      <Pressable
        accessibilityRole="button"
        onPress={onOuvrir}
        style={(e) => [
          ts.carte,
          { gap: 0, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
          ((e as { hovered?: boolean }).hovered || e.pressed) && { borderColor: 'rgba(195,24,30,0.4)', shadowOpacity: 0.1, shadowRadius: 8 },
        ]}
      >
        <PhotoProgramme programme={p} hauteur={200} style={{ marginBottom: 12 }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ flex: 1, fontFamily: polices.texteGras, fontSize: 16, lineHeight: 21, color: couleurs.texte, paddingRight: selection ? 32 : 0 }}>{titreClient(p.titre)}</Text>
          {!selection && <ChevronRight size={20} color={couleurs.texteDoux} />}
        </View>
        <Ligne style={{ marginTop: 12, gap: 6 }}>
          <Puce libelle={collectionDe(p.titre)} variante="secondaire" />
          {sport && sport !== 'Musculation' && sport !== 'Poids du corps' && <Puce libelle={sport} variante="secondaire" />}
          {p.objectif && <Puce libelle={p.objectif} variante="accent" />}
          {p.niveau && <Puce libelle={p.niveau} />}
          {!!p.seancesParSemaine && <Puce libelle={`${p.seancesParSemaine}×/sem.`} />}
          {!!p.dureeSemaines && <Puce libelle={`${p.dureeSemaines} sem.`} />}
          {p.environnement && <Puce libelle={p.environnement} />}
          {p.partage && <Puce libelle="Partagé avec les coachs" variante="primaire" />}
          {p.copieAuteur && <Puce libelle={`D’après ${p.copieAuteur}`} variante="secondaire" />}
        </Ligne>
        {source && <Text style={[ts.doux, { marginTop: 8 }]}>{source.author} · Adaptation CoachGo</Text>}
        {codeModele(p.titre) && <Text style={[ts.doux, { marginTop: 4, fontSize: 12 }]}>Réf. {codeModele(p.titre)}</Text>}
        <Text style={[ts.doux, { marginTop: 12 }]}>
          {p.nbSeances} séance(s){p.statut ? ` · ${p.statut}` : ''}
        </Text>
      </Pressable>
      {selection && (
        <View style={{ position: 'absolute', right: 6, top: 8 }}>
          <CaseSelection nom={`Sélectionner ${p.titre}`} valeur={choisi} desactive={!choisi && plein} onChange={onChoisir} />
        </View>
      )}
    </View>
  );
}
