// Chrono, bips et métronome intégrés à la fiche d'un test : on lance, on écoute, et le résultat se reporte tout seul
// dans la bonne case.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ecrireTemps, palierBips, programmeBips, type ProtocoleTest } from '@/domain/tests-physiques';
import { jouer, preparerSons } from '@/lib/sons-minuteur';
import { vibrer } from '@/lib/vibrer';

import { Pause, Play, RotateCcw, Square, Volume2 } from '../icones';
import { arrondi, couleurs, espace, polices } from '../theme';

/** Temps écoulé en secondes, avec départ, pause et remise à zéro. */
function useTempsEcoule() {
  const [marche, setMarche] = useState(false);
  const [ecoule, setEcoule] = useState(0);
  const depart = useRef(0);
  const cumul = useRef(0);
  useEffect(() => {
    if (!marche) return;
    depart.current = Date.now();
    const id = setInterval(() => setEcoule(cumul.current + (Date.now() - depart.current) / 1000), 100);
    return () => {
      clearInterval(id);
      cumul.current += (Date.now() - depart.current) / 1000;
    };
  }, [marche]);
  return {
    marche,
    ecoule,
    lancer: () => {
      preparerSons();
      setMarche(true);
    },
    pause: () => setMarche(false),
    zero: () => {
      setMarche(false);
      cumul.current = 0;
      setEcoule(0);
    },
  };
}

const deux = (n: number) => String(Math.floor(n)).padStart(2, '0');
const affiche = (s: number) => `${deux(s / 60)}:${deux(s % 60)}`;

function BoutonRond({ libelle, onPress, plein, couleur, children }: { libelle: string; onPress: () => void; plein?: boolean; couleur: string; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={libelle}
      onPress={onPress}
      style={({ pressed }) => [styles.rond, plein ? { backgroundColor: couleur } : { borderColor: couleur, borderWidth: 2 }, pressed && { transform: [{ scale: 0.94 }] }]}
    >
      {children}
    </Pressable>
  );
}

/**
 * Chrono du test. Compte à rebours : bips à 3, 2, 1 puis signal de fin. Libre : « Reporter » met le temps dans la
 * prochaine case de temps vide. Avec un métronome, un bip marque chaque battement tant que le chrono tourne.
 */
