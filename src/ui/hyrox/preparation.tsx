// « Préparation HYROX » : catégorie du client, temps cible découpé (allure au km, temps de chaque atelier), fiches des
// 8 ateliers avec les charges de sa catégorie, dernier test HYROX et séances enchaînées minutées.
// Côté coach (onglet Tests) toujours visible ; côté client (Mes records) dès que le coach a choisi une catégorie.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { depot } from '@/data';
import { hyrox } from '@/data/hyrox';
import { dureeCourse } from '@/domain/allures';
import { vmaActuelle } from '@/domain/allures-client';
import {
  ajouterEnchaine,
  bilanEnchaine,
  CATEGORIES_HYROX,
  lireObjectif,
  nomCategorie,
  repartir,
  STATIONS_HYROX,
  tempsPropose,
  type CategorieHyrox,
  type EnchaineFait,
  type ReglagesHyrox,
} from '@/domain/hyrox';
import { dernierTestHyrox } from '@/domain/hyrox-client';
import type { TestClient } from '@/domain/tests-client';
import { ouvrirLien } from '@/lib/ouvrir-lien';
import { useCharger } from '@/lib/useCharger';

import { Bouton, ChampTexte, Puce, Puces } from '../composants';
import { arrondi, couleurs, espace, polices } from '../theme';
import { SeanceEnchainee } from './enchaine';

const dateLisible = (j: string) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

