// Remplir un questionnaire de suivi, page par page : un accueil (emoji, durée, à quoi il sert), une page par
// rubrique avec la barre d'avancement, de grosses réponses à toucher, puis un écran de fin avec le résumé chiffré.
// Sert au client (dans son appli) comme au coach (« Remplir ensemble » pendant la séance).
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  avancement,
  lireChoixSuivi,
  manquantes,
  nettoyer,
  questionsVisibles,
  SEPARATEUR_CHOIX,
  type ModeleQuestionnaire,
  type QuestionSuivi,
  type Reponses,
  type ScoreQuestionnaire,
} from '@/domain/questionnaires-suivi';
import { etatA11y } from '@/lib/accessibilite';

import { Bouton } from '../composants';
import { Clock, Lock } from '../icones';
import { arrondi, couleurs, espace, espacementTitre, polices } from '../theme';
import { useUnivers } from '../univers';

export function RemplirQuestionnaire({
  modele,
  initial = {},
  pourClient = true,
  prenom,
  onEnvoyer,
  onFermer,
}: {
  modele: ModeleQuestionnaire;
  initial?: Reponses;
  /** Faux : le coach remplit avec son client (le texte parle du client). */
  pourClient?: boolean;
  prenom?: string;
  onEnvoyer: (r: Reponses) => Promise<void>;
  onFermer: () => void;
}) {
  const u = useUnivers();
  // -1 : accueil ; ensuite l'indice de la rubrique ; sections.length : c'est envoyé.
  const [page, setPage] = useState(-1);
  const [r, setR] = useState<Reponses>(initial);
  const [manque, setManque] = useState<string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const [score, setScore] = useState<ScoreQuestionnaire>();
  const total = modele.sections.length;
  const section = modele.sections[page];

  const repondre = (id: string, v: string) => {
    setR((x) => ({ ...x, [id]: v }));
    if (manque.includes(id)) setManque((m) => m.filter((x) => x !== id));
  };

  async function suivant() {
    const trous = manquantes(section, r);
    setManque(trous);
    if (trous.length) {
      setErreur('Il manque une réponse, elle est signalée en rouge.');
      return;
    }
    setErreur(undefined);
    if (page < total - 1) return setPage(page + 1);
    setEnvoi(true);
    try {
      const propres = nettoyer(modele, r);
      await onEnvoyer(propres);
      setScore(modele.score?.(propres));
      setPage(total);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'L’envoi n’a pas abouti. Réessaie.');
    } finally {
      setEnvoi(false);
    }
  }

  if (page === -1)
    return (
      <View style={{ gap: espace(5) }}>
        <View style={[styles.hero, { backgroundImage: u.degrade, backgroundColor: u.uni }]}>
          <Text style={styles.emoji}>{modele.emoji}</Text>
          <Text accessibilityRole="header" style={styles.heroTitre}>
            {modele.titre}
          </Text>
          <Text style={styles.heroTexte}>{pourClient ? modele.accueil : modele.pourquoi}</Text>
          <View style={styles.heroInfos}>
            <Info icone={<Clock size={14} color={couleurs.blanc} />} texte={`${modele.duree} min environ`} />
            <Info texte={`${total} étape${total > 1 ? 's' : ''}`} />
          </View>
        </View>
        {pourClient && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(2) }}>
            <Lock size={16} color={couleurs.texteDoux} />
            <Text style={styles.doux}>Tes réponses ne sont visibles que par ton coach.</Text>
          </View>
        )}
        <Bouton libelle={pourClient ? 'Commencer' : `Remplir avec ${prenom ?? 'ton client'}`} onPress={() => setPage(0)} />
        <Bouton variante="discret" libelle="Plus tard" onPress={onFermer} />
      </View>
    );

  if (page >= total)
    return (
      <View style={{ gap: espace(5), alignItems: 'center', paddingVertical: espace(4) }}>
        <Text style={{ fontSize: 56 }}>🎉</Text>
        <Text accessibilityRole="header" style={[styles.titreFin, { color: u.fonce }]}>
          {pourClient ? 'Merci, c’est envoyé !' : 'Réponses enregistrées'}
        </Text>
        <Text style={[styles.doux, { textAlign: 'center' }]}>
          {pourClient ? 'Ton coach a reçu tes réponses. Il s’en servira pour adapter ton accompagnement.' : `Elles sont rangées dans la fiche de ${prenom ?? 'ton client'}, onglet Questionnaires.`}
        </Text>
        {score && <ResumeScore score={score} />}
        <View style={{ alignSelf: 'stretch' }}>
          <Bouton libelle="Terminer" onPress={onFermer} />
        </View>
      </View>
    );

  const visibles = questionsVisibles(section, r);
  const fait = avancement(modele, r);
  return (
    <View style={{ gap: espace(5) }}>
      <View style={{ gap: espace(2) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={styles.etape}>
            {modele.emoji} Étape {page + 1} sur {total}
          </Text>
          <Text style={styles.etape}>{Math.round(fait * 100)} %</Text>
        </View>
        <View style={styles.barre}>
          <View style={[styles.barrePleine, { width: `${Math.max(4, fait * 100)}%`, backgroundImage: u.degrade, backgroundColor: u.uni }]} />
        </View>
      </View>
      <View style={{ gap: espace(1) }}>
        <Text accessibilityRole="header" style={styles.titreSection}>
          {section.titre}
        </Text>
        {section.intro && <Text style={styles.doux}>{section.intro}</Text>}
      </View>
      {visibles.map((q) => (
        <ChampSuivi key={q.id} question={q} valeur={r[q.id] ?? ''} manque={manque.includes(q.id)} onChange={(v) => repondre(q.id, v)} />
      ))}
      {!!erreur && (
        <Text accessibilityRole="alert" style={styles.erreur}>
          {erreur}
        </Text>
      )}
      <Bouton libelle={page === total - 1 ? (pourClient ? 'Envoyer à mon coach' : 'Enregistrer les réponses') : 'Suivant'} chargement={envoi} onPress={suivant} />
      <Bouton
        variante="discret"
        libelle={page === 0 ? 'Retour à l’accueil' : 'Étape précédente'}
        onPress={() => {
          setErreur(undefined);
          setManque([]);
          setPage(page - 1);
        }}
      />
    </View>
  );
}

function Info({ icone, texte }: { icone?: ReactNode; texte: string }) {
  return (
    <View style={styles.info}>
      {icone}
      <Text style={styles.infoTexte}>{texte}</Text>
    </View>
  );
}

export function ResumeScore({ score }: { score: ScoreQuestionnaire }) {
  const c = score.niveau === 'bon' ? couleurs.vert : score.niveau === 'moyen' ? couleurs.orange : couleurs.rouge;
  const fond = score.niveau === 'bon' ? couleurs.vertClair : score.niveau === 'moyen' ? couleurs.orangeClair : couleurs.rougeClair;
  return (
    <View style={[styles.score, { backgroundColor: fond }]}>
      <Text style={[styles.scoreChiffre, { color: c }]}>
        {score.valeur}
        <Text style={styles.scoreSur}> / {score.sur}</Text>
      </Text>
      <Text style={[styles.scoreTexte, { color: c }]}>{score.libelle}</Text>
    </View>
  );
}

function Question({ q, manque }: { q: QuestionSuivi; manque: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={[styles.question, manque && { color: couleurs.rouge }]}>
        {q.libelle}
        {q.obligatoire ? ' *' : ''}
      </Text>
      {!!q.aide && <Text style={styles.aide}>{q.aide}</Text>}
      {q.type === 'choixMultiple' && <Text style={styles.aide}>Plusieurs réponses possibles</Text>}
    </View>
  );
}

function ChampSuivi({ question: q, valeur, manque, onChange }: { question: QuestionSuivi; valeur: string; manque: boolean; onChange: (v: string) => void }) {
  const u = useUnivers();
  const cadre = [styles.bloc, manque && { borderColor: couleurs.rouge }];

  if (q.type === 'ouiNon' || q.type === 'choix' || q.type === 'choixMultiple') {
    const options = q.type === 'ouiNon' ? ['Oui', 'Non'] : (q.options ?? []);
    const choisis = q.type === 'choixMultiple' ? lireChoixSuivi(valeur) : [valeur];
    const basculer = (o: string) => {
      if (q.type !== 'choixMultiple') return onChange(valeur === o ? '' : o);
      onChange(options.filter((x) => (x === o ? !choisis.includes(o) : choisis.includes(x))).join(SEPARATEUR_CHOIX));
    };
    return (
      <View style={cadre}>
        <Question q={q} manque={manque} />
        <View style={[styles.options, q.type === 'ouiNon' && { flexWrap: 'nowrap' }]}>
          {options.map((o) => {
            const actif = choisis.includes(o);
            return (
              <Pressable
                key={o}
                accessibilityRole={q.type === 'choixMultiple' ? 'checkbox' : 'radio'}
                {...etatA11y(q.type === 'choixMultiple' ? { checked: actif } : { selected: actif })}
                onPress={() => basculer(o)}
                style={({ pressed }) => [
                  styles.option,
                  q.type === 'ouiNon' && { flex: 1 },
                  actif && { backgroundColor: u.uni, backgroundImage: u.degrade, borderColor: 'transparent' },
                  pressed && { transform: [{ scale: 0.97 }] },
                ]}
              >
                <Text style={[styles.optionTexte, actif && { color: couleurs.blanc }]}>{q.type === 'choixMultiple' && actif ? `✓ ${o}` : o}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  if (q.type === 'echelle') {
    const min = q.min ?? 1;
    const max = q.max ?? 10;
    const valeurs = Array.from({ length: max - min + 1 }, (_, i) => String(min + i));
    return (
      <View style={cadre}>
        <Question q={q} manque={manque} />
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {valeurs.map((n) => {
            const actif = valeur === n;
            // Plus on avance sur l'échelle, plus la case se colore : on voit d'un coup d'œil où l'on se place.
            const part = (Number(n) - min) / Math.max(1, max - min);
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={`${n} sur ${max}`}
                {...etatA11y({ selected: actif })}
                onPress={() => onChange(n)}
                style={[
                  styles.case,
                  { backgroundColor: valeur && Number(n) <= Number(valeur) ? u.clair : couleurs.carte },
                  actif && { backgroundColor: u.uni, backgroundImage: u.degrade, borderColor: 'transparent', transform: [{ scale: 1.08 }] },
                  { opacity: 0.85 + part * 0.15 },
                ]}
              >
                <Text style={[styles.caseTexte, actif && { color: couleurs.blanc }]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
        {(q.bas || q.haut) && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espace(4) }}>
            <Text style={styles.aide}>{q.bas}</Text>
            <Text style={[styles.aide, { textAlign: 'right' }]}>{q.haut}</Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={cadre}>
      <Question q={q} manque={manque} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(2) }}>
        <TextInput
          accessibilityLabel={q.libelle}
          value={valeur}
          onChangeText={(t) => onChange(q.type === 'nombre' ? t.replace(/[^\d.,]/g, '') : t)}
          multiline={q.type === 'long'}
          inputMode={q.type === 'nombre' ? 'decimal' : 'text'}
          keyboardType={q.type === 'nombre' ? 'decimal-pad' : 'default'}
          placeholder={q.type === 'nombre' ? '0' : 'Ta réponse'}
          placeholderTextColor={couleurs.suggestion}
          style={[styles.saisie, q.type === 'long' && { minHeight: 96, textAlignVertical: 'top' }, q.type === 'nombre' && { width: 120, flex: 0, fontFamily: polices.chiffres, fontSize: 18 }]}
        />
        {q.type === 'nombre' && !!q.unite && <Text style={styles.unite}>{q.unite}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: arrondi.hero, padding: espace(6), gap: espace(3) },
  emoji: { fontSize: 44 },
  heroTitre: { fontFamily: polices.titre, fontSize: 40, lineHeight: 40, letterSpacing: espacementTitre(40), color: couleurs.blanc },
  heroTexte: { fontFamily: polices.texte, fontSize: 16, lineHeight: 23, color: couleurs.blanc },
  heroInfos: { flexDirection: 'row', gap: espace(2), flexWrap: 'wrap' },
  info: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: espace(3), paddingVertical: 6 },
  infoTexte: { fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.blanc },
  doux: { fontFamily: polices.texte, fontSize: 14, lineHeight: 20, color: couleurs.texteDoux },
  etape: { fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.texteDoux },
  barre: { height: 8, borderRadius: 4, backgroundColor: couleurs.discret, overflow: 'hidden' },
  barrePleine: { height: 8, borderRadius: 4 },
  titreSection: { fontFamily: polices.titre, fontSize: 32, lineHeight: 34, letterSpacing: espacementTitre(32), color: couleurs.texte },
  bloc: { gap: espace(3), backgroundColor: couleurs.carte, borderRadius: arrondi.carte, borderWidth: 1, borderColor: couleurs.bordure, padding: espace(4) },
  question: { fontFamily: polices.texteGras, fontSize: 16, lineHeight: 22, color: couleurs.texte },
  aide: { fontFamily: polices.texte, fontSize: 13, lineHeight: 18, color: couleurs.texteDoux },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) },
  option: { minHeight: 46, paddingHorizontal: espace(4), borderRadius: 999, borderWidth: 1, borderColor: couleurs.saisie, alignItems: 'center', justifyContent: 'center', backgroundColor: couleurs.carte },
  optionTexte: { fontFamily: polices.texteMoyen, fontSize: 15, color: couleurs.texte },
  case: { flex: 1, height: 46, borderRadius: 10, borderWidth: 1, borderColor: couleurs.bordure, alignItems: 'center', justifyContent: 'center' },
  caseTexte: { fontFamily: polices.texteGras, fontSize: 15, color: couleurs.texte },
  saisie: { flex: 1, minHeight: 48, borderRadius: arrondi.controle, borderWidth: 1, borderColor: couleurs.saisie, paddingHorizontal: espace(3), paddingVertical: espace(2), fontFamily: polices.texte, fontSize: 16, color: couleurs.texte, backgroundColor: couleurs.carte },
  unite: { fontFamily: polices.texteMoyen, fontSize: 15, color: couleurs.texteDoux },
  erreur: { fontFamily: polices.texteMoyen, fontSize: 14, color: couleurs.rouge },
  titreFin: { fontFamily: polices.titre, fontSize: 36, letterSpacing: espacementTitre(36), textAlign: 'center' },
  score: { alignSelf: 'stretch', borderRadius: arrondi.carte, padding: espace(4), gap: espace(1), alignItems: 'center' },
  scoreChiffre: { fontFamily: polices.titre, fontSize: 48, lineHeight: 50 },
  scoreSur: { fontFamily: polices.texteMoyen, fontSize: 18 },
  scoreTexte: { fontFamily: polices.texteGras, fontSize: 15, textAlign: 'center' },
});
