// Accueil du client : une carte par questionnaire envoyé par le coach, qui s'ouvre sur l'écran de remplissage.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ecouterQuestionnaires, questionnairesSuivi } from '@/data/questionnaires-suivi';
import { modeleQuestionnaire, type QuestionnaireClient } from '@/domain/questionnaires-suivi';
import { useCharger, useRechargerSur } from '@/lib/useCharger';

import { Modale } from '../crm/dossier';
import { ChevronRight, Clock } from '../icones';
import { arrondi, couleurs, espace, polices } from '../theme';
import { useUnivers } from '../univers';
import { RemplirQuestionnaire } from './remplir-questionnaire';

export function QuestionnairesAFaire({ clientId }: { clientId: string }) {
  const u = useUnivers();
  const charge = useCharger(() => questionnairesSuivi.aRemplir(clientId).catch(() => []), `a-remplir-${clientId}`);
  useRechargerSur(charge.recharger, ecouterQuestionnaires);
  const [ouvert, setOuvert] = useState<QuestionnaireClient>();
  const liste = charge.donnee ?? [];
  if (!liste.length && !ouvert) return null;
  const m = ouvert && modeleQuestionnaire(ouvert.modele);

  return (
    <View style={{ gap: espace(3) }}>
      {liste.map((q) => {
        const modele = modeleQuestionnaire(q.modele);
        if (!modele) return null;
        return (
          <Pressable
            key={q.id}
            accessibilityRole="button"
            accessibilityLabel={`Remplir le questionnaire ${modele.titre}`}
            onPress={() => setOuvert(q)}
            style={({ pressed }) => [styles.carte, { backgroundImage: u.degrade, backgroundColor: u.uni }, pressed && { transform: [{ scale: 0.99 }] }]}
          >
            <View style={styles.emoji}>
              <Text style={{ fontSize: 26 }}>{modele.emoji}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.kicker}>Ton coach t’a envoyé un questionnaire</Text>
              <Text style={styles.titre}>{modele.titre}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Clock size={12} color="rgba(255,255,255,0.85)" />
                <Text style={styles.duree}>{modele.duree} min</Text>
              </View>
            </View>
            <ChevronRight size={22} color={couleurs.blanc} />
          </Pressable>
        );
      })}
      {ouvert && m && (
        <Modale titre={m.titre} onFermer={() => setOuvert(undefined)}>
          <RemplirQuestionnaire
            modele={m}
            initial={ouvert.reponses}
            onFermer={() => {
              setOuvert(undefined);
              charge.recharger();
            }}
            onEnvoyer={(r) => questionnairesSuivi.repondre(ouvert.id, r, 'client')}
          />
        </Modale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { flexDirection: 'row', alignItems: 'center', gap: espace(3), borderRadius: arrondi.carte, padding: espace(4) },
  emoji: { width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: polices.texteMoyen, fontSize: 12, letterSpacing: 0.4, color: 'rgba(255,255,255,0.85)' },
  titre: { fontFamily: polices.texteGras, fontSize: 18, color: couleurs.blanc },
  duree: { fontFamily: polices.texte, fontSize: 12, color: 'rgba(255,255,255,0.85)' },
});
