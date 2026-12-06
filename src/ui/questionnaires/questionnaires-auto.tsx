// Mon profil → Mes questionnaires : ce qui part tout seul. Pour chaque questionnaire, le coach choisit « jamais »,
// « à l'arrivée » d'un nouveau client, ou une fréquence (semaine, 2 semaines, mois) et le jour. Un bouton applique
// le réglage conseillé. Chaque choix est enregistré tout de suite.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { questionnairesAuto } from '@/data/questionnaires-auto';
import {
  FAMILLES_QUESTIONNAIRE,
  JOURS_SEMAINE,
  QUAND_AUTO,
  QUESTIONNAIRES_SUIVI,
  REGLES_CONSEILLEES,
  jourValide,
  modeleQuestionnaire,
  quandLisible,
  type ModeleQuestionnaire,
  type QuandAuto,
  type RegleAuto,
} from '@/domain/questionnaires-suivi';
import { etatA11y } from '@/lib/accessibilite';
import { useCharger } from '@/lib/useCharger';

import { Chargement, Erreur } from '../composants';
import { Clock, Send, Sparkles } from '../icones';
import { arrondi, couleurs, espace, polices } from '../theme';
import { useUnivers } from '../univers';

export function MesQuestionnairesAuto() {
  const charge = useCharger(() => questionnairesAuto.lire(), 'questionnaires-auto');
  const [regles, setRegles] = useState<RegleAuto[]>();
  const [occupe, setOccupe] = useState<string>();
  const [erreur, setErreur] = useState<string>();
  const u = useUnivers();

  if (charge.erreur && !charge.donnee) return <Erreur message={charge.erreur} onReessayer={charge.recharger} />;
  if (!charge.donnee) return <Chargement />;
  const liste = regles ?? charge.donnee;
  const actives = liste.filter((r) => r.actif && modeleQuestionnaire(r.modele));

  const changer = async (modele: string, r: RegleAuto | null) => {
    const avant = liste;
    setRegles(r ? [...liste.filter((x) => x.modele !== modele), r] : liste.filter((x) => x.modele !== modele));
    setOccupe(modele);
    setErreur(undefined);
    try {
      if (r) await questionnairesAuto.enregistrer(r);
      else await questionnairesAuto.retirer(modele);
    } catch (e) {
      setRegles(avant);
      setErreur(e instanceof Error ? e.message : 'Le réglage n’a pas pu être enregistré.');
    } finally {
      setOccupe(undefined);
    }
  };

  const conseiller = async () => {
    setOccupe('tous');
    setErreur(undefined);
    try {
      for (const r of REGLES_CONSEILLEES) await questionnairesAuto.enregistrer(r);
      setRegles([...liste.filter((x) => !REGLES_CONSEILLEES.some((c) => c.modele === x.modele)), ...REGLES_CONSEILLEES]);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Le réglage n’a pas pu être enregistré.');
    } finally {
      setOccupe(undefined);
    }
  };

  return (
    <View style={{ gap: espace(5) }}>
      <View style={[styles.hero, { backgroundColor: u.uni, backgroundImage: u.degrade }]}>
        <View style={styles.heroIcone}>
          <Send size={22} color={couleurs.blanc} />
        </View>
        <Text style={styles.heroTitre}>Tes questionnaires partent tout seuls</Text>
        <Text style={styles.heroTexte}>
          Choisis ceux que chaque nouveau client reçoit à son arrivée, et ceux qui reviennent chaque semaine ou chaque mois. Ils arrivent le matin sur l’accueil de tes clients,
          avec une notification, et tu es prévenu dès qu’ils répondent.
        </Text>
        <View style={styles.resume}>
          {actives.length === 0 ? (
            <Text style={styles.resumeTexte}>Rien ne part tout seul pour l’instant.</Text>
          ) : (
            actives
              .sort((a, b) => QUAND_AUTO.findIndex((q) => q.id === a.quand) - QUAND_AUTO.findIndex((q) => q.id === b.quand))
              .map((r) => (
                <Text key={r.modele} style={styles.resumeTexte}>
                  {modeleQuestionnaire(r.modele)!.emoji} {modeleQuestionnaire(r.modele)!.titre} · {quandLisible(r).toLowerCase()}
                </Text>
              ))
          )}
        </View>
      </View>

      <Pressable accessibilityRole="button" onPress={conseiller} disabled={!!occupe} style={({ pressed }) => [styles.conseil, pressed && { opacity: 0.85 }]}>
        <Sparkles size={20} color={couleurs.violet} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.conseilTitre}>{occupe === 'tous' ? 'Enregistrement…' : 'Appliquer le réglage conseillé'}</Text>
          <Text style={styles.conseilTexte}>Bienvenue et santé à l’arrivée, point de la semaine le dimanche, fatigue le lundi, motivation le 1er du mois.</Text>
        </View>
      </Pressable>

      {!!erreur && <Text style={styles.erreur}>{erreur}</Text>}

      {FAMILLES_QUESTIONNAIRE.map((f) => {
        const modeles = QUESTIONNAIRES_SUIVI.filter((m) => m.famille === f.id);
        if (!modeles.length) return null;
        return (
          <View key={f.id} style={{ gap: espace(2) }}>
            <Text style={styles.famille}>{f.libelle}</Text>
            {modeles.map((m) => (
              <LigneModele key={m.id} m={m} regle={liste.find((r) => r.modele === m.id)} occupe={occupe === m.id} onChange={(r) => changer(m.id, r)} />
            ))}
          </View>
        );
      })}
      <Text style={styles.note}>Un questionnaire déjà en attente chez un client n’est pas renvoyé : il ne reçoit jamais deux fois le même.</Text>
    </View>
  );
}

