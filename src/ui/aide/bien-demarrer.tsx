// Carte « Bien démarrer » en haut d'Aujourd'hui : les 5 vidéos de prise en main du coach, dans l'ordre. Une étape se
// coche quand sa vidéo est regardée jusqu'au bout, ou par « C'est fait » ; la carte disparaît une fois tout fait,
// ou si le coach la masque (elle reste dans l'Aide, derrière le « ? » de l'en-tête).
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useSession } from '@/data/session';
import { tutos } from '@/data/tutos';
import { BIEN_DEMARRER, dureeTuto, prochaineEtape, TUTOS_COACH_PAR_DEFAUT } from '@/domain/tutos';
import { marquerEtapeFaite, masquerBienDemarrer, useBienDemarrer } from '@/lib/bien-demarrer';
import { useCharger } from '@/lib/useCharger';

import { Check, Play } from '../icones';
import { arrondi, couleurs, espace, polices, titreSection } from '../theme';

export function BienDemarrer() {
  const { profil } = useSession();
  const coachId = profil?.role === 'coach' ? profil.coachId : '';
  const etat = useBienDemarrer(coachId);
  const { donnee } = useCharger(() => tutos.lister('coach'), 'tutos-coach');
  if (!etat || etat.masque) return null;
  const suivante = prochaineEtape(etat.faites);
  if (!suivante) return null;
  const liste = donnee ?? TUTOS_COACH_PAR_DEFAUT;
  const etapes = BIEN_DEMARRER.map((id) => liste.find((t) => t.id === id) ?? TUTOS_COACH_PAR_DEFAUT.find((t) => t.id === id)!);
  const faites = etapes.filter((t) => etat.faites.has(t.id)).length;
  const ouvrir = (id: string) => router.push({ pathname: '/coach/tuto', params: { id } });
  return (
    <View
      style={{
        padding: espace(4),
        gap: espace(3),
        marginBottom: espace(4),
        borderRadius: arrondi.global,
        borderWidth: 1,
        borderColor: 'rgba(195,24,30,0.2)',
        backgroundColor: couleurs.carte,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espace(2) }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="header" style={titreSection}>
            Bien démarrer
          </Text>
          <Text style={{ fontFamily: polices.texte, fontSize: 13.5, lineHeight: 19, color: couleurs.texteDoux }}>
            5 vidéos d’une minute pour prendre l’appli en main. {faites} sur 5 faites.
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => masquerBienDemarrer(coachId)} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
          <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.texteDoux, textDecorationLine: 'underline' }}>Masquer</Text>
        </Pressable>
      </View>
      {/* Barre d'avancement : une case par étape. */}
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`${faites} étapes faites sur 5`}>
        {etapes.map((t) => (
          <View key={t.id} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: etat.faites.has(t.id) ? couleurs.vert : couleurs.bordure }} />
        ))}
      </View>
      {etapes.map((t, i) => {
        const fait = etat.faites.has(t.id);
        const enCours = t.id === suivante;
        return (
          <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace(3), opacity: fait ? 0.7 : 1 }}>
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: fait ? couleurs.vert : enCours ? couleurs.rouge : 'transparent',
                borderWidth: fait || enCours ? 0 : 1,
                borderColor: couleurs.bordure,
              }}
            >
              {fait ? (
                <Check size={16} color={couleurs.blanc} />
              ) : (
                <Text style={{ fontFamily: polices.texteGras, fontSize: 13, color: enCours ? couleurs.blanc : couleurs.texteDoux }}>{i + 1}</Text>
              )}
            </View>
            <Pressable accessibilityRole="button" onPress={() => ouvrir(t.id)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: enCours ? polices.texteGras : polices.texteMoyen, fontSize: 15, color: couleurs.texte }}>{t.titre}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Play size={10} color={couleurs.rougeTexte} fill={couleurs.rougeTexte} />
                <Text style={{ fontFamily: polices.texte, fontSize: 12.5, color: couleurs.rougeTexte }}>{dureeTuto(t.dureeSecondes)}</Text>
              </View>
            </Pressable>
            {enCours && (
              <Pressable accessibilityRole="button" accessibilityLabel={`${t.titre} : c’est fait`} onPress={() => marquerEtapeFaite(coachId, t.id)} hitSlop={6} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: couleurs.texteDoux, textDecorationLine: 'underline' }}>C’est fait</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}
