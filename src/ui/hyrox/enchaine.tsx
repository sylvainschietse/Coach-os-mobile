// Séance enchaînée HYROX : course puis atelier, plusieurs tours. On choisit la séance, puis un grand bouton passe d'un
// segment au suivant ; chaque temps est comparé au temps visé (temps cible du client). Plein écran sombre, écran allumé.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { dureeCourse } from '@/domain/allures';
import { jourLocal } from '@/domain/crm';
import {
  annulerDernier,
  bilanEnchaine,
  demarrer,
  DOSES,
  ecart,
  ENCHAINE_DEFAUT,
  ENCHAINES_TYPES,
  etatChrono,
  quantiteSeance,
  segments as segmentsDe,
  station,
  STATIONS_HYROX,
  suivant,
  tempsSegments,
  type ChronoEnchaine,
  type ConfigEnchaine,
  type EnchaineFait,
  type Repartition,
  type StationId,
} from '@/domain/hyrox';
import { vibrer } from '@/lib/vibrer';

import { nuit, polices, espace } from '../theme';

const DISTANCES = [250, 500, 1000];
const distance = (m: number) => (m >= 1000 ? `${m / 1000} km` : `${m} m`);
const horloge = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const r = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${String(m).padStart(2, '0')}:${r}`;
};

function Choix({ libelle, actif, onPress }: { libelle: string; actif?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!actif }} onPress={onPress} style={({ pressed }) => [styles.choix, actif && styles.choixActif, pressed && { opacity: 0.8 }]}>
      <Text style={[styles.choixTexte, actif && { color: '#fff' }]}>{libelle}</Text>
    </Pressable>
  );
}

function GrosBouton({ libelle, onPress, discret }: { libelle: string; onPress: () => void; discret?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [discret ? styles.boutonDiscret : styles.bouton, pressed && { opacity: 0.8 }]}>
      <Text style={discret ? styles.boutonDiscretTexte : styles.boutonTexte}>{libelle}</Text>
    </Pressable>
  );
}

/** Réglage de la séance : une séance toute prête, ou distance, dose et ateliers au choix. */
function Reglage({ config, onChange }: { config: ConfigEnchaine; onChange: (c: ConfigEnchaine) => void }) {
  const basculer = (id: StationId) => {
    const deja = config.stations.includes(id);
    const stations = deja ? config.stations.filter((s) => s !== id) : [...config.stations, id];
    if (stations.length === 0) return;
    // Toujours dans l'ordre de la course.
    onChange({ ...config, stations: STATIONS_HYROX.map((s) => s.id).filter((s) => stations.includes(s)) });
  };
  return (
    <View style={{ gap: espace(4) }}>
      <Text style={styles.section}>Séances toutes prêtes</Text>
      <View style={styles.ligne}>
        {ENCHAINES_TYPES.map((t) => (
          <Choix key={t.nom} libelle={t.nom} actif={JSON.stringify(t.config) === JSON.stringify(config)} onPress={() => onChange(t.config)} />
        ))}
      </View>
      <Text style={styles.section}>Course avant chaque atelier</Text>
      <View style={styles.ligne}>
        {DISTANCES.map((d) => (
          <Choix key={d} libelle={distance(d)} actif={config.courseM === d} onPress={() => onChange({ ...config, courseM: d })} />
        ))}
      </View>
      <Text style={styles.section}>Quantité à chaque atelier</Text>
      <View style={styles.ligne}>
        {DOSES.map((d) => (
          <Choix key={d.valeur} libelle={d.nom} actif={config.dose === d.valeur} onPress={() => onChange({ ...config, dose: d.valeur })} />
        ))}
      </View>
      <Text style={styles.section}>Ateliers (un par tour)</Text>
      <View style={styles.ligne}>
        {STATIONS_HYROX.map((s) => (
          <Choix key={s.id} libelle={s.nom} actif={config.stations.includes(s.id)} onPress={() => basculer(s.id)} />
        ))}
      </View>
      <View style={styles.encart}>
        <Text style={styles.encartTitre}>{`${config.stations.length} tour${config.stations.length > 1 ? 's' : ''}`}</Text>
        {config.stations.map((id, i) => (
          <Text key={id} style={styles.encartTexte}>{`${i + 1}. ${distance(config.courseM)} de course, puis ${station(id).nom.toLowerCase()} · ${quantiteSeance(id, config.dose)}`}</Text>
        ))}
      </View>
    </View>
  );
}

export function SeanceEnchainee({ visible, repartition, onFermer, onEnregistrer }: { visible: boolean; repartition?: Repartition; onFermer: () => void; onEnregistrer: (e: EnchaineFait) => Promise<void> }) {
  const [config, setConfig] = useState<ConfigEnchaine>(ENCHAINE_DEFAUT);
  const [chrono, setChrono] = useState<ChronoEnchaine | null>(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [etatEnvoi, setEtatEnvoi] = useState<'' | 'envoi' | 'ok' | string>('');
  const segs = useMemo(() => segmentsDe(config, repartition), [config, repartition]);
  const etat = chrono ? etatChrono(chrono, segs.length, maintenant) : null;

  useEffect(() => {
    if (!chrono || etat?.fini) return;
    const t = setInterval(() => setMaintenant(Date.now()), 250);
    activateKeepAwakeAsync('hyrox').catch(() => {});
    return () => {
      clearInterval(t);
      deactivateKeepAwake('hyrox').catch(() => {});
    };
  }, [chrono, etat?.fini]);

  const fermer = () => {
    setChrono(null);
    setEtatEnvoi('');
    onFermer();
  };
  const appuyer = () => {
    if (!chrono) return;
    vibrer();
    const n = Date.now();
    setChrono(suivant(chrono, segs.length, n));
    setMaintenant(n);
  };
  const temps = chrono ? tempsSegments(chrono) : [];
  const fait: EnchaineFait | null = chrono && etat?.fini ? { date: jourLocal(new Date()), config, temps: temps.map((t) => Math.round(t)) } : null;
  const enregistrer = async () => {
    if (!fait) return;
    setEtatEnvoi('envoi');
    try {
      await onEnregistrer(fait);
      setEtatEnvoi('ok');
    } catch (e) {
      setEtatEnvoi(e instanceof Error ? e.message : 'Pas pu enregistrer.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={fermer}>
      <View style={styles.ecran}>
        <View style={styles.entete}>
          <Text style={styles.titre}>Séance enchaînée HYROX</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={fermer} hitSlop={12}>
            <Text style={styles.fermer}>Fermer</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: espace(4), gap: espace(4), paddingBottom: espace(12) }}>
          {!chrono && (
            <>
              <Reglage config={config} onChange={setConfig} />
              {!repartition && <Text style={styles.doux}>Sans temps cible, le chrono note les temps sans les comparer.</Text>}
              <GrosBouton libelle="Démarrer" onPress={() => {
                const n = Date.now();
                setChrono(demarrer(n));
                setMaintenant(n);
              }} />
            </>
          )}

          {chrono && etat && !etat.fini && (
            <View style={{ gap: espace(4) }}>
              <Text style={styles.compteur}>{`Tour ${segs[etat.index].tour} sur ${config.stations.length} · ${etat.index + 1}/${segs.length}`}</Text>
              <Text style={styles.segment}>{segs[etat.index].libelle}</Text>
              <Text style={styles.horloge} accessibilityLabel={`Temps du segment ${horloge(etat.segmentS)}`}>
                {horloge(etat.segmentS)}
              </Text>
              {segs[etat.index].viseS !== undefined && <Text style={styles.vise}>{`Visé : ${dureeCourse(segs[etat.index].viseS!)}`}</Text>}
              <Text style={styles.total}>{`Total ${horloge(etat.totalS)}`}</Text>
              <GrosBouton libelle={etat.index + 1 === segs.length ? 'Terminé' : `Fini · ${segs[etat.index + 1].type === 'course' ? 'je cours' : 'atelier'}`} onPress={appuyer} />
              {chrono.fins.length > 0 && <GrosBouton discret libelle="Annuler le dernier appui" onPress={() => setChrono(annulerDernier(chrono))} />}
            </View>
          )}

          {(temps.length > 0 || etat?.fini) && (
            <View style={{ gap: espace(2) }}>
              {etat?.fini && fait && (
                <View style={styles.encart}>
                  <Text style={styles.encartTitre}>{`Bravo : ${dureeCourse(bilanEnchaine(fait).totalS)}`}</Text>
                  <Text style={styles.encartTexte}>{`Course ${dureeCourse(bilanEnchaine(fait).courseS)} (${bilanEnchaine(fait).allure}) · ateliers ${dureeCourse(bilanEnchaine(fait).ateliersS)}`}</Text>
                </View>
              )}
              {temps.map((t, i) => {
                const e = ecart(t, segs[i].viseS);
                return (
                  <View key={i} style={styles.split}>
                    <Text style={styles.splitNom} numberOfLines={1}>
                      {segs[i].libelle}
                    </Text>
                    <Text style={styles.splitTemps}>{dureeCourse(t)}</Text>
                    {e && <Text style={[styles.splitEcart, { color: e.mieux ? nuit.vert : nuit.orange }]}>{e.texte}</Text>}
                  </View>
                );
              })}
              {etat?.fini && (
                <>
                  {etatEnvoi === 'ok' ? (
                    <Text style={[styles.doux, { color: nuit.vert }]}>Séance enregistrée : elle apparaît dans la préparation HYROX.</Text>
                  ) : (
                    <GrosBouton libelle={etatEnvoi === 'envoi' ? 'Enregistrement…' : 'Enregistrer la séance'} onPress={enregistrer} />
                  )}
                  {etatEnvoi && etatEnvoi !== 'ok' && etatEnvoi !== 'envoi' && <Text style={[styles.doux, { color: nuit.erreur }]}>{etatEnvoi}</Text>}
                  <GrosBouton discret libelle="Nouvelle séance" onPress={() => {
                    setChrono(null);
                    setEtatEnvoi('');
                  }} />
                </>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: nuit.fond },
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: espace(4), paddingTop: espace(10), paddingBottom: espace(3), borderBottomWidth: 1, borderColor: nuit.bordure },
  titre: { fontFamily: polices.titre, fontSize: 26, letterSpacing: 1, color: nuit.texte },
  fermer: { fontFamily: polices.texteGras, fontSize: 15, color: nuit.texteSecondaire },
  section: { fontFamily: polices.texteGras, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: nuit.texteDiscret },
  ligne: { flexDirection: 'row', flexWrap: 'wrap', gap: espace(2) },
  choix: { paddingHorizontal: espace(3), paddingVertical: espace(2), borderRadius: 999, borderWidth: 1, borderColor: nuit.bordureForte, backgroundColor: nuit.surface },
  choixActif: { backgroundColor: nuit.rouge, borderColor: nuit.rouge },
  choixTexte: { fontFamily: polices.texteMoyen, fontSize: 14, color: nuit.texteClair },
  encart: { borderRadius: 16, padding: espace(4), gap: espace(1), backgroundColor: nuit.carte, borderWidth: 1, borderColor: nuit.bordure },
  encartTitre: { fontFamily: polices.texteGras, fontSize: 16, color: nuit.texte },
  encartTexte: { fontFamily: polices.texte, fontSize: 14, color: nuit.texteSecondaire },
  doux: { fontFamily: polices.texte, fontSize: 13, color: nuit.doux },
  bouton: { borderRadius: 16, paddingVertical: espace(5), alignItems: 'center', backgroundColor: nuit.rouge },
  boutonTexte: { fontFamily: polices.texteGras, fontSize: 20, color: '#fff' },
  boutonDiscret: { borderRadius: 14, paddingVertical: espace(3), alignItems: 'center', borderWidth: 1, borderColor: nuit.bordureForte },
  boutonDiscretTexte: { fontFamily: polices.texteMoyen, fontSize: 15, color: nuit.texteSecondaire },
  compteur: { fontFamily: polices.texteGras, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: nuit.texteDiscret, textAlign: 'center' },
  segment: { fontFamily: polices.titre, fontSize: 34, letterSpacing: 1, color: nuit.texte, textAlign: 'center' },
  horloge: { fontFamily: polices.chiffres, fontSize: 72, color: nuit.texte, textAlign: 'center', fontVariant: ['tabular-nums'] },
  vise: { fontFamily: polices.texteMoyen, fontSize: 16, color: nuit.texteSecondaire, textAlign: 'center' },
  total: { fontFamily: polices.chiffres, fontSize: 18, color: nuit.doux, textAlign: 'center' },
  split: { flexDirection: 'row', alignItems: 'center', gap: espace(2), paddingVertical: espace(2), borderBottomWidth: 1, borderColor: nuit.bordure },
  splitNom: { flex: 1, minWidth: 0, fontFamily: polices.texte, fontSize: 14, color: nuit.texteClair },
  splitTemps: { fontFamily: polices.chiffres, fontSize: 15, color: nuit.texte },
  splitEcart: { fontFamily: polices.texteMoyen, fontSize: 12, minWidth: 92, textAlign: 'right' },
});