const ecrireObjectif = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:00`;

function FicheAtelier({ index, categorie, video }: { index: number; categorie?: CategorieHyrox; video?: string }) {
  const [ouvert, setOuvert] = useState(false);
  const s = STATIONS_HYROX[index];
  const charge = s.charges && categorie ? s.charges[categorie] : undefined;
  return (
    <View style={styles.atelier}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: ouvert }} onPress={() => setOuvert(!ouvert)} style={styles.atelierTete}>
        <Text style={styles.numero}>{index + 1}</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.nom}>{s.nom}</Text>
          <Text style={styles.doux}>{[s.effort, charge ?? (s.charges ? undefined : 'sans charge')].filter(Boolean).join(' · ')}</Text>
        </View>
        <Text style={styles.chevron}>{ouvert ? '−' : '+'}</Text>
      </Pressable>
      {ouvert && (
        <View style={{ gap: espace(1), paddingLeft: espace(8) }}>
          {s.charges && !categorie && (
            <Text style={styles.doux}>{`Charges : ${CATEGORIES_HYROX.map((c) => `${c.nom} ${s.charges![c.id]}`).join(' · ')}`}</Text>
          )}
          {s.consignes.map((c) => (
            <Text key={c} style={styles.consigne}>{`• ${c}`}</Text>
          ))}
          {video && (
            <Pressable accessibilityRole="link" onPress={() => ouvrirLien(video).catch(() => {})}>
              <Text style={styles.lien}>Voir la vidéo</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

export function PreparationHyrox({ clientId, tests, coach, onFaireTest }: { clientId: string; tests: TestClient[]; coach?: boolean; onFaireTest?: () => void }) {
  const charge = useCharger(() => hyrox.lire(clientId), `hyrox-${clientId}`);
  const videos = useCharger(
    () =>
      depot
        .catalogue()
        .then((liste) => Object.fromEntries(liste.filter((e) => e.videoUrl).map((e) => [e.nom, e.videoUrl!])))
        .catch(() => ({}) as Record<string, string>),
    'hyrox-videos',
  );
  const [saisie, setSaisie] = useState<string | null>(null);
  const [enchaine, setEnchaine] = useState(false);
  const [erreur, setErreur] = useState('');
  const [ouverte, setOuverte] = useState(false);

  const r: ReglagesHyrox = charge.donnee ?? { enchaines: [] };
  if (!coach && !r.categorie) return null;
  if (!charge.donnee) return null;

  const vma = vmaActuelle(tests);
  const demi = dernierTestHyrox(tests);
  const propose = tempsPropose({ vma: vma?.vma, categorie: r.categorie, demi });
  const objectif = r.objectifS ?? propose?.temps;
  const rep = objectif ? repartir(objectif, { vma: vma?.vma, demi }) : undefined;

  const enregistrer = async (nouveau: ReglagesHyrox) => {
    setErreur('');
    try {
      await hyrox.enregistrer(clientId, nouveau);
      charge.recharger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Pas pu enregistrer.');
      throw e;
    }
  };
  const objectifSaisi = saisie === null ? undefined : lireObjectif(saisie);
  const saisieValide = objectifSaisi !== undefined && objectifSaisi >= 1800 && objectifSaisi <= 14400;

  // Côté coach, la carte reste repliée tant que le client n'est pas en préparation.
  if (coach && !r.categorie && !ouverte)
    return (
      <View style={styles.carte}>
        <Text style={styles.titre}>Préparation HYROX</Text>
        <Text style={styles.doux}>Catégorie, temps cible découpé par km et par atelier, fiches des 8 ateliers, test et séances enchaînées minutées.</Text>
        <View style={{ flexDirection: 'row' }}>
          <Bouton variante="discret" libelle="Préparer une course HYROX" onPress={() => setOuverte(true)} />
        </View>
      </View>
    );

  return (
    <View style={styles.carte} accessibilityLabel="Préparation HYROX">
      <Text style={styles.titre}>{coach ? 'Préparation HYROX' : 'Ma préparation HYROX'}</Text>

      <Text style={styles.sous}>Catégorie</Text>
      <Puces>
        {CATEGORIES_HYROX.map((c) => (
          <Puce key={c.id} libelle={c.nom} actif={r.categorie === c.id} onPress={() => enregistrer({ ...r, categorie: c.id }).catch(() => {})} />
        ))}
      </Puces>
      {r.categorie && <Text style={styles.doux}>{CATEGORIES_HYROX.find((c) => c.id === r.categorie)!.aide}.</Text>}

      <Text style={styles.sous}>Temps cible</Text>
      {saisie === null ? (
        <View style={styles.objectif}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.grand}>{objectif ? dureeCourse(objectif) : '—'}</Text>
            <Text style={styles.doux}>
              {r.objectifS ? 'Objectif choisi' : propose ? `Proposé ${propose.source}` : 'Fais un test de VMA ou le test HYROX pour avoir une proposition.'}
            </Text>
          </View>
          <Bouton variante="discret" libelle={objectif ? 'Changer' : 'Choisir'} onPress={() => setSaisie(objectif ? ecrireObjectif(objectif) : '1:30:00')} />
        </View>
      ) : (
        <View style={{ gap: espace(2) }}>
          <ChampTexte libelle="Temps visé (h:mm:ss, ou en minutes)" valeur={saisie} onChange={setSaisie} placeholder="1:30:00" erreur={saisie && !saisieValide ? 'Entre 30 min et 4 h, par exemple 1:25:00.' : undefined} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) }}>
            <Bouton
              libelle="Enregistrer"
              desactive={!saisieValide}
              onPress={() =>
                enregistrer({ ...r, objectifS: objectifSaisi })
                  .then(() => setSaisie(null))
                  .catch(() => {})
              }
            />
            {r.objectifS !== undefined && propose && (
              <Bouton variante="discret" libelle={`Reprendre la proposition (${dureeCourse(propose.temps)})`} onPress={() => enregistrer({ ...r, objectifS: undefined }).then(() => setSaisie(null)).catch(() => {})} />
            )}
            <Bouton variante="discret" libelle="Annuler" onPress={() => setSaisie(null)} />
          </View>
        </View>
      )}

      {rep && (
        <View style={{ gap: espace(2) }}>
          <View style={styles.tuiles}>
            <View style={styles.tuile}>
              <Text style={styles.doux}>Allure de course</Text>
              <Text style={styles.moyen}>{rep.allure}</Text>
              <Text style={styles.doux}>{rep.pctVma ? `${rep.pctVma} % de la VMA` : '8 × 1 km'}</Text>
            </View>
            <View style={styles.tuile}>
              <Text style={styles.doux}>Course</Text>
              <Text style={styles.moyen}>{dureeCourse(rep.courseS)}</Text>
              <Text style={styles.doux}>8 km</Text>
            </View>
            <View style={styles.tuile}>
              <Text style={styles.doux}>Transitions</Text>
              <Text style={styles.moyen}>{dureeCourse(rep.roxzoneS)}</Text>
              <Text style={styles.doux}>Roxzone</Text>
            </View>
          </View>
          {rep.avis && <Text style={styles.consigne}>{rep.avis}</Text>}
          <View style={styles.tableau}>
            {rep.stations.map((s) => (
              <View key={s.id} style={styles.ligneTableau}>
                <Text style={styles.cellule}>{s.nom}</Text>
                <Text style={styles.temps}>{s.texte}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.note}>
            {demi
              ? 'Temps par atelier répartis selon le dernier test HYROX.'
              : 'Temps par atelier répartis selon des repères d’amateurs : le test HYROX les adapte au client.'}{' '}
            Des repères d’entraîneur, pas des promesses.
          </Text>
        </View>
      )}

      <Text style={styles.sous}>Test HYROX</Text>
      {demi ? (
        <Text style={styles.consigne}>{`Dernier test le ${dateLisible(demi.date)} : ${dureeCourse(demi.totalS)} pour la demi-simulation.`}</Text>
      ) : (
        <Text style={styles.doux}>Une demi-course guidée (8 × 500 m et une moitié de chaque atelier) donne son temps sur chaque atelier.</Text>
      )}
      {coach && onFaireTest && (
        <View style={{ flexDirection: 'row' }}>
          <Bouton variante="discret" libelle={demi ? 'Refaire le test HYROX' : 'Faire le test HYROX'} onPress={onFaireTest} />
        </View>
      )}

      <Text style={styles.sous}>{`Les 8 ateliers${r.categorie ? ` · ${nomCategorie(r.categorie)}` : ''}`}</Text>
      <View style={{ gap: espace(1) }}>
        {STATIONS_HYROX.map((s, i) => (
          <FicheAtelier key={s.id} index={i} categorie={r.categorie} video={videos.donnee?.[s.exercice]} />
        ))}
      </View>

      <Text style={styles.sous}>Séances enchaînées</Text>
      <Text style={styles.doux}>Course puis atelier, plusieurs tours : un appui passe au segment suivant, chaque temps est comparé au temps cible.</Text>
      <View style={{ flexDirection: 'row' }}>
        <Bouton libelle="Lancer une séance enchaînée" onPress={() => setEnchaine(true)} />
      </View>
      {r.enchaines.map((e, i) => {
        const b = bilanEnchaine(e);
        return (
          <View key={`${e.date}-${i}`} style={styles.ligneTableau}>
            <Text style={styles.cellule}>{`${dateLisible(e.date)} · ${e.config.stations.length} × ${e.config.courseM} m`}</Text>
            <Text style={styles.temps}>{`${dureeCourse(b.totalS)} · ${b.allure}`}</Text>
          </View>
        );
      })}
      {erreur ? <Text style={[styles.doux, { color: couleurs.rouge }]}>{erreur}</Text> : null}

      <SeanceEnchainee
        visible={enchaine}
        repartition={rep}
        onFermer={() => setEnchaine(false)}
        onEnregistrer={(e: EnchaineFait) => enregistrer({ ...r, enchaines: ajouterEnchaine(r.enchaines, e) })}
      />
    </View>
  );
}

/** Côté client : sa préparation, si le coach l'a lancée. */
export function MaPreparationHyrox({ clientId }: { clientId: string }) {
  const tests = useCharger(() => depot.testsClient(clientId), `mes-allures-${clientId}`);
  if (!tests.donnee) return null;
  return <PreparationHyrox clientId={clientId} tests={tests.donnee} />;
}

const styles = StyleSheet.create({
  carte: { borderRadius: arrondi.carte, padding: espace(4), gap: espace(2), backgroundColor: couleurs.blanc, borderWidth: 1, borderColor: couleurs.bordure },
  titre: { fontFamily: polices.texteGras, fontSize: 15, letterSpacing: 0.5, color: couleurs.texte, textTransform: 'uppercase' },
  sous: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.texte, marginTop: espace(2) },
  doux: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux },
  consigne: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texte },
  note: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux, fontStyle: 'italic' },
  objectif: { flexDirection: 'row', alignItems: 'center', gap: espace(2) },
  grand: { fontFamily: polices.texteGras, fontSize: 26, color: couleurs.texte, fontVariant: ['tabular-nums'] },
  moyen: { fontFamily: polices.texteGras, fontSize: 18, color: couleurs.texte, fontVariant: ['tabular-nums'] },
  tuiles: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) },
  tuile: { flexGrow: 1, flexBasis: 110, borderRadius: 10, padding: espace(2), backgroundColor: 'rgba(237,239,242,0.6)', gap: 2 },
  tableau: { borderRadius: 10, borderWidth: 1, borderColor: couleurs.bordure, overflow: 'hidden' },
  ligneTableau: { flexDirection: 'row', alignItems: 'center', gap: espace(2), paddingHorizontal: espace(3), paddingVertical: espace(2), borderBottomWidth: 1, borderColor: couleurs.discret },
  cellule: { flex: 1, minWidth: 0, fontFamily: polices.texte, fontSize: 14, color: couleurs.texte },
  temps: { fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte, fontVariant: ['tabular-nums'] },
  atelier: { borderRadius: 10, borderWidth: 1, borderColor: couleurs.bordure, padding: espace(2), gap: espace(2) },
  atelierTete: { flexDirection: 'row', alignItems: 'center', gap: espace(2) },
  numero: { width: 24, height: 24, borderRadius: 12, textAlign: 'center', lineHeight: 24, overflow: 'hidden', backgroundColor: couleurs.noir, color: couleurs.blanc, fontFamily: polices.texteGras, fontSize: 13 },
  nom: { fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte },
  chevron: { fontFamily: polices.texteGras, fontSize: 20, color: couleurs.texteDoux, paddingHorizontal: espace(2) },
  lien: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.rouge, textDecorationLine: 'underline' },
});
