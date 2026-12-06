// Résultats des tests physiques d'un client : une carte par test, avec le dernier résultat, son niveau, le progrès
// depuis la fois d'avant ; toucher la carte ouvre la courbe et toutes les dates.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { depot } from '@/data';
import { historiqueProtocole, type TestClient } from '@/domain/tests-client';
import { useCharger } from '@/lib/useCharger';
import { familleTest, protocole, resultatLisible, resultatPrincipal, resultats, type FamilleTest, type PassageTest } from '@/domain/tests-physiques';

import { Modale } from '../crm/dossier';
import { ChevronRight } from '../icones';
import { Courbe } from '../suivi/courbe';
import { arrondi, couleurs, espace, polices } from '../theme';
import { IllustrationFamille } from './illustrations';
import { PastilleNiveau, ResultatPrincipal, ResultatsSecondaires, evolution } from './commun';

const dateLisible = (j: string) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export function ResultatsTestsPhysiques({
  tests,
  familles,
  titre = 'Tests physiques',
  vide,
  onRefaire,
}: {
  tests: TestClient[];
  familles?: FamilleTest[];
  titre?: string;
  vide?: string;
  /** Côté coach : refaire le même test depuis sa carte. */
  onRefaire?: (protocoleId: string) => void;
}) {
  const [ouvert, setOuvert] = useState<string>();
  const ids = [...new Set(tests.flatMap((t) => (t.protocoles ?? []).map((p) => p.protocole)))].filter((id) => {
    const p = protocole(id);
    return p && (!familles || familles.includes(p.famille));
  });
  const cartes = ids
    .map((id) => ({ id, h: historiqueProtocole(tests, id) }))
    .sort((a, b) => b.h[b.h.length - 1].date.localeCompare(a.h[a.h.length - 1].date));

  if (!cartes.length) return vide ? <Text style={styles.vide}>{vide}</Text> : null;

  return (
    <View style={{ gap: espace(3) }}>
      <Text style={styles.titre}>{titre}</Text>
      <View style={styles.grille}>
        {cartes.map(({ id, h }) => {
          const t = protocole(id)!;
          const f = familleTest(t.famille);
          const dernier = h[h.length - 1];
          const r = resultatPrincipal(dernier.passage);
          const avant = h[h.length - 2];
          const evo = evolution(t, r, avant ? { date: avant.date, r: resultatPrincipal(avant.passage) } : undefined);
          return (
            <Pressable key={id} accessibilityRole="button" onPress={() => setOuvert(id)} style={({ pressed }) => [styles.carte, pressed && { opacity: 0.85 }]}>
              <View style={[styles.bande, { backgroundColor: f.couleur }]} />
              <View style={{ flex: 1, gap: 4, padding: espace(3) }}>
                <Text style={[styles.famille, { color: f.couleur }]}>
                  {f.emoji} {f.libelle}
                </Text>
                <Text style={styles.nom} numberOfLines={2}>
                  {t.nom}
                </Text>
                {r && <Text style={styles.valeur}>{resultatLisible(r)}</Text>}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(2), flexWrap: 'wrap' }}>
                  {r?.niveau && <PastilleNiveau niveau={r.niveau} petite />}
                  {evo && evo.ecart !== 0 && (
                    <Text style={[styles.evo, { color: evo.mieux ? couleurs.vert : couleurs.orange }]}>
                      {evo.ecart > 0 ? '▲ +' : '▼ '}
                      {evo.ecart.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
                    </Text>
                  )}
                </View>
                <Text style={styles.date}>
                  {dateLisible(dernier.date)} · {h.length} fois
                </Text>
              </View>
              <View style={[styles.vignette, { backgroundColor: f.clair }]}>
                <IllustrationFamille famille={t.famille} couleur={f.couleur} taille={44} />
              </View>
              <ChevronRight size={16} color={couleurs.texteDoux} style={{ marginRight: espace(2) }} />
            </Pressable>
          );
        })}
      </View>
      {ouvert && <DetailTest id={ouvert} tests={tests} onFermer={() => setOuvert(undefined)} onRefaire={onRefaire} />}
    </View>
  );
}

