// Onglet « Questionnaires » de la fiche client : ce qui attend une réponse, les réponses reçues (avec le résumé
// chiffré et les points d'attention), puis la bibliothèque des questionnaires, rangée par thème, à envoyer ou à
// remplir ensemble.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ecouterQuestionnaires, questionnairesSuivi } from '@/data/questionnaires-suivi';
import {
  alertes,
  dejaEnAttente,
  FAMILLES_QUESTIONNAIRE,
  modeleQuestionnaire,
  QUESTIONNAIRES_SUIVI,
  reponsesLisibles,
  type ModeleQuestionnaire,
  type QuestionnaireClient,
} from '@/domain/questionnaires-suivi';
import { useCharger, useRechargerSur } from '@/lib/useCharger';

import { Bouton, Chargement, Erreur } from '../composants';
import { Modale, Valeur } from '../crm/dossier';
import { ChevronRight, Clock, Send } from '../icones';
import { arrondi, couleurs, espace, polices, titreSection } from '../theme';
import { RemplirQuestionnaire, ResumeScore } from './remplir-questionnaire';

const quand = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

export function QuestionnairesCoach({ clientId, prenom }: { clientId: string; prenom?: string }) {
  const charge = useCharger(() => questionnairesSuivi.duClient(clientId), `questionnaires-${clientId}`);
  useRechargerSur(charge.recharger, ecouterQuestionnaires);
  const [famille, setFamille] = useState<string>('tous');
  const [ouvert, setOuvert] = useState<QuestionnaireClient>();
  const [remplir, setRemplir] = useState<ModeleQuestionnaire>();
  const [envoi, setEnvoi] = useState<string>();
  const [message, setMessage] = useState<string>();
  const qui = prenom ?? 'ton client';

  if (charge.erreur && !charge.donnee) return <Erreur message={charge.erreur} onReessayer={charge.recharger} />;
  if (!charge.donnee) return <Chargement />;
  const liste = charge.donnee;
  const attente = liste.filter((q) => q.statut === 'envoye');
  const recus = liste.filter((q) => q.statut === 'rempli');
  const modeles = QUESTIONNAIRES_SUIVI.filter((m) => famille === 'tous' || m.famille === famille);

  const envoyer = async (m: ModeleQuestionnaire) => {
    setEnvoi(m.id);
    setMessage(undefined);
    try {
      await questionnairesSuivi.envoyer(clientId, m.id);
      setMessage(`« ${m.titre} » est envoyé : ${qui} le trouvera sur son accueil.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Envoi impossible.');
    } finally {
      setEnvoi(undefined);
    }
  };

  return (
    <View style={{ gap: espace(6), marginTop: espace(4) }}>
      {!!message && (
        <View accessibilityRole="alert" style={styles.bandeau}>
          <Text style={styles.bandeauTexte}>{message}</Text>
        </View>
      )}

      {attente.length > 0 && (
        <View style={{ gap: espace(3) }}>
          <Text accessibilityRole="header" style={titreSection}>
            En attente de {qui}
          </Text>
          {attente.map((q) => {
            const m = modeleQuestionnaire(q.modele);
            return (
              <View key={q.id} style={styles.ligne}>
                <Text style={styles.emoji}>{m?.emoji ?? '📝'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nom}>{m?.titre ?? q.modele}</Text>
                  <Text style={styles.doux}>Envoyé le {quand(q.envoyeLe)}</Text>
                </View>
                {m && (
                  <Pressable accessibilityRole="button" onPress={() => setRemplir(m)} style={styles.lien}>
                    <Text style={styles.lienTexte}>Remplir ensemble</Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel={`Annuler l’envoi de ${m?.titre ?? 'ce questionnaire'}`} onPress={() => questionnairesSuivi.supprimer(q.id).catch((e) => setMessage(e.message))} style={styles.lien}>
                  <Text style={[styles.lienTexte, { color: couleurs.texteDoux }]}>Annuler</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {recus.length > 0 && (
        <View style={{ gap: espace(3) }}>
          <Text accessibilityRole="header" style={titreSection}>
            Réponses reçues
          </Text>
          {recus.map((q) => {
            const m = modeleQuestionnaire(q.modele);
            const score = m?.score?.(q.reponses);
            const nbAlertes = m ? alertes(m, q.reponses).length : 0;
            return (
              <Pressable key={q.id} accessibilityRole="button" onPress={() => setOuvert(q)} style={({ pressed }) => [styles.ligne, pressed && { opacity: 0.8 }]}>
                <Text style={styles.emoji}>{m?.emoji ?? '📝'}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.nom}>{m?.titre ?? q.modele}</Text>
                  <Text style={styles.doux}>
                    {q.rempliPar === 'coach' ? 'Rempli ensemble' : `Rempli par ${qui}`} le {quand(q.rempliLe ?? q.envoyeLe)}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: espace(2), flexWrap: 'wrap' }}>
                    {score && <Pastille texte={`${score.valeur} / ${score.sur}`} niveau={score.niveau} />}
                    {nbAlertes > 0 && <Pastille texte={`⚠️ ${nbAlertes} point${nbAlertes > 1 ? 's' : ''} d’attention`} niveau="surveiller" />}
                  </View>
                </View>
                <ChevronRight size={18} color={couleurs.texteDoux} />
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={{ gap: espace(3) }}>
        <Text accessibilityRole="header" style={titreSection}>
          Bibliothèque
        </Text>
        <Text style={styles.doux}>Envoie un questionnaire à {qui} : il arrive sur son accueil. Tu peux aussi le remplir avec {qui} pendant la séance.</Text>
        <View style={styles.filtres}>
          {[{ id: 'tous', libelle: 'Tous' }, ...FAMILLES_QUESTIONNAIRE].map((f) => (
            <Pressable key={f.id} accessibilityRole="button" onPress={() => setFamille(f.id)} style={[styles.filtre, famille === f.id && styles.filtreActif]}>
              <Text style={[styles.filtreTexte, famille === f.id && { color: couleurs.blanc }]}>{f.libelle}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.grille}>
          {modeles.map((m) => {
            const enAttente = dejaEnAttente(liste, m.id);
            return (
              <View key={m.id} style={styles.carte}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace(3) }}>
                  <View style={styles.pastilleEmoji}>
                    <Text style={{ fontSize: 24 }}>{m.emoji}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nom}>{m.titre}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} color={couleurs.texteDoux} />
                      <Text style={styles.doux}>{m.duree} min</Text>
                    </View>
                  </View>
                </View>
                <Text style={styles.pourquoi}>{m.pourquoi}</Text>
                <View style={{ flexDirection: 'row', gap: espace(2), flexWrap: 'wrap' }}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={enAttente || envoi === m.id}
                    onPress={() => envoyer(m)}
                    style={[styles.action, styles.actionPleine, (enAttente || envoi === m.id) && { opacity: 0.5 }]}
                  >
                    <Send size={14} color={couleurs.blanc} />
                    <Text style={[styles.actionTexte, { color: couleurs.blanc }]}>{enAttente ? 'Déjà envoyé' : envoi === m.id ? 'Envoi…' : 'Envoyer'}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setRemplir(m)} style={styles.action}>
                    <Text style={styles.actionTexte}>Remplir ensemble</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {remplir && (
        <Modale titre={remplir.titre} onFermer={() => setRemplir(undefined)}>
          <RemplirQuestionnaire
            modele={remplir}
            pourClient={false}
            prenom={prenom}
            onFermer={() => setRemplir(undefined)}
            onEnvoyer={async (r) => {
              const envoye = attente.find((q) => q.modele === remplir.id);
              if (envoye) await questionnairesSuivi.repondre(envoye.id, r, 'coach');
              else await questionnairesSuivi.remplirAvec(clientId, remplir.id, r);
            }}
          />
        </Modale>
      )}
      {ouvert && <Reponses q={ouvert} prenom={qui} onFermer={() => setOuvert(undefined)} />}
    </View>
  );
}

function Pastille({ texte, niveau }: { texte: string; niveau: 'bon' | 'moyen' | 'surveiller' }) {
  const c = niveau === 'bon' ? couleurs.vert : niveau === 'moyen' ? couleurs.orange : couleurs.rouge;
  const fond = niveau === 'bon' ? couleurs.vertClair : niveau === 'moyen' ? couleurs.orangeClair : couleurs.rougeClair;
  return (
    <View style={{ backgroundColor: fond, borderRadius: 999, paddingHorizontal: espace(2), paddingVertical: 2 }}>
      <Text style={{ fontFamily: polices.texteGras, fontSize: 12, color: c }}>{texte}</Text>
    </View>
  );
}

function Reponses({ q, prenom, onFermer }: { q: QuestionnaireClient; prenom: string; onFermer: () => void }) {
  const m = modeleQuestionnaire(q.modele);
  const [supprime, setSupprime] = useState(false);
  if (!m) return null;
  const score = m.score?.(q.reponses);
  const points = alertes(m, q.reponses);
  return (
    <Modale
      titre={`${m.emoji} ${m.titre}`}
      onFermer={onFermer}
      pied={
        <View style={{ flexDirection: 'row', gap: espace(2), flexWrap: 'wrap' }}>
          <Bouton libelle="Fermer" onPress={onFermer} />
          <Bouton
            variante="discret"
            libelle={supprime ? 'Confirmer la suppression' : 'Supprimer'}
            onPress={() => (supprime ? questionnairesSuivi.supprimer(q.id).then(onFermer) : setSupprime(true))}
          />
        </View>
      }
    >
      <View style={{ gap: espace(5) }}>
        <Text style={styles.doux}>
          {q.rempliPar === 'coach' ? 'Rempli ensemble' : `Rempli par ${prenom}`} le {quand(q.rempliLe ?? q.envoyeLe)}
        </Text>
        {score && <ResumeScore score={score} />}
        {points.length > 0 && (
          <View style={styles.attention}>
            <Text style={[styles.nom, { color: couleurs.rougeTexte }]}>À vérifier</Text>
            {points.map((p) => (
              <Text key={p} style={styles.attentionTexte}>
                ⚠️ {p}
              </Text>
            ))}
          </View>
        )}
        {reponsesLisibles(m, q.reponses).map((s) => (
          <View key={s.titre} style={{ gap: espace(2) }}>
            <Text style={titreSection}>{s.titre}</Text>
            {s.lignes.map((l) => (
              <Valeur key={l.id} libelle={l.libelle} valeur={l.valeur} />
            ))}
          </View>
        ))}
      </View>
    </Modale>
  );
}

const styles = StyleSheet.create({
  bandeau: { backgroundColor: couleurs.vertClair, borderRadius: arrondi.global, padding: espace(3) },
  bandeauTexte: { fontFamily: polices.texteMoyen, fontSize: 14, color: couleurs.vert },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espace(3), backgroundColor: couleurs.carte, borderRadius: arrondi.carte, borderWidth: 1, borderColor: couleurs.bordure, padding: espace(3) },
  emoji: { fontSize: 26 },
  nom: { fontFamily: polices.texteGras, fontSize: 15, color: couleurs.texte },
  doux: { fontFamily: polices.texte, fontSize: 13, lineHeight: 18, color: couleurs.texteDoux },
  lien: { minHeight: 40, justifyContent: 'center', paddingHorizontal: espace(1) },
  lienTexte: { fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.rouge },
  filtres: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) },
  filtre: { borderRadius: 999, borderWidth: 1, borderColor: couleurs.bordure, paddingHorizontal: espace(3), minHeight: 36, justifyContent: 'center', backgroundColor: couleurs.carte },
  filtreActif: { backgroundColor: couleurs.noir, borderColor: couleurs.noir },
  filtreTexte: { fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.texte },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(3) },
  carte: { flexGrow: 1, flexBasis: 260, gap: espace(3), backgroundColor: couleurs.carte, borderRadius: arrondi.carte, borderWidth: 1, borderColor: couleurs.bordure, padding: espace(4) },
  pastilleEmoji: { width: 48, height: 48, borderRadius: 14, backgroundColor: couleurs.fond, alignItems: 'center', justifyContent: 'center' },
  pourquoi: { fontFamily: polices.texte, fontSize: 14, lineHeight: 20, color: couleurs.texte },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: espace(3), borderRadius: 999, borderWidth: 1, borderColor: couleurs.saisie },
  actionPleine: { backgroundColor: couleurs.rouge, borderColor: couleurs.rouge },
  actionTexte: { fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.texte },
  attention: { backgroundColor: couleurs.rougeClair, borderRadius: arrondi.global, padding: espace(3), gap: espace(1) },
  attentionTexte: { fontFamily: polices.texte, fontSize: 14, lineHeight: 20, color: couleurs.texte },
});
