// Fiche d'un test physique, en deux temps. D'abord on lit : à quoi il sert, le matériel (à cocher), le déroulé pas à
// pas, les conseils et la sécurité. Puis on fait le test : chrono ou bips intégrés, les cases à remplir, et les
// résultats qui se calculent en direct, en couleur, avec l'écart depuis la dernière fois.
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  champsManquants,
  ecrireTemps,
  familleTest,
  horsBornes,
  lireTemps,
  resultatPrincipal,
  resultats,
  type ChampTest,
  type PassageTest,
  type ProfilTest,
  type ProtocoleTest,
  type Valeurs,
} from '@/domain/tests-physiques';
import { etatA11y } from '@/lib/accessibilite';

import { Bouton } from '../composants';
import { AlertTriangle, ArrowLeft, Check, Clock, Lightbulb } from '../icones';
import { arrondi, couleurs, espace, polices } from '../theme';
import { BipsTest, ChronoTest } from './chrono';
import { ResultatPrincipal, ResultatsSecondaires, evolution } from './commun';
import { IllustrationFamille } from './illustrations';

const LIBELLE_PROFIL: Record<keyof ProfilTest, string> = { sexe: 'Sexe', age: 'Âge', poids: 'Poids', taille: 'Taille' };
const UNITE_PROFIL: Record<keyof ProfilTest, string> = { sexe: '', age: 'ans', poids: 'kg', taille: 'cm' };