function DetailTest({ id, tests, onFermer, onRefaire }: { id: string; tests: TestClient[]; onFermer: () => void; onRefaire?: (id: string) => void }) {
  const t = protocole(id)!;
  const f = familleTest(t.famille);
  const h = historiqueProtocole(tests, id);
  const [choisi, setChoisi] = useState(h.length - 1);
  const cur = h[choisi];
  const r = resultatPrincipal(cur.passage);
  const avant = h[choisi - 1];
  const points = h.map((x) => ({ date: x.date, valeur: resultatPrincipal(x.passage)?.valeur })).filter((p): p is { date: string; valeur: number } => p.valeur !== undefined);
  return (
    <Modale
      titre={t.nom}
      onFermer={onFermer}
      pied={
        onRefaire ? (
          <Pressable accessibilityRole="button" onPress={() => (onFermer(), onRefaire(id))} style={[styles.refaire, { backgroundColor: f.couleur }]}>
            <Text style={styles.refaireTexte}>Refaire ce test</Text>
          </Pressable>
        ) : undefined
      }
    >
      <View style={{ gap: espace(4) }}>
        {points.length > 1 && r && <Courbe points={points} unite={r.unite ?? ''} libelle={r.libelle} couleur={f.couleur} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace(1) }}>
          {h.map((x, i) => (
            <Pressable key={`${x.testId}-${i}`} accessibilityRole="button" onPress={() => setChoisi(i)} style={[styles.dateBouton, i === choisi && { backgroundColor: f.couleur, borderColor: f.couleur }]}>
              <Text style={[styles.dateTexte, i === choisi && { color: couleurs.blanc }]}>{new Date(`${x.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' })}</Text>
            </Pressable>
          ))}
        </View>
        {r && <ResultatPrincipal r={r} evolution={evolution(t, r, avant ? { date: avant.date, r: resultatPrincipal(avant.passage) } : undefined)} />}
        <ResultatsSecondaires resultats={resultats(cur.passage).filter((x) => !x.principal)} />
        <Saisies passage={cur.passage} />
      </View>
    </Modale>
  );
}

/** Ce qui a été mesuré ce jour-là, pour relire les chiffres bruts. */
function Saisies({ passage }: { passage: PassageTest }) {
  const t = protocole(passage.protocole)!;
  const lignes = t.champs.flatMap((c) =>
    (c.cotes ? [[`${c.id}G`, `${c.libelle} gauche`], [`${c.id}D`, `${c.libelle} droite`]] : [[c.id, c.libelle]])
      .filter(([k]) => passage.valeurs[k] !== undefined)
      .map(([k, lib]) => `${lib} : ${String(passage.valeurs[k]).replace('.', ',')}${c.unite && c.type !== 'choix' ? ` ${c.unite}` : ''}`),
  );
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.sousTitre}>Mesures saisies</Text>
      {lignes.map((l) => (
        <Text key={l} style={styles.saisie}>
          {l}
        </Text>
      ))}
      {!!passage.notes && <Text style={[styles.saisie, { fontStyle: 'italic' }]}>{passage.notes}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  titre: { fontFamily: polices.texteGras, fontSize: 18, color: couleurs.texte },
  vide: { fontFamily: polices.texte, fontSize: 14, color: couleurs.texteDoux },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(3) },
  carte: { flexGrow: 1, flexBasis: 260, flexDirection: 'row', alignItems: 'center', backgroundColor: couleurs.carte, borderRadius: arrondi.carte, borderWidth: 1, borderColor: couleurs.bordure, overflow: 'hidden' },
  bande: { width: 6, alignSelf: 'stretch' },
  vignette: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginRight: espace(1) },
  famille: { fontFamily: polices.texteGras, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 },
  nom: { fontFamily: polices.texteGras, fontSize: 15, color: couleurs.texte },
  valeur: { fontFamily: polices.titre, fontSize: 30, lineHeight: 32, color: couleurs.texte },
  evo: { fontFamily: polices.texteGras, fontSize: 13 },
  date: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux },
  dateBouton: { borderWidth: 1, borderColor: couleurs.bordure, borderRadius: 999, paddingHorizontal: 10, minHeight: 32, justifyContent: 'center' },
  dateTexte: { fontFamily: polices.texteMoyen, fontSize: 12, color: couleurs.texte },
  sousTitre: { fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte },
  saisie: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux },
  refaire: { minHeight: 44, borderRadius: 22, paddingHorizontal: espace(5), alignItems: 'center', justifyContent: 'center' },
  refaireTexte: { fontFamily: polices.texteGras, fontSize: 15, color: couleurs.blanc },
});

/** Côté client, dans Mes progrès : ses résultats de tests, sans rien pouvoir modifier. */
export function MesTestsPhysiques({ clientId, familles, titre }: { clientId: string; familles?: FamilleTest[]; titre: string }) {
  const charge = useCharger(() => depot.testsClient(clientId), `mes-tests-physiques-${clientId}-${(familles ?? []).join('-')}`);
  if (!charge.donnee) return null;
  return <ResultatsTestsPhysiques tests={charge.donnee} familles={familles} titre={titre} />;
}