function LigneModele({ m, regle, occupe, onChange }: { m: ModeleQuestionnaire; regle?: RegleAuto; occupe: boolean; onChange: (r: RegleAuto | null) => void }) {
  const u = useUnivers();
  const actif = !!regle?.actif;
  const choisir = (quand: QuandAuto | null) => {
    if (!quand) return onChange(null);
    // On garde le jour choisi si la nouvelle fréquence compte les jours de la même façon (semaine ou mois).
    const memeSorte = regle && regle.quand !== 'arrivee' && quand !== 'arrivee' && (quand === 'mois') === (regle.quand === 'mois');
    const jour = memeSorte ? regle.jour : 1;
    onChange({ modele: m.id, quand, jour: jourValide(quand, jour), actif: true });
  };
  return (
    <View style={[styles.carte, actif && { borderColor: u.uni, borderWidth: 2 }]}>
      <View style={styles.entete}>
        <Text style={styles.emoji}>{m.emoji}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.titre}>{m.titre}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Clock size={12} color={couleurs.texteDoux} />
            <Text style={styles.detail}>
              {m.duree} min{actif ? ` · ${quandLisible(regle!)}` : ''}
            </Text>
          </View>
        </View>
        {occupe && <Text style={styles.detail}>…</Text>}
      </View>
      <View style={styles.choix}>
        <Pastille libelle="Jamais" actif={!actif} onPress={() => choisir(null)} />
        {QUAND_AUTO.map((q) => (
          <Pastille key={q.id} libelle={q.libelle} actif={actif && regle!.quand === q.id} onPress={() => choisir(q.id)} />
        ))}
      </View>
      {actif && (regle!.quand === 'semaine' || regle!.quand === 'quinzaine') && (
        <View style={styles.choix}>
          {JOURS_SEMAINE.map((j, i) => (
            <Pastille key={j} petite libelle={j.slice(0, 3)} actif={regle!.jour === i + 1} onPress={() => onChange({ ...regle!, jour: i + 1 })} />
          ))}
        </View>
      )}
      {actif && regle!.quand === 'mois' && (
        <View style={styles.choix}>
          {[1, 5, 10, 15, 20, 25, 28].map((j) => (
            <Pastille key={j} petite libelle={j === 1 ? '1er' : String(j)} actif={regle!.jour === j} onPress={() => onChange({ ...regle!, jour: j })} />
          ))}
        </View>
      )}
    </View>
  );
}

function Pastille({ libelle, actif, petite, onPress }: { libelle: string; actif: boolean; petite?: boolean; onPress: () => void }) {
  const u = useUnivers();
  return (
    <Pressable
      accessibilityRole="button"
      {...etatA11y({ selected: actif })}
      onPress={onPress}
      style={({ pressed }) => [styles.pastille, petite && styles.pastillePetite, actif && { backgroundColor: u.uni, backgroundImage: u.degrade, borderColor: 'transparent' }, pressed && { opacity: 0.8 }]}
    >
      <Text style={[styles.pastilleTexte, actif && { color: couleurs.blanc }]}>{libelle}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: arrondi.hero, padding: espace(5), gap: espace(2) },
  heroIcone: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  heroTitre: { fontFamily: polices.titre, fontSize: 30, lineHeight: 32, color: couleurs.blanc },
  heroTexte: { fontFamily: polices.texte, fontSize: 14, lineHeight: 20, color: couleurs.blanc },
  resume: { backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: arrondi.global, padding: espace(3), gap: 4, marginTop: espace(1) },
  resumeTexte: { fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.blanc },
  conseil: { flexDirection: 'row', alignItems: 'center', gap: espace(3), backgroundColor: couleurs.violetClair, borderRadius: arrondi.carte, padding: espace(4) },
  conseilTitre: { fontFamily: polices.texteGras, fontSize: 15, color: '#4A3699' },
  conseilTexte: { fontFamily: polices.texte, fontSize: 13, color: '#4A3699' },
  erreur: { fontFamily: polices.texte, fontSize: 13, color: couleurs.rouge },
  famille: { fontFamily: polices.texteGras, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: couleurs.texteDoux, marginLeft: 4, marginTop: espace(1) },
  carte: { backgroundColor: couleurs.carte, borderRadius: arrondi.carte, borderWidth: 1, borderColor: couleurs.bordure, padding: espace(4), gap: espace(3) },
  entete: { flexDirection: 'row', alignItems: 'center', gap: espace(3) },
  emoji: { fontSize: 28 },
  titre: { fontFamily: polices.texteGras, fontSize: 15, color: couleurs.texte },
  detail: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux },
  choix: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(1) },
  pastille: { minHeight: 36, paddingHorizontal: espace(3), borderRadius: 18, borderWidth: 1, borderColor: couleurs.saisie, justifyContent: 'center', backgroundColor: couleurs.carte },
  pastillePetite: { minHeight: 32, paddingHorizontal: espace(2), minWidth: 44, alignItems: 'center' },
  pastilleTexte: { fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.texte },
  note: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux },
});
