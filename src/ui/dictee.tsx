// Dictée vocale : le coach parle au lieu d'écrire. La reconnaissance du téléphone (ou du navigateur) transcrit en
// français ; le texte dicté s'ajoute à ce qui est déjà écrit, et reste modifiable au clavier.
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { Mic, Square } from '@/ui/icones';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { couleurs, polices } from './theme';
import { etatA11y } from '@/lib/accessibilite';

// Une seule dictée à la fois : les événements arrivent à tous les boutons affichés, seul celui qui l'a lancée les lit.
let proprietaire = 0;
let compteur = 0;

const disponible = () => {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
};

const MESSAGES: Record<string, string> = {
  'not-allowed': 'Autorise le micro dans les réglages du téléphone pour dicter.',
  'no-speech': 'Je n’ai rien entendu. Réessaie en parlant près du téléphone.',
  network: 'La dictée a besoin d’une connexion internet.',
  'language-not-supported': 'Le français n’est pas disponible pour la dictée sur cet appareil.',
};

// Erreurs après lesquelles relancer l'écoute ne sert à rien : on s'arrête et on explique.
const BLOQUANTES = new Set(['not-allowed', 'service-not-allowed', 'language-not-supported', 'audio-capture', 'network']);
// Relances d'affilée sans rien entendre avant de couper le micro (le coach a fini de parler).
const RELANCES_A_VIDE = 2;

/**
 * La dictée sans son bouton : `basculer` démarre ou arrête l'écoute, le texte dicté s'ajoute à `valeur` par `onChange`.
 * `disponible` est faux quand l'appareil ne sait pas dicter (le bouton ne s'affiche pas).
 * Le téléphone coupe parfois l'écoute tout seul (silence, durée) : tant que le coach n'a pas touché « arrêter »,
 * l'écoute repart aussitôt, sans perdre ce qui est déjà dicté. `max` : au-delà, la dictée s'arrête et le dit.
 */
export function useDictee(valeur: string, onChange: (v: string) => void, max?: number) {
  const [id] = useState(() => ++compteur);
  const [ecoute, setEcoute] = useState(false);
  const [erreur, setErreur] = useState('');
  const base = useRef('');
  // Dernier texte affiché, même provisoire : une coupure entre deux phrases ne doit pas l'effacer.
  const dernier = useRef('');
  // Le coach veut écouter (il n'a pas touché « arrêter »).
  const voulu = useRef(false);
  const entendu = useRef(false);
  const aVide = useRef(0);
  const actif = () => proprietaire === id;

  const lancer = () =>
    ExpoSpeechRecognitionModule.start({ lang: 'fr-FR', interimResults: true, continuous: true, addsPunctuation: true });

  const liberer = () => {
    voulu.current = false;
    if (actif()) proprietaire = 0;
    setEcoute(false);
  };

  useSpeechRecognitionEvent('result', (e) => {
    if (!actif()) return;
    const dit = e.results[0]?.transcript?.trim() ?? '';
    if (!dit) return;
    entendu.current = true;
    let texte = [base.current, dit].filter(Boolean).join(' ');
    if (max && texte.length > max) {
      texte = texte.slice(0, max);
      base.current = dernier.current = texte;
      onChange(texte);
      setErreur(`Le texte est plein (${max} caractères au plus) : la dictée s’est arrêtée. Envoie ce qui est dicté, puis continue dans un second temps.`);
      voulu.current = false;
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    dernier.current = texte;
    onChange(texte);
    if (e.isFinal) base.current = texte;
  });
  useSpeechRecognitionEvent('end', () => {
    if (!actif()) return;
    if (voulu.current) {
      // Coupure du téléphone, pas du coach : on repart de tout ce qui est affiché.
      aVide.current = entendu.current ? 0 : aVide.current + 1;
      entendu.current = false;
      if (aVide.current <= RELANCES_A_VIDE) {
        base.current = dernier.current;
        try {
          lancer();
          return;
        } catch {
          // le micro refuse de repartir : on rend la main ci-dessous
        }
      }
    }
    liberer();
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!actif() || e.error === 'aborted') return;
    // Un silence pendant que le coach réfléchit : l'écoute repart toute seule (voir « end »).
    if (e.error === 'no-speech' && voulu.current) return;
    if (BLOQUANTES.has(e.error)) voulu.current = false;
    if (!voulu.current) setErreur(MESSAGES[e.error] ?? 'La dictée s’est arrêtée. Touche « Dicter » pour reprendre : ton texte est gardé.');
  });

  // Écran fermé pendant l'écoute : on coupe le micro.
  useEffect(
    () => () => {
      if (proprietaire !== id) return;
      voulu.current = false;
      proprietaire = 0;
      ExpoSpeechRecognitionModule.abort();
    },
    [id],
  );

  async function basculer() {
    setErreur('');
    if (ecoute) {
      voulu.current = false;
      ExpoSpeechRecognitionModule.stop();
      // Si le téléphone ne confirme pas l'arrêt, le bouton ne doit pas rester bloqué sur « J'écoute ».
      setTimeout(() => {
        if (proprietaire === id && !voulu.current) {
          ExpoSpeechRecognitionModule.abort();
          liberer();
        }
      }, 2000);
      return;
    }
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) return setErreur(MESSAGES['not-allowed']);
    if (proprietaire) ExpoSpeechRecognitionModule.abort();
    proprietaire = id;
    base.current = dernier.current = valeur.trim();
    voulu.current = true;
    entendu.current = false;
    aVide.current = 0;
    setEcoute(true);
    try {
      lancer();
    } catch {
      liberer();
      setErreur('Le micro n’a pas pu démarrer. Réessaie dans un instant.');
    }
  }

  return { disponible: disponible(), ecoute, erreur, basculer };
}

export function BoutonDictee({ valeur, onChange, desactive, max }: { valeur: string; onChange: (v: string) => void; desactive?: boolean; max?: number }) {
  const { disponible: possible, ecoute, erreur, basculer } = useDictee(valeur, onChange, max);
  if (!possible) return null;

  const Icone = ecoute ? Square : Mic;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ecoute ? 'Arrêter la dictée' : 'Dicter au lieu d’écrire'}
        {...etatA11y({ disabled: desactive })}
        disabled={desactive}
        onPress={basculer}
        hitSlop={6}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          alignSelf: 'flex-start',
          paddingHorizontal: 12,
          paddingVertical: 7,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: ecoute ? couleurs.rouge : couleurs.bordure,
          backgroundColor: ecoute ? couleurs.rouge : couleurs.carte,
          opacity: desactive ? 0.5 : 1,
        }}
      >
        <Icone size={15} color={ecoute ? couleurs.blanc : couleurs.rouge} fill={ecoute ? couleurs.blanc : 'none'} />
        <Text style={{ fontFamily: polices.texteMoyen, fontSize: 13, color: ecoute ? couleurs.blanc : couleurs.texte }}>
          {ecoute ? 'J’écoute… toucher pour arrêter' : 'Dicter'}
        </Text>
      </Pressable>
      {erreur ? (
        <Text accessibilityRole="alert" style={{ fontFamily: polices.texte, fontSize: 13, color: couleurs.rouge }}>
          {erreur}
        </Text>
      ) : null}
    </>
  );
}