export function FicheTest({
  protocole: t,
  profil: profilInitial,
  precedent,
  prenom,
  initial,
  onEnregistrer,
  onRetour,
}: {
  protocole: ProtocoleTest;
  profil: ProfilTest;
  precedent?: { date: string; passage: PassageTest };
  prenom?: string;
  /** Un passage déjà enregistré, rouvert pour correction. */
  initial?: PassageTest;
  onEnregistrer: (p: PassageTest) => Promise<void>;
  onRetour: () => void;
}) {
  const f = familleTest(t.famille);
  const [etape, setEtape] = useState<'fiche' | 'test'>(initial ? 'test' : 'fiche');
  const [coches, setCoches] = useState<Set<number>>(new Set());
  const [valeurs, setValeurs] = useState<Valeurs>(initial?.valeurs ?? {});
  const [profil, setProfil] = useState<ProfilTest>(initial?.profil ?? profilInitial);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string>();

  const passage: PassageTest = { protocole: t.id, valeurs, profil, notes: notes.trim() || undefined };
  const res = resultats(passage);
  const iPrincipal = Math.max(0, res.findIndex((r) => r.principal));
  const principal = res[iPrincipal];
  const autres = res.filter((_, i) => i !== iPrincipal);
  const manquent = champsManquants(t, valeurs);
  const profilManquant = (t.besoin ?? []).filter((k) => profil[k] === undefined);
  const evo = precedent ? evolution(t, principal, { date: precedent.date, r: resultatPrincipal(precedent.passage) }) : undefined;
  const qui = prenom ?? 'ton client';

  const maj = (id: string, v: number | string | undefined) => setValeurs((x) => ({ ...x, [id]: v }));

  /** Le chrono libre reporte son temps dans la première case de temps encore vide (gauche puis droite). */
  const reporterTemps = (s: number) => {
    for (const c of t.champs.filter((c) => c.type === 'temps')) {
      const ids = c.cotes ? [`${c.id}G`, `${c.id}D`] : [c.id];
      const libre = ids.find((id) => valeurs[id] === undefined);
      if (libre) return maj(libre, s);
    }
    const c = t.champs.find((c) => c.type === 'temps');
    if (c) maj(c.cotes ? `${c.id}D` : c.id, s);
  };

  const enregistrer = async () => {
    setOccupe(true);
    setErreur(undefined);
    try {
      await onEnregistrer(passage);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement non confirmé');
      setOccupe(false);
    }
  };

  const enTete = (
    <View style={[styles.hero, { backgroundColor: f.couleur, backgroundImage: `linear-gradient(135deg, ${f.couleur} 0%, ${f.couleur}CC 100%)` }]}>
      <View style={styles.heroDessin} pointerEvents="none">
        <View style={styles.heroHalo} />
        <IllustrationFamille famille={t.famille} couleur={couleurs.blanc} taille={84} opacite={0.95} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={etape === 'test' && !initial ? () => setEtape('fiche') : onRetour} style={styles.retour}>
        <ArrowLeft size={18} color={couleurs.blanc} />
        <Text style={styles.retourTexte}>{etape === 'test' && !initial ? 'La fiche' : 'Les tests'}</Text>
      </Pressable>
      <Text style={styles.heroFamille}>
        {f.emoji} {f.libelle}
      </Text>
      <Text accessibilityRole="header" style={styles.heroNom}>
        {t.nom}
      </Text>
      <Text style={styles.heroObjectif}>{t.objectif}</Text>
      <View style={styles.heroBadges}>
        <View style={styles.heroBadge}>
          <Clock size={13} color={couleurs.blanc} />
          <Text style={styles.heroBadgeTexte}>{t.duree} min</Text>
        </View>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeTexte}>{t.niveau === 'tous' ? 'Pour tous' : t.niveau}</Text>
        </View>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeTexte}>{t.mieux === 'haut' ? 'Plus c’est haut, mieux c’est' : 'Plus c’est bas, mieux c’est'}</Text>
        </View>
      </View>
      <View style={styles.etapes}>
        {(['fiche', 'test'] as const).map((e, i) => (
          <View key={e} style={[styles.etape, etape === e && styles.etapeActive]}>
            <Text style={[styles.etapeTexte, etape === e && { color: f.couleur }]}>
              {i + 1}. {e === 'fiche' ? 'Lire la fiche' : 'Faire le test'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  if (etape === 'fiche')
    return (
      <View style={{ gap: espace(4) }}>
        {enTete}
        <Bloc titre="Le matériel" aide="Touche chaque ligne quand c’est prêt.">
          {t.materiel.map((m, i) => {
            const ok = coches.has(i);
            return (
              <Pressable
                key={m}
                accessibilityRole="checkbox"
                {...etatA11y({ checked: ok })}
                onPress={() => setCoches((s) => (s.has(i) ? new Set([...s].filter((x) => x !== i)) : new Set([...s, i])))}
                style={styles.materiel}
              >
                <View style={[styles.caseCoche, ok && { backgroundColor: f.couleur, borderColor: f.couleur }]}>{ok && <Check size={14} color={couleurs.blanc} />}</View>
                <Text style={[styles.texte, ok && { color: couleurs.texteDoux, textDecorationLine: 'line-through' }]}>{m}</Text>
              </Pressable>
            );
          })}
        </Bloc>
        <Bloc titre="Le déroulé, pas à pas">
          {t.deroule.map((d, i) => (
            <View key={d} style={styles.pas}>
              <View style={[styles.numero, { backgroundColor: f.clair }]}>
                <Text style={[styles.numeroTexte, { color: f.couleur }]}>{i + 1}</Text>
              </View>
              <Text style={[styles.texte, { flex: 1 }]}>{d}</Text>
            </View>
          ))}
        </Bloc>
        {!!t.conseils?.length && (
          <View style={[styles.encadre, { backgroundColor: '#FFF8E1' }]}>
            <View style={styles.encadreTitre}>
              <Lightbulb size={16} color="#A86A00" />
              <Text style={[styles.encadreNom, { color: '#A86A00' }]}>Les conseils du coach</Text>
            </View>
            {t.conseils.map((c) => (
              <Text key={c} style={styles.texte}>
                • {c}
              </Text>
            ))}
          </View>
        )}
        {!!t.securite?.length && (
          <View style={[styles.encadre, { backgroundColor: couleurs.rougeClair }]}>
            <View style={styles.encadreTitre}>
              <AlertTriangle size={16} color={couleurs.rougeTexte} />
              <Text style={[styles.encadreNom, { color: couleurs.rougeTexte }]}>Sécurité</Text>
            </View>
            {t.securite.map((c) => (
              <Text key={c} style={styles.texte}>
                • {c}
              </Text>
            ))}
          </View>
        )}
        <Bloc titre="Ce que tu vas noter">
          {t.champs.map((c) => (
            <Text key={c.id} style={styles.texte}>
              • {c.libelle}
              {c.unite ? ` (${c.unite})` : ''}
              {c.cotes ? ', à gauche et à droite' : ''}
              {c.facultatif ? ', facultatif' : ''}
            </Text>
          ))}
          {!!t.besoin?.length && <Text style={styles.aide}>Le calcul utilise aussi {t.besoin.map((b) => LIBELLE_PROFIL[b].toLowerCase()).join(', ')} de {qui}.</Text>}
        </Bloc>
        {!!t.source && <Text style={styles.source}>Protocole : {t.source}.</Text>}
        <Pressable accessibilityRole="button" onPress={() => setEtape('test')} style={({ pressed }) => [styles.commencer, { backgroundColor: f.couleur }, pressed && { opacity: 0.85 }]}>
          <Text style={styles.commencerTexte}>Commencer le test</Text>
        </Pressable>
      </View>
    );

  return (
    <View style={{ gap: espace(4) }}>
      {enTete}
      {!!t.besoin?.length && (
        <Bloc titre={`Le profil de ${qui}`} aide="Pris dans sa fiche ; corrige-le ici si besoin.">
          <View style={styles.profil}>
            {t.besoin.map((k) =>
              k === 'sexe' ? (
                <View key={k} style={styles.profilCase}>
                  <Text style={styles.libelle}>Sexe</Text>
                  <View style={{ flexDirection: 'row', gap: espace(1) }}>
                    {(['femme', 'homme'] as const).map((s) => (
                      <Pastille key={s} libelle={s === 'femme' ? 'Femme' : 'Homme'} actif={profil.sexe === s} couleur={f.couleur} onPress={() => setProfil((p) => ({ ...p, sexe: s }))} />
                    ))}
                  </View>
                </View>
              ) : (
                <View key={k} style={styles.profilCase}>
                  <Text style={styles.libelle}>{LIBELLE_PROFIL[k]}</Text>
                  <SaisieNombre
                    libelle={LIBELLE_PROFIL[k]}
                    valeur={profil[k] as number | undefined}
                    unite={UNITE_PROFIL[k]}
                    onChange={(v) => setProfil((p) => ({ ...p, [k]: v }))}
                    rouge={profil[k] === undefined}
                  />
                </View>
              ),
            )}
          </View>
        </Bloc>
      )}
      {t.bips ? (
        <BipsTest
          protocole={t}
          couleur={f.couleur}
          onArret={(palier, vitesse) => {
            if (t.champs.some((c) => c.id === 'palier')) maj('palier', palier);
            if (t.champs.some((c) => c.id === 'vitesse')) maj('vitesse', vitesse);
          }}
        />
      ) : (
        (t.chrono || t.metronome) && <ChronoTest protocole={t} couleur={f.couleur} onReporter={t.champs.some((c) => c.type === 'temps') ? reporterTemps : undefined} />
      )}
      <Bloc titre="Les mesures">
        {t.champs.map((c) => (
          <Champ key={c.id} c={c} t={t} valeurs={valeurs} couleur={f.couleur} onChange={maj} />
        ))}
      </Bloc>
      {principal ? (
        <View style={{ gap: espace(3) }}>
          <Text style={styles.titreBloc}>Le résultat</Text>
          <ResultatPrincipal r={principal} evolution={evo} />
          <ResultatsSecondaires resultats={autres} />
        </View>
      ) : (
        <View style={[styles.attente, { borderColor: f.clair }]}>
          <Text style={styles.aide}>
            {profilManquant.length
              ? `Il manque ${profilManquant.map((k) => LIBELLE_PROFIL[k].toLowerCase()).join(', ')} dans le profil pour calculer.`
              : `Remplis ${manquent.length > 1 ? 'les cases' : 'la case'} : ${manquent.join(', ')}. Le résultat apparaît ici, en direct.`}
          </Text>
        </View>
      )}
      <View style={{ gap: espace(1) }}>
        <Text style={styles.libelle}>Notes (ressenti, conditions, version adaptée…)</Text>
        <TextInput accessibilityLabel="Notes" value={notes} onChangeText={setNotes} multiline style={[styles.saisie, { minHeight: 72, textAlignVertical: 'top' }]} placeholderTextColor={couleurs.suggestion} placeholder="Facultatif" />
      </View>
      {!!erreur && <Text style={styles.erreur}>{erreur}</Text>}
      <View style={{ flexDirection: 'row', gap: espace(2), flexWrap: 'wrap' }}>
        <Bouton libelle="Enregistrer le résultat" chargement={occupe} desactive={occupe || manquent.length > 0} onPress={enregistrer} />
        <Bouton variante="discret" libelle="Annuler" onPress={onRetour} desactive={occupe} />
      </View>
    </View>
  );
}

function Bloc({ titre, aide, children }: { titre: string; aide?: string; children: ReactNode }) {
  return (
    <View style={styles.bloc}>
      <View style={{ gap: 2 }}>
        <Text style={styles.titreBloc}>{titre}</Text>
        {!!aide && <Text style={styles.aide}>{aide}</Text>}
      </View>
      {children}
    </View>
  );
}

function Pastille({ libelle, actif, couleur, onPress }: { libelle: string; actif: boolean; couleur: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" {...etatA11y({ selected: actif })} onPress={onPress} style={[styles.pastille, actif && { backgroundColor: couleur, borderColor: couleur }]}>
      <Text style={[styles.pastilleTexte, actif && { color: couleurs.blanc }]}>{libelle}</Text>
    </Pressable>
  );
}

function SaisieNombre({ libelle, valeur, unite, onChange, rouge, temps }: { libelle: string; valeur: number | undefined; unite?: string; onChange: (v: number | undefined) => void; rouge?: boolean; temps?: boolean }) {
  // Le texte tapé reste tel quel (« 1: », « 12, ») ; la valeur lue part au calcul.
  const [texte, setTexte] = useState(valeur === undefined ? '' : temps ? ecrireTemps(valeur) : String(valeur).replace('.', ','));
  const [vu, setVu] = useState(valeur);
  if (valeur !== vu) {
    setVu(valeur);
    const lu = temps ? lireTemps(texte) : Number(texte.replace(',', '.'));
    if (lu !== valeur) setTexte(valeur === undefined ? '' : temps ? ecrireTemps(valeur) : String(valeur).replace('.', ','));
  }
  return (
    <View style={[styles.nombre, rouge && { borderColor: couleurs.rouge, backgroundColor: couleurs.rougeClair }]}>
      <TextInput
        accessibilityLabel={libelle}
        value={texte}
        inputMode="decimal"
        keyboardType={temps ? 'numbers-and-punctuation' : 'decimal-pad'}
        placeholder={temps ? 'm:ss' : '–'}
        placeholderTextColor={couleurs.suggestion}
        onChangeText={(x) => {
          setTexte(x);
          const propre = x.trim().replace(',', '.');
          const v = propre === '' ? undefined : temps ? lireTemps(propre) : Number(propre);
          const ok = v === undefined || Number.isFinite(v) ? v : undefined;
          setVu(ok);
          onChange(ok);
        }}
        style={styles.nombreSaisie}
      />
      {!!unite && <Text style={styles.unite}>{unite}</Text>}
    </View>
  );
}

function Champ({ c, t, valeurs, couleur, onChange }: { c: ChampTest; t: ProtocoleTest; valeurs: Valeurs; couleur: string; onChange: (id: string, v: number | string | undefined) => void }) {
  const ids = c.cotes ? [`${c.id}G`, `${c.id}D`] : [c.id];
  return (
    <View style={styles.champ}>
      <Text style={styles.libelleChamp}>
        {c.libelle}
        {c.facultatif ? <Text style={styles.aide}> · facultatif</Text> : null}
      </Text>
      {!!c.aide && <Text style={styles.aide}>{c.aide}</Text>}
      <View style={{ flexDirection: 'row', gap: espace(3), flexWrap: 'wrap' }}>
        {ids.map((id, i) => (
          <View key={id} style={{ gap: espace(1), flexGrow: 1, flexShrink: 1, flexBasis: c.cotes ? 140 : '100%', minWidth: 0 }}>
            {c.cotes && <Text style={styles.cote}>{i === 0 ? 'Gauche' : 'Droite'}</Text>}
            {c.type === 'choix' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace(1) }}>
                {c.options!.map((o) => (
                  <Pastille key={o} libelle={o} actif={valeurs[id] === o} couleur={couleur} onPress={() => onChange(id, valeurs[id] === o ? undefined : o)} />
                ))}
              </View>
            ) : (
              <SaisieNombre
                libelle={`${c.libelle}${c.cotes ? (i === 0 ? ' gauche' : ' droite') : ''}`}
                valeur={typeof valeurs[id] === 'number' ? (valeurs[id] as number) : undefined}
                unite={c.unite}
                temps={c.type === 'temps'}
                rouge={horsBornes(t, id, typeof valeurs[id] === 'number' ? (valeurs[id] as number) : undefined)}
                onChange={(v) => onChange(id, v)}
              />
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: arrondi.hero, padding: espace(5), gap: espace(2), overflow: 'hidden' },
  retour: { flexDirection: 'row', alignItems: 'center', gap: espace(1), minHeight: 36, alignSelf: 'flex-start' },
  retourTexte: { fontFamily: polices.texteGras, fontSize: 14, color: couleurs.blanc },
  heroFamille: { fontFamily: polices.texteGras, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' },
  heroNom: { fontFamily: polices.titre, fontSize: 34, lineHeight: 36, color: couleurs.blanc, paddingRight: 76 },
  heroObjectif: { fontFamily: polices.texte, fontSize: 15, lineHeight: 21, color: couleurs.blanc },
  heroDessin: { position: 'absolute', right: espace(2), top: espace(3), width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  heroHalo: { position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(255,255,255,0.14)' },
  heroBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(1), marginTop: espace(1) },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  heroBadgeTexte: { fontFamily: polices.texteMoyen, fontSize: 12, color: couleurs.blanc },
  etapes: { flexDirection: 'row', gap: espace(1), marginTop: espace(2), backgroundColor: 'rgba(0,0,0,0.15)', borderRadius: 999, padding: 3 },
  etape: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 999 },
  etapeActive: { backgroundColor: couleurs.blanc },
  etapeTexte: { fontFamily: polices.texteGras, fontSize: 13, color: couleurs.blanc },
  bloc: { backgroundColor: couleurs.carte, borderRadius: arrondi.carte, borderWidth: 1, borderColor: couleurs.bordure, padding: espace(4), gap: espace(3) },
  titreBloc: { fontFamily: polices.texteGras, fontSize: 17, color: couleurs.texte },
  aide: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux },
  texte: { fontFamily: polices.texte, fontSize: 15, lineHeight: 21, color: couleurs.texte },
  materiel: { flexDirection: 'row', alignItems: 'center', gap: espace(3), minHeight: 40 },
  caseCoche: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: couleurs.saisie, alignItems: 'center', justifyContent: 'center' },
  pas: { flexDirection: 'row', gap: espace(3), alignItems: 'flex-start' },
  numero: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  numeroTexte: { fontFamily: polices.chiffres, fontSize: 14 },
  encadre: { borderRadius: arrondi.carte, padding: espace(4), gap: espace(2) },
  encadreTitre: { flexDirection: 'row', alignItems: 'center', gap: espace(2) },
  encadreNom: { fontFamily: polices.texteGras, fontSize: 15 },
  source: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux, fontStyle: 'italic' },
  commencer: { minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  commencerTexte: { fontFamily: polices.texteGras, fontSize: 17, color: couleurs.blanc },
  profil: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(3) },
  profilCase: { gap: espace(1), minWidth: 120 },
  libelle: { fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.texteDoux },
  champ: { gap: espace(1) },
  libelleChamp: { fontFamily: polices.texteGras, fontSize: 15, color: couleurs.texte },
  cote: { fontFamily: polices.texteMoyen, fontSize: 12, color: couleurs.texteDoux, textTransform: 'uppercase', letterSpacing: 0.5 },
  pastille: { minHeight: 40, paddingHorizontal: espace(3), borderRadius: 20, borderWidth: 1, borderColor: couleurs.saisie, justifyContent: 'center', backgroundColor: couleurs.carte },
  pastilleTexte: { fontFamily: polices.texteMoyen, fontSize: 14, color: couleurs.texte },
  nombre: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: espace(2), overflow: 'hidden', borderWidth: 1, borderColor: couleurs.saisie, borderRadius: arrondi.controle, paddingHorizontal: espace(3), backgroundColor: couleurs.carte, minWidth: 110 },
  nombreSaisie: { flex: 1, minHeight: 48, fontFamily: polices.chiffres, fontSize: 20, color: couleurs.texte, minWidth: 0, width: '100%', borderWidth: 0, outlineWidth: 0 },
  unite: { fontFamily: polices.texteMoyen, fontSize: 14, color: couleurs.texteDoux },
  saisie: { borderWidth: 1, borderColor: couleurs.saisie, borderRadius: arrondi.controle, padding: espace(3), fontFamily: polices.texte, fontSize: 15, color: couleurs.texte, backgroundColor: couleurs.carte },
  attente: { borderWidth: 2, borderStyle: 'dashed', borderRadius: arrondi.carte, padding: espace(4) },
  erreur: { fontFamily: polices.texte, fontSize: 13, color: couleurs.rouge },
});