export function ChronoTest({ protocole, couleur, onReporter }: { protocole: ProtocoleTest; couleur: string; onReporter?: (secondes: number) => void }) {
  const c = protocole.chrono;
  const { marche, ecoule, lancer, pause, zero } = useTempsEcoule();
  const [metronome, setMetronome] = useState(!!protocole.metronome);
  const rebours = c?.type === 'rebours' ? c.secondes : undefined;
  const reste = rebours !== undefined ? Math.max(0, rebours - ecoule) : undefined;
  const fini = reste === 0;
  const dernier = useRef<number>(-1);
  const battement = useRef(0);

  // Bips 3, 2, 1 et fin du compte à rebours.
  useEffect(() => {
    if (!marche || reste === undefined) return;
    const s = Math.ceil(reste);
    if (s !== dernier.current) {
      dernier.current = s;
      if (s <= 3 && s > 0) jouer('bip');
      if (s === 0) {
        jouer('gong');
        vibrer();
        pause();
      }
    }
  }, [marche, reste, pause]);

  // Métronome.
  useEffect(() => {
    if (!marche || !metronome || !protocole.metronome) return;
    const n = Math.floor(ecoule / (60 / protocole.metronome));
    if (n !== battement.current) {
      battement.current = n;
      jouer('bip');
    }
  }, [marche, metronome, ecoule, protocole.metronome]);

  if (!c && !protocole.metronome) return null;
  const grand = reste !== undefined ? affiche(Math.ceil(reste)) : affiche(ecoule);
  const dixiemes = reste === undefined ? `,${Math.floor((ecoule * 10) % 10)}` : '';
  const progres = rebours ? 1 - (reste ?? 0) / rebours : 0;

  return (
    <View style={[styles.boite, { borderColor: couleur }]}>
      <Text style={[styles.etiquette, { color: couleur }]}>{rebours ? `Compte à rebours · ${affiche(rebours)}` : 'Chronomètre'}</Text>
      <Text accessibilityRole="timer" accessibilityLabel={`${grand}${dixiemes}`} style={[styles.chiffres, fini && { color: couleur }]}>
        {grand}
        <Text style={styles.dixiemes}>{dixiemes}</Text>
      </Text>
      {!!rebours && (
        <View style={styles.barre}>
          <View style={[styles.barrePleine, { width: `${progres * 100}%`, backgroundColor: couleur }]} />
        </View>
      )}
      <View style={styles.commandes}>
        <BoutonRond libelle="Remettre à zéro" onPress={zero} couleur={couleur}>
          <RotateCcw size={20} color={couleur} />
        </BoutonRond>
        <BoutonRond libelle={marche ? 'Pause' : 'Démarrer'} onPress={marche ? pause : lancer} plein couleur={couleur}>
          {marche ? <Pause size={26} color={couleurs.blanc} /> : <Play size={26} color={couleurs.blanc} />}
        </BoutonRond>
        {onReporter && rebours === undefined && (
          <Pressable accessibilityRole="button" onPress={() => ecoule > 0 && onReporter(Math.round(ecoule * 10) / 10)} style={[styles.reporter, { backgroundColor: couleur, opacity: ecoule > 0 ? 1 : 0.4 }]}>
            <Text style={styles.reporterTexte}>Reporter {ecrireTemps(Math.round(ecoule * 10) / 10)} s</Text>
          </Pressable>
        )}
      </View>
      {!!protocole.metronome && (
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: metronome }} onPress={() => setMetronome((m) => !m)} style={styles.ligneOption}>
          <Volume2 size={16} color={metronome ? couleur : couleurs.texteDoux} />
          <Text style={[styles.option, metronome && { color: couleur }]}>
            Métronome {protocole.metronome} bips par minute · {metronome ? 'activé' : 'coupé'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Bande-son d'un test à bips : palier en cours, vitesse, prochain bip. « Arrêt » reporte le palier atteint et sa
 * vitesse dans les cases du test.
 */
export function BipsTest({ protocole, couleur, onArret }: { protocole: ProtocoleTest; couleur: string; onArret: (palier: number, vitesse: number) => void }) {
  const b = protocole.bips!;
  const programme = useMemo(() => programmeBips(b), [b]);
  const { marche, ecoule, lancer, pause, zero } = useTempsEcoule();
  const prochain = useRef(0);

  useEffect(() => {
    if (!marche) return;
    while (prochain.current < programme.length && programme[prochain.current].t <= ecoule) {
      const e = programme[prochain.current];
      jouer(e.type === 'palier' ? 'sifflet' : e.type === 'repos' ? 'cloche' : 'bip');
      if (e.type === 'palier') vibrer();
      prochain.current += 1;
    }
  }, [marche, ecoule, programme]);

  const passes = programme.filter((e) => e.t <= ecoule);
  const actuel = passes[passes.length - 1];
  const palier = actuel?.palier ?? 1;
  const { vitesse } = palierBips(b, palier);
  const suivant = programme.find((e) => e.t > ecoule);
  const enRepos = actuel?.type === 'repos';
  const avantSuivant = suivant ? suivant.t - ecoule : 0;
  const debutPalier = programme.find((e) => e.palier === palier)?.t ?? 0;
  const finPalier = programme.find((e) => e.palier === palier + 1)?.t ?? debutPalier + b.palier;
  const progresPalier = Math.min(1, Math.max(0, (ecoule - debutPalier) / (finPalier - debutPalier)));

  const arreter = () => {
    pause();
    // Le palier en cours n'est pas terminé : on reporte le précédent (au moins le premier).
    const fait = Math.max(1, ecoule > 0 && progresPalier < 1 ? palier - 1 : palier);
    onArret(fait, palierBips(b, fait).vitesse);
  };

  return (
    <View style={[styles.boite, { borderColor: couleur }]}>
      <Text style={[styles.etiquette, { color: couleur }]}>Bande-son du test · {affiche(ecoule)}</Text>
      <View style={styles.bipsLigne}>
        <View style={styles.bipsCase}>
          <Text style={styles.bipsPetit}>Palier</Text>
          <Text style={[styles.bipsGrand, { color: couleur }]}>{palier}</Text>
        </View>
        <View style={styles.bipsCase}>
          <Text style={styles.bipsPetit}>Vitesse</Text>
          <Text style={styles.bipsGrand}>{vitesse.toLocaleString('fr-FR')}</Text>
          <Text style={styles.bipsPetit}>km/h</Text>
        </View>
        <View style={styles.bipsCase}>
          <Text style={styles.bipsPetit}>{enRepos ? 'Récupération' : 'Prochain bip'}</Text>
          <Text style={[styles.bipsGrand, enRepos && { color: couleurs.vert }]}>{marche ? avantSuivant.toFixed(1).replace('.', ',') : '–'}</Text>
          <Text style={styles.bipsPetit}>s</Text>
        </View>
      </View>
      <View style={styles.barre}>
        <View style={[styles.barrePleine, { width: `${progresPalier * 100}%`, backgroundColor: couleur }]} />
      </View>
      <View style={styles.commandes}>
        <BoutonRond
          libelle="Remettre à zéro"
          onPress={() => {
            zero();
            prochain.current = 0;
          }}
          couleur={couleur}
        >
          <RotateCcw size={20} color={couleur} />
        </BoutonRond>
        <BoutonRond libelle={marche ? 'Pause' : 'Démarrer'} onPress={marche ? pause : lancer} plein couleur={couleur}>
          {marche ? <Pause size={26} color={couleurs.blanc} /> : <Play size={26} color={couleurs.blanc} />}
        </BoutonRond>
        <Pressable accessibilityRole="button" onPress={arreter} style={[styles.reporter, { backgroundColor: couleurs.noir, opacity: ecoule > 0 ? 1 : 0.4 }]} disabled={ecoule <= 0}>
          <Square size={14} color={couleurs.blanc} fill={couleurs.blanc} />
          <Text style={styles.reporterTexte}>Arrêt : il ne suit plus</Text>
        </Pressable>
      </View>
      <Text style={styles.option}>Sifflet : nouveau palier · bip : ligne à atteindre{b.fractionne ? ' · cloche : récupération' : ''}.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  boite: { borderWidth: 2, borderRadius: arrondi.carte, padding: espace(4), gap: espace(3), backgroundColor: couleurs.carte, alignItems: 'center' },
  etiquette: { fontFamily: polices.texteGras, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  chiffres: { fontFamily: polices.chiffres, fontSize: 56, color: couleurs.texte, fontVariant: ['tabular-nums'] },
  dixiemes: { fontSize: 28, color: couleurs.texteDoux },
  barre: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: couleurs.discret, overflow: 'hidden' },
  barrePleine: { height: 8, borderRadius: 4 },
  commandes: { flexDirection: 'row', alignItems: 'center', gap: espace(3), flexWrap: 'wrap', justifyContent: 'center' },
  rond: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  reporter: { flexDirection: 'row', alignItems: 'center', gap: espace(2), minHeight: 44, paddingHorizontal: espace(4), borderRadius: 22 },
  reporterTexte: { fontFamily: polices.texteGras, fontSize: 14, color: couleurs.blanc },
  ligneOption: { flexDirection: 'row', alignItems: 'center', gap: espace(2), minHeight: 36 },
  option: { fontFamily: polices.texte, fontSize: 13, color: couleurs.texteDoux, textAlign: 'center' },
  bipsLigne: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-around' },
  bipsCase: { alignItems: 'center', minWidth: 80 },
  bipsPetit: { fontFamily: polices.texte, fontSize: 12, color: couleurs.texteDoux },
  bipsGrand: { fontFamily: polices.chiffres, fontSize: 36, color: couleurs.texte },
});
