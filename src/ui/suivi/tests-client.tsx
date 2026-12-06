// Onglet « Tests » de la fiche d'un client : tests golf et mesures vidéo, datés, hors Booster.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { depot } from '@/data';
import { jourLocal } from '@/domain/crm';
import { alimentation } from '@/data/alimentation';
import { age } from '@/domain/alimentation';
import { exercicesAvant, golfAvant, mesureAvant, postureAvant, protocoleAvant, resumeTest, testClientVide, testVide, type TestClient } from '@/domain/tests-client';
import { protocole, resultatLisible, resultatPrincipal, type PassageTest, type ProfilTest } from '@/domain/tests-physiques';
import { CATEGORIES_EXERCICE } from '@/domain/exercices-test';
import { nouvelId } from '@/lib/identifiant';
import { useCharger } from '@/lib/useCharger';

import { Bouton, Carte, Chargement, Erreur, Texte } from '../composants';
import { ExercicesTest } from '../crm/exercices-test';
import { MesuresVideoTest } from '../crm/mesures-video-test';
import { Grille, Cellule, Saisie } from '../crm/dossier';
import { TestsGolf } from '../crm/tests-golf';
import { ChampDate } from '../date-heure';
import { BilanPosturalSection } from './bilan-postural';
import { CatalogueTests } from '../tests-physiques/catalogue';
import { FicheTest } from '../tests-physiques/fiche';
import { ResultatsTestsPhysiques } from '../tests-physiques/historique';
import { AlluresCourse } from '../tests-physiques/allures';
import { SuiviCourse } from '../tests-physiques/suivi-course';
import { PreparationHyrox } from '../hyrox/preparation';
import { arrondi, couleurs, espace, polices } from '../theme';

const dateLisible = (jour: string) => new Date(`${jour}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Ce que le profil du client apporte aux calculs : sexe, âge, poids, taille. */
async function profilTest(clientId: string): Promise<ProfilTest> {
  const p = await alimentation.profil(clientId).catch(() => null);
  return {
    sexe: p?.sexe,
    age: p?.naissance ? age(p.naissance, jourLocal(new Date())) : undefined,
    poids: p?.poidsKg,
    taille: p?.tailleCm,
  };
}

/** « Faire un test » depuis l'accueil du coach : la fiche du client s'ouvre directement sur le catalogue. */
let catalogueDemande = false;
export const ouvrirCatalogueTests = () => {
  catalogueDemande = true;
};
const prendreDemande = () => {
  const d = catalogueDemande;
  catalogueDemande = false;
  return d;
};

type Vue = { quoi: 'liste' } | { quoi: 'catalogue' } | { quoi: 'fiche'; id: string };

export function TestsClient({ clientId, prenom, ouvrirNouveau }: { clientId: string; prenom?: string; ouvrirNouveau?: boolean }) {
  const charge = useCharger(() => depot.testsClient(clientId), `tests-client-${clientId}`);
  const profil = useCharger(() => profilTest(clientId), `tests-client-profil-${clientId}`);
  const [edite, setEdite] = useState<TestClient | null>(null);
  const [vue, setVue] = useState<Vue>(() => (prendreDemande() || ouvrirNouveau ? { quoi: 'catalogue' } : { quoi: 'liste' }));
  if (charge.erreur) return <Erreur message={charge.erreur} onReessayer={charge.recharger} />;
  if (!charge.donnee) return <Chargement />;
  const tests = charge.donnee;
  const aujourdhui = jourLocal(new Date());

  if (edite)
    return (
      <EditeurTest
        test={edite}
        tests={tests}
        existant={tests.some((t) => t.id === edite.id)}
        prenom={prenom}
        onFermer={() => {
          setEdite(null);
          setVue({ quoi: 'liste' });
          charge.recharger();
        }}
      />
    );

  if (vue.quoi === 'fiche') {
    const t = protocole(vue.id);
    if (!t) return null;
    // Un test physique s'ajoute au test du jour s'il existe, sinon en crée un.
    const enregistrer = async (p: PassageTest) => {
      const duJour = tests.find((x) => x.date === aujourdhui) ?? testVide(nouvelId(), clientId, aujourdhui);
      await depot.enregistrerTestClient({ ...duJour, protocoles: [...(duJour.protocoles ?? []), p] });
      setVue({ quoi: 'liste' });
      charge.recharger();
    };
    return (
      <View style={{ marginTop: espace(4) }}>
        <FicheTest
          key={t.id}
          protocole={t}
          profil={profil.donnee ?? {}}
          precedent={protocoleAvant(tests, { id: '', date: aujourdhui }, t.id)}
          prenom={prenom}
          onEnregistrer={enregistrer}
          onRetour={() => setVue({ quoi: 'catalogue' })}
        />
      </View>
    );
  }

  if (vue.quoi === 'catalogue')
    return (
      <View style={{ gap: espace(4), marginTop: espace(4) }}>
        <Bouton variante="discret" libelle="← Retour aux tests" onPress={() => setVue({ quoi: 'liste' })} />
        <Pressable accessibilityRole="button" onPress={() => setEdite(testVide(nouvelId(), clientId, aujourdhui))} style={({ pressed }) => [styles.bilan, pressed && { opacity: 0.9 }]}>
          <Text style={styles.bilanTitre}>Bilan complet</Text>
          <Text style={styles.bilanTexte}>Exercices testés, bilan postural en photos, tests golf et angles mesurés en vidéo.</Text>
        </Pressable>
        <CatalogueTests faits={new Set(tests.flatMap((t) => (t.protocoles ?? []).map((p) => p.protocole)))} onChoisir={(t) => setVue({ quoi: 'fiche', id: t.id })} />
      </View>
    );

  return (
    <View style={{ gap: espace(4), marginTop: espace(4) }}>
      <Texte doux>
        {`Plus de 100 tests physiques décrits pas à pas (cardio, force, souplesse, équilibre…), le bilan complet et les tests golf${prenom ? ` de ${prenom}` : ''}. Chaque résultat montre le progrès depuis la dernière fois.`}
      </Texte>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) }}>
        <Bouton libelle="Faire un test" onPress={() => setVue({ quoi: 'catalogue' })} />
        <Bouton variante="discret" libelle="Bilan complet" onPress={() => setEdite(testVide(nouvelId(), clientId, aujourdhui))} />
      </View>
      <ResultatsTestsPhysiques tests={tests} onRefaire={(id) => setVue({ quoi: 'fiche', id })} />
      <AlluresCourse coach tests={tests} onFaireTest={() => setVue({ quoi: 'catalogue' })} />
      <SuiviCourse coach clientId={clientId} tests={tests} onTestAjoute={charge.recharger} />
      <PreparationHyrox coach clientId={clientId} tests={tests} onFaireTest={() => setVue({ quoi: 'fiche', id: 'hyrox-demi' })} />
      {tests.length === 0 && <Texte doux>Aucun test pour l’instant.</Texte>}
      {tests.length > 0 && <Text style={styles.section}>Historique</Text>}
      {tests.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" onPress={() => setEdite(t)}>
          <Carte style={{ gap: espace(1) }}>
            <Text style={styles.date}>{dateLisible(t.date)}</Text>
            <Text style={styles.resume}>{resumeTest(t)}</Text>
          </Carte>
        </Pressable>
      ))}
    </View>
  );
}

function EditeurTest({ test, tests, existant, prenom, onFermer }: { test: TestClient; tests: TestClient[]; existant: boolean; prenom?: string; onFermer: () => void }) {
  const [t, setT] = useState(test);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const precedent = golfAvant(tests, t);
  const avantPosture = postureAvant(tests, t);
  const avantExercices = exercicesAvant(tests, t);
  const avant = avantExercices?.exercices ? { date: dateLisible(avantExercices.date), exercices: avantExercices.exercices } : undefined;
  const maj = (patch: Partial<TestClient>) => setT((x) => ({ ...x, ...patch }));

  const agir = async (action: () => Promise<void>) => {
    setOccupe(true);
    setErreur(undefined);
    try {
      await action();
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement non confirmé');
      setOccupe(false);
    }
  };

  return (
    <View style={{ gap: espace(4), marginTop: espace(4) }}>
      <Grille>
        <Cellule>
          <ChampDate libelle="Date du test" jour={t.date} onChange={(date) => maj({ date })} />
        </Cellule>
        {!!t.protocoles?.length && (
          <Cellule pleine>
            <Text style={styles.section}>Tests physiques du jour</Text>
            {t.protocoles.map((p, i) => {
              const r = resultatPrincipal(p);
              return (
                <View key={`${p.protocole}-${i}`} style={styles.passage}>
                  <Text style={[styles.resume, { flex: 1, color: couleurs.texte }]}>
                    {protocole(p.protocole)?.nom ?? 'Test'}
                    {r ? ` : ${resultatLisible(r)}` : ''}
                  </Text>
                  <Bouton variante="discret" libelle="Retirer" onPress={() => maj({ protocoles: t.protocoles!.filter((_, j) => j !== i) })} />
                </View>
              );
            })}
          </Cellule>
        )}
        <Cellule pleine>
          <Text style={styles.section}>Exercices testés</Text>
          <Text style={styles.resume}>Choisis un ou plusieurs exercices par catégorie, et la façon de les mesurer selon le profil.</Text>
        </Cellule>
        {CATEGORIES_EXERCICE.map((c) => (
          <Cellule key={c.id} pleine>
            <ExercicesTest categorie={c.id} titre={c.libelle} exercices={t.exercices} avant={avant} onChange={(exercices) => maj({ exercices })} />
          </Cellule>
        ))}
        <Cellule pleine>
          <BilanPosturalSection
            bilan={t.posture}
            avant={avantPosture?.posture}
            dateAvant={avantPosture ? dateLisible(avantPosture.date) : undefined}
            clientId={t.clientId}
            prenom={prenom}
            onChange={(posture) => maj({ posture })}
          />
        </Cellule>
        {(['mobilite', 'posture'] as const).map((f) => (
          <Cellule key={f} pleine>
            <MesuresVideoTest
              test={f}
              libelle={f === 'mobilite' ? 'Mobilité' : 'Posture'}
              mesures={t.mesures[f] ?? []}
              onChange={(m) => maj({ mesures: { ...t.mesures, [f]: m } })}
              avant={(libelle) => mesureAvant(tests, t, f, libelle)}
            />
          </Cellule>
        ))}
        <TestsGolf
          golf={t.golf}
          precedent={precedent?.golf ? { date: `${precedent.date}T12:00:00`, golf: precedent.golf } : undefined}
          onChange={(golf) => maj({ golf })}
        />
        <Cellule pleine>
          <Saisie libelle="Notes" long dictee valeur={t.notes ?? ''} onChange={(notes) => maj({ notes })} />
        </Cellule>
      </Grille>
      {!!erreur && <Text style={styles.erreur}>{erreur}</Text>}
      <View style={styles.pied}>
        <Bouton
          libelle="Enregistrer le test"
          chargement={occupe}
          desactive={occupe || testClientVide(t) || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)}
          onPress={() => agir(() => depot.enregistrerTestClient(t))}
        />
        <Bouton variante="discret" libelle="Annuler" onPress={onFermer} desactive={occupe} />
        {existant && <Bouton variante="discret" libelle="Supprimer ce test" onPress={() => agir(() => depot.supprimerTestClient(t.id))} desactive={occupe} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: polices.texteGras, fontSize: 13, letterSpacing: 0.5, color: couleurs.texte, textTransform: 'uppercase' },
  date: { fontFamily: polices.texteGras, fontSize: 15, color: couleurs.texte },
  resume: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux },
  erreur: { fontFamily: polices.texte, fontSize: 13, color: couleurs.rouge },
  pied: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) },
  passage: { flexDirection: 'row', alignItems: 'center', gap: espace(2), marginTop: espace(1) },
  bilan: { borderRadius: arrondi.carte, padding: espace(4), gap: espace(1), backgroundColor: couleurs.noir, backgroundImage: 'linear-gradient(135deg, #111216 0%, #3A3E49 100%)' },
  bilanTitre: { fontFamily: polices.titre, fontSize: 26, color: couleurs.blanc },
  bilanTexte: { fontFamily: polices.texte, fontSize: 14, color: 'rgba(255,255,255,0.85)' },
});
