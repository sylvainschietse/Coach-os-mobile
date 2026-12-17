// Coque reprise de l'app d'origine : en-tête sombre à ligne rouge, onglets coach (`wellness-tabs`),
// sous-navigation (`premium-subnav`), menu CRM (`wellness-sidebar` / sélecteur « Rubrique »),
// barre du bas client (`client-bottom-nav`), hero, statistiques et états vides.
import { ChevronDown, ChevronRight, Eye, type LucideIcon } from '@/ui/icones';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, type PressableStateCallbackType, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePression } from '@/lib/usePression';

import { useHauteurClavier } from './clavier';
import { arrondi, couleurs, espace, espacementTitre, nuit, polices, type Univers } from './theme';
import { useUnivers } from './univers';
import { etatA11y } from '@/lib/accessibilite';

/** Fond sombre sous la lueur de l'en-tête et des scènes. */
const FOND_SCENE = '#15161B';

/** Survol souris (web) : absent des types natifs de Pressable. */
const survol = (e: PressableStateCallbackType) => !!(e as { hovered?: boolean }).hovered;

/** Monogramme C·O (C blanc, O rouge), lisible sur l'en-tête sombre. */
export function Logo({ blanc }: { blanc?: boolean }) {
  // Sur un en-tête rouge, le O rouge disparaîtrait : le monogramme passe tout en blanc.
  const source = blanc ? require('../../assets/images/logo-blanc.png') : require('../../assets/images/logo.png');
  return <Image source={source} accessibilityLabel="Logo CoachGo" style={styles.logo} />;
}

export function EnTete({
  largeur,
  sousTitre,
  badge,
  email,
  droite,
  univers,
  onLogo,
}: {
  largeur: number;
  sousTitre?: string;
  badge?: string;
  email?: string;
  droite?: ReactNode;
  /** Couleur de la page : l'en-tête prend le dégradé de son univers, que la scène de la page prolonge. */
  univers?: Univers;
  /** Toucher le logo ou le nom CoachGo ramène à l'accueil. */
  onLogo?: () => void;
}) {
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const petit = width <= 640;
  return (
    <View style={[styles.entete, { paddingTop: top }, univers && { backgroundColor: FOND_SCENE, backgroundImage: univers.scene, borderBottomWidth: 0 }]}>
      <View style={[styles.enteteLigne, { maxWidth: largeur }, petit && { gap: espace(2) }]}>
        <Pressable
          accessibilityRole={onLogo ? 'button' : undefined}
          accessibilityLabel={onLogo ? 'CoachGo, revenir à l’accueil' : undefined}
          disabled={!onLogo}
          onPress={onLogo}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: espace(sousTitre ? 3 : 2) }}
        >
          <Logo />
          <View>
            <Text style={[styles.marque, { fontSize: petit ? 22 : sousTitre ? 24 : 20 }]}>CoachGo</Text>
            {sousTitre && <Text style={[styles.marqueSous, petit && { letterSpacing: 0.8 }]}>{sousTitre}</Text>}
          </View>
        </Pressable>
        {badge && !petit && (
          <View style={styles.badge}>
            <Text style={styles.badgeTexte}>{badge}</Text>
          </View>
        )}
        <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: petit ? 0 : espace(1) }}>{droite}</View>
      </View>
      {email !== undefined && <Text style={[styles.email, { maxWidth: largeur }, univers && { color: 'rgba(255,255,255,0.75)' }]}>{email}</Text>}
    </View>
  );
}

/** Bouton icône de l'en-tête (minuteur, déconnexion) : toujours un nom accessible. */
export function BoutonIcone({ icone: Icone, nom, onPress }: { icone: LucideIcon; nom: string; onPress: () => void }) {
  const { enCours, presser } = usePression(onPress);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nom}
      {...etatA11y({ busy: enCours })}
      disabled={enCours}
      onPress={presser}
      style={(e) => [styles.boutonIcone, (e.pressed || survol(e)) && { backgroundColor: '#3a3a3a' }]}
    >
      {enCours ? <ActivityIndicator size="small" color={couleurs.blanc} /> : <Icone size={20} color={couleurs.blanc} />}
    </Pressable>
  );
}

/** Commutateur « Aperçu — Coach / Vue client » du header coach. */
export function CommutateurApercu({ valeur, onChange }: { valeur: 'coach' | 'client'; onChange: (v: 'coach' | 'client') => void }) {
  return (
    <View style={styles.apercu}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 }}>
        <Eye size={14} color={nuit.texteTertiaire} />
        <Text style={styles.apercuLibelle}>APERÇU</Text>
      </View>
      {(['coach', 'client'] as const).map((m) => (
        <Pressable
          key={m}
          accessibilityRole="button"
          {...etatA11y({ selected: valeur === m })}
          onPress={() => m !== valeur && onChange(m)}
          style={[styles.apercuBouton, valeur === m && { backgroundColor: couleurs.secondaire }]}
        >
          <Text style={[styles.apercuTexte, valeur === m && { color: couleurs.blanc }]}>{m === 'coach' ? 'Coach' : 'Vue client'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** `court` : libellé plus court pour la barre du bas du téléphone, quand le libellé complet n'y tient pas. */
export type OngletDef<T extends string> = { cle: T; libelle: string; court?: string; icone?: LucideIcon };

/** `wellness-tabs` : onglets coach, l'actif en rouge plein, déroulement horizontal sur téléphone. */
export function OngletsCoach<T extends string>({
  onglets,
  valeur,
  onChange,
  universDe,
}: {
  onglets: OngletDef<T>[];
  valeur: T;
  onChange: (v: T) => void;
  /** Couleur de chaque onglet : l'actif prend le dégradé de son univers. */
  universDe?: (cle: T) => Univers;
}) {
  const petit = useWindowDimensions().width <= 640;
  return (
    <View accessibilityRole="tablist" aria-label="Espaces de travail coach" style={styles.onglets}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
        {onglets.map((o) => {
          const actif = o.cle === valeur;
          return (
            <Pressable
              key={o.cle}
              accessibilityRole="tab"
              {...etatA11y({ selected: actif }, 'tab')}
              aria-selected={actif}
              aria-current={actif ? 'page' : undefined}
              onPress={() => onChange(o.cle)}
              style={[
                styles.onglet,
                { paddingHorizontal: petit ? 13 : 18 },
                actif && { backgroundColor: universDe?.(o.cle).uni ?? couleurs.rouge, backgroundImage: universDe?.(o.cle).degrade },
              ]}
            >
              <Text style={[styles.ongletTexte, { fontSize: petit ? 13 : 14 }, actif && { color: couleurs.blanc }]}>{o.libelle}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * `premium-subnav` : onglet actif blanc à texte rouge sur fond gris clair.
 * `grille` reprend `followup-subnav` (5 colonnes, 3 sur téléphone) et `nutrition-subnav` (5 colonnes).
 */
export function SousNav<T extends string>({
  onglets,
  valeur,
  onChange,
  nom,
  grille,
}: {
  onglets: OngletDef<T>[];
  valeur: T;
  onChange: (v: T) => void;
  nom: string;
  grille?: 'suivi' | 'nutrition';
}) {
  const petit = useWindowDimensions().width <= 640;
  const u = useUnivers();
  const colonnes = grille === 'suivi' ? (petit ? 2 : Math.min(onglets.length, 5)) : 5;
  const bouton = (o: OngletDef<T>, i: number) => {
    // Nombre impair sur deux colonnes : le dernier prend toute la largeur au lieu de rester seul à gauche.
    const seulEnBas = grille === 'suivi' && colonnes === 2 && onglets.length % 2 === 1 && i === onglets.length - 1;
    const actif = o.cle === valeur;
    return (
      <Pressable
        key={o.cle}
        accessibilityRole="tab"
        {...etatA11y({ selected: actif }, 'tab')}
        aria-selected={actif}
        aria-current={actif ? 'page' : undefined}
        onPress={() => onChange(o.cle)}
        style={[
          styles.sousOnglet,
          grille ? { width: seulEnBas ? '100%' : `${100 / colonnes}%`, padding: 3 } : { flexGrow: 1 },
        ]}
      >
        <View style={[styles.sousOngletInterne, grille === 'nutrition' && { paddingHorizontal: 2 }, actif && styles.sousOngletActif]}>
          {o.icone && <o.icone size={11} color={actif ? u.accent : couleurs.texteDoux} style={{ marginBottom: 2 }} />}
          <Text
            style={[
              styles.sousOngletTexte,
              { fontSize: petit ? 12 : 12.8 },
              actif && { color: u.fonce },
            ]}
          >
            {o.libelle}
          </Text>
        </View>
      </Pressable>
    );
  };
  if (grille)
    return (
      <View accessibilityRole="tablist" aria-label={nom} style={[styles.sousNav, { flexDirection: 'row', flexWrap: 'wrap', padding: 3 }]}>
        {onglets.map(bouton)}
      </View>
    );
  return (
    <View accessibilityRole="tablist" aria-label={nom} style={styles.sousNav}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5, flexGrow: 1 }}>
        {onglets.map(bouton)}
      </ScrollView>
    </View>
  );
}

/** Menu CRM : colonne de 220px dès 1 024px (« Vos dossiers »), sélecteur « Rubrique » en dessous. */
export function MenuRubriques<T extends string>({
  rubriques,
  valeur,
  onChange,
  large,
}: {
  rubriques: OngletDef<T>[];
  valeur: T;
  onChange: (v: T) => void;
  large: boolean;
}) {
  const u = useUnivers();
  const active = { backgroundColor: u.uni, backgroundImage: u.degrade };
  // Sur téléphone : une rangée de puces qui défile, plutôt qu'une liste déroulante qui cache les rubriques.
  if (!large)
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {rubriques.map((r) => {
          const actif = r.cle === valeur;
          const Icone = r.icone;
          return (
            <Pressable
              key={r.cle}
              accessibilityRole="button"
              aria-current={actif ? 'page' : undefined}
              onPress={() => onChange(r.cle)}
              style={[styles.puceRubrique, actif && styles.rubriqueActive, actif && active]}
            >
              {Icone && <Icone size={15} color={actif ? couleurs.blanc : couleurs.texteDoux} />}
              <Text style={[styles.rubriqueTexte, actif && { color: couleurs.blanc }]}>{r.libelle}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    );
  return (
    <View style={[styles.sidebar, { width: 220, position: 'sticky' as never, top: 130, gap: 4 }]}>
      <Text style={[styles.libelleSection, { paddingHorizontal: 12, paddingVertical: 8 }]}>Tes dossiers</Text>
      {rubriques.map((r) => {
        const actif = r.cle === valeur;
        const Icone = r.icone;
        return (
          <Pressable
            key={r.cle}
            accessibilityRole="button"
            aria-current={actif ? 'page' : undefined}
            onPress={() => onChange(r.cle)}
            style={(e) => [
              styles.rubrique,
              actif ? [styles.rubriqueActive, active] : survol(e) && { backgroundColor: couleurs.discret },
            ]}
          >
            {Icone && <Icone size={16} color={actif ? couleurs.blanc : couleurs.texteDoux} />}
            <Text style={[styles.rubriqueTexte, actif && { color: couleurs.blanc }]}>{r.libelle}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Équivalent du `<select>` d'origine : libellé, valeur courante, liste en surimpression. */
export function Selecteur<T extends string>({
  libelle,
  options,
  valeur,
  onChange,
  sansLibelle,
}: {
  libelle: string;
  options: OngletDef<T>[];
  valeur: T;
  onChange: (v: T) => void;
  /** Le libellé reste lu par les lecteurs d'écran (aria-label d'origine) sans être affiché. */
  sansLibelle?: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const courante = options.find((r) => r.cle === valeur);
  return (
    <View>
      {!sansLibelle && <Text style={styles.selecteurLibelle}>{libelle}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={libelle} onPress={() => setOuvert(true)} style={styles.selecteur}>
        <Text style={styles.selecteurTexte}>{courante?.libelle ?? '—'}</Text>
        <ChevronDown size={16} color={couleurs.texteDoux} />
      </Pressable>
      <Modal visible={ouvert} transparent animationType="fade" onRequestClose={() => setOuvert(false)}>
        <ListeSelecteur
          libelle={libelle}
          options={options}
          valeur={valeur}
          onFermer={() => setOuvert(false)}
          onChoisir={(cle) => {
            setOuvert(false);
            if (cle !== valeur) onChange(cle);
          }}
        />
      </Modal>
    </View>
  );
}

/**
 * Liste du sélecteur : elle défile quand elle dépasse l'écran (longue liste de clients) et propose une recherche
 * au-delà de 10 choix. Toucher à côté ferme la liste.
 */
function ListeSelecteur<T extends string>({
  libelle,
  options,
  valeur,
  onFermer,
  onChoisir,
}: {
  libelle: string;
  options: OngletDef<T>[];
  valeur: T;
  onFermer: () => void;
  onChoisir: (cle: T) => void;
}) {
  const insets = useSafeAreaInsets();
  const clavier = useHauteurClavier();
  const [recherche, setRecherche] = useState('');
  const simple = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = simple(recherche.trim());
  const visibles = q ? options.filter((r) => simple(r.libelle).includes(q)) : options;
  return (
    <View style={[styles.voile, { paddingTop: insets.top + espace(5), paddingBottom: Math.max(insets.bottom, clavier) + espace(5) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Fermer la liste" style={StyleSheet.absoluteFill} onPress={onFermer} />
      <View accessibilityLabel={libelle} style={[styles.liste, { flexShrink: 1 }]}>
        {options.length > 10 && (
          <TextInput
            accessibilityLabel={`Rechercher : ${libelle}`}
            value={recherche}
            onChangeText={setRecherche}
            placeholder="Rechercher…"
            placeholderTextColor={couleurs.suggestion}
            autoCorrect={false}
            style={styles.listeRecherche}
          />
        )}
        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
          {visibles.map((r) => (
            <Pressable
              key={r.cle}
              accessibilityRole="menuitem"
              onPress={() => onChoisir(r.cle)}
              style={[styles.listeLigne, r.cle === valeur && { backgroundColor: couleurs.rougeClair }]}
            >
              <Text style={[styles.selecteurTexte, r.cle === valeur && { color: couleurs.rouge }]}>{r.libelle}</Text>
            </Pressable>
          ))}
          {!visibles.length && <Text style={[styles.selecteurTexte, { padding: 12, color: couleurs.texteDoux }]}>Aucun résultat.</Text>}
        </ScrollView>
      </View>
    </View>
  );
}

/** Bouton `outline` de shadcn, petite taille, avec icône facultative à droite (↗) ou à gauche. */
export function BoutonContour({
  libelle,
  onPress,
  icone: Icone,
  iconeAGauche,
  nom,
  desactive,
}: {
  libelle?: string;
  onPress: () => void;
  icone?: LucideIcon;
  iconeAGauche?: boolean;
  nom?: string;
  desactive?: boolean;
}) {
  const { enCours, presser } = usePression(onPress);
  // Pendant l'action, la roue remplace l'icône (ou s'ajoute au libellé) : l'appui est visiblement pris en compte.
  const roue = enCours && <ActivityIndicator size="small" color={couleurs.texte} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nom ?? libelle}
      {...etatA11y({ disabled: !!(desactive || enCours), busy: enCours })}
      disabled={desactive || enCours}
      onPress={presser}
      style={(e) => [
        styles.contour,
        !libelle && { width: 44, paddingHorizontal: 0 },
        (survol(e) || e.pressed) && { backgroundColor: couleurs.discret },
        desactive && { opacity: 0.5 },
      ]}
    >
      {Icone && iconeAGauche && (roue || <Icone size={16} color={couleurs.texte} />)}
      {libelle && <Text style={styles.contourTexte}>{libelle}</Text>}
      {Icone && !iconeAGauche ? roue || <Icone size={libelle ? 14 : 16} color={couleurs.texte} /> : !Icone && roue}
    </Pressable>
  );
}

/** Hauteur de la barre du bas (boutons de 60px, marges, trait du haut), sans la zone système. */
const HAUTEUR_BARRE = 72;

/**
 * Marge à laisser sous le contenu d'un écran qui a la barre du bas : la barre flotte par-dessus la page, et sur
 * Android elle s'allonge de la zone des boutons système. Sans cette marge, le bas de la page reste caché dessous.
 */
export function useMargeBarre(enPlus = espace(6)) {
  const { bottom } = useSafeAreaInsets();
  return HAUTEUR_BARRE + bottom + enPlus;
}

/** `client-bottom-nav` : cinq entrées toujours visibles, au moins 60px, trait rouge de 18 × 3px sur l'actif. */
export function BarreClient<T extends string>({
  onglets,
  valeur,
  onChange,
  universDe,
  nom = 'Navigation de l’espace client',
}: {
  onglets: OngletDef<T>[];
  valeur: T;
  onChange: (v: T) => void;
  /** L'onglet actif prend la couleur de son univers (fond pâle, trait, icône). */
  universDe?: (cle: T) => Univers;
  /** Nom lu par les lecteurs d'écran (la même barre sert à l'espace coach). */
  nom?: string;
}) {
  const { bottom } = useSafeAreaInsets();
  // À six boutons et plus (espace coach), le texte rétrécit un peu pour tenir sur un téléphone étroit.
  const serre = onglets.length > 5;
  return (
    <View accessibilityRole="tablist" aria-label={nom} style={[styles.barre, { paddingBottom: bottom }]}>
      <View style={styles.barreLigne}>
        {onglets.map((o) => {
          const actif = o.cle === valeur;
          const Icone = o.icone;
          const u = universDe?.(o.cle);
          const teinte = u?.accent ?? couleurs.rouge;
          return (
            <Pressable
              key={o.cle}
              accessibilityRole="tab"
              {...etatA11y({ selected: actif }, 'tab')}
              aria-selected={actif}
              aria-current={actif ? 'page' : undefined}
              // Toucher l'onglet ouvert ramène à son début (Progrès : la page des cartes).
              onPress={() => onChange(o.cle)}
              aria-label={o.libelle}
              style={[styles.barreBouton, serre && styles.barreBoutonSerre, actif && { backgroundColor: u?.clair ?? 'rgba(195, 24, 30, 0.065)' }]}
            >
              {actif && <View style={[styles.barreTrait, { backgroundColor: teinte, backgroundImage: u?.degrade }]} />}
              {Icone && <Icone size={20} color={actif ? teinte : couleurs.texteDoux} />}
              <Text numberOfLines={1} style={[styles.barreTexte, { fontSize: serre ? 11 : 12 }, actif && { color: u?.fonce ?? couleurs.rouge, fontFamily: polices.texteGras }, serre && { letterSpacing: -0.3 }]}>
                {o.court ?? o.libelle}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * `premium-hero` devenu la « scène » de la page : dégradé de la couleur de l'univers (le même que l'en-tête), lueur
 * douce en haut à gauche, kicker et titre display en blanc. Les actions à droite restent des boutons clairs.
 */
export function Hero({
  kicker,
  titre,
  sousTitre,
  droite,
  children,
  compact,
}: {
  kicker: string;
  titre: string;
  sousTitre?: string;
  droite?: ReactNode;
  children?: ReactNode;
  /** Bandeau réduit sur téléphone (onglets autres qu'« Aujourd'hui ») : l'action du jour reste dans le premier écran. */
  compact?: boolean;
}) {
  const petit = useWindowDimensions().width <= 640;
  const serre = compact && petit;
  const u = useUnivers();
  const t = serre ? 28 : petit ? 36 : 42;
  return (
    <View style={[styles.hero, { padding: serre ? 16 : petit ? 20 : 26, backgroundColor: FOND_SCENE, backgroundImage: u.scene }]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.heroLueur]} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: espace(3) }}>
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Text style={[styles.heroKicker, { color: u.kickerScene }]}>{kicker}</Text>
          <TitreDisplay taille={t} style={{ marginTop: 6, color: couleurs.blanc } as never}>{titre}</TitreDisplay>
          {sousTitre && !serre && <Text style={styles.heroSous}>{sousTitre}</Text>}
        </View>
        {droite}
      </View>
      {children}
    </View>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  const u = useUnivers();
  return <Text style={[styles.kicker, { color: u.cle === 'rouge' ? couleurs.rouge : u.fonce }]}>{children}</Text>;
}

/** H1 `font-display` : clamp(2.3rem, 4vw, 3rem), interligne 1.05. */
export function TitreDisplay({ children, style, taille }: { children: ReactNode; style?: StyleProp<ViewStyle>; taille?: number }) {
  const { width } = useWindowDimensions();
  const t = taille ?? Math.min(48, Math.max(36.8, width * 0.04));
  return (
    <Text accessibilityRole="header" style={[{ fontFamily: polices.titre, fontSize: t, lineHeight: t * 1.05, letterSpacing: espacementTitre(t), color: couleurs.texte }, style as never]}>
      {children}
    </Text>
  );
}

/** En-tête de rubrique CRM : la même scène colorée que les pages client (kicker, titre, sous-titre, action à droite). */
export function EnTeteRubrique({ kicker, titre, sousTitre, action }: { kicker: string; titre: string; sousTitre?: string; action?: ReactNode }) {
  return (
    <View style={{ marginBottom: espace(6) }}>
      <Hero kicker={kicker} titre={titre} sousTitre={sousTitre} droite={action} />
    </View>
  );
}

/** Carte chiffrée cliquable de la Vue d'ensemble. */
export function Stat({ libelle, valeur, onPress, style }: { libelle: string; valeur: string; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `${libelle} : ${valeur}` : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={(e) => [styles.stat, survol(e) && { borderColor: couleurs.rougeMarque }, style]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
        <Text style={{ flex: 1, fontSize: 12, fontFamily: polices.texte, color: couleurs.texteDoux }}>{libelle}</Text>
        {onPress && <ChevronRight size={14} color={couleurs.texteDoux} />}
      </View>
      {/* Une seule ligne : un montant comme « 1 540 € » ne se coupe plus en deux, la taille s'adapte à la tuile. */}
      <Text style={styles.statValeur} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
        {valeur}
      </Text>
    </Pressable>
  );
}

/** `premium-empty` : bordure pointillée, texte centré. */
export function Vide({ titre, texte, icone: Icone, children }: { titre: string; texte?: string; icone?: LucideIcon; children?: ReactNode }) {
  return (
    <View style={styles.vide}>
      {Icone && <Icone size={32} color={couleurs.texteDoux} style={{ alignSelf: 'center' }} />}
      <Text style={styles.videTitre}>{titre}</Text>
      {texte && <Text style={styles.videTexte}>{texte}</Text>}
      {children}
    </View>
  );
}

/** Rubrique dont l'écran d'origine n'est pas encore repris : on le dit, sans fausse donnée. */
export function NonRepris({ ecran, lot, detail }: { ecran: string; lot: number; detail?: string }) {
  return (
    <Vide
      titre={`${ecran} : pas encore repris`}
      texte={`Cet écran sera reconstruit au lot ${lot} à partir de l’app d’origine.${detail ? ' ' + detail : ''} Rien n’est affiché ici tant qu’il n’est pas branché sur les vraies données.`}
    />
  );
}

export function LibelleSection({ children }: { children: ReactNode }) {
  return <Text style={styles.libelleSection}>{children}</Text>;
}

/** Bandeau des données de démonstration : toujours visible, jamais confondu avec un vrai dossier. */
export function BandeauDemo() {
  return (
    <View style={styles.demo}>
      <Text style={styles.demoTexte}>Données de démonstration, fictives et stockées sur cet appareil.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  logo: { width: 48, height: 48 },
  entete: {
    backgroundColor: '#18191D',
    backgroundImage: 'linear-gradient(110deg, #111216, #202126)',
    borderBottomWidth: 2,
    borderBottomColor: couleurs.rougeMarque,
    boxShadow: '0 6px 24px rgba(17, 17, 17, 0.07)',
    zIndex: 20,
  } as ViewStyle,
  enteteLigne: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: espace(3),
    paddingHorizontal: espace(4),
    paddingVertical: espace(3),
  },
  marque: { fontFamily: polices.titre, color: couleurs.blanc, letterSpacing: espacementTitre(24) },
  marqueSous: { fontFamily: polices.texte, fontSize: 12, letterSpacing: 1.8, textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' },
  badge: { borderWidth: 1, borderColor: '#687384', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  badgeTexte: { color: '#E0E5EB', fontSize: 12, fontFamily: polices.texteGras },
  email: { width: '100%', alignSelf: 'center', paddingHorizontal: espace(4), paddingBottom: espace(2), fontSize: 12, fontFamily: polices.texte, color: nuit.texteTertiaire },
  boutonIcone: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  apercu: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#454545',
    backgroundColor: 'rgba(255,255,255,0.035)',
  },
  apercuLibelle: { fontSize: 12, fontFamily: polices.texteGras, letterSpacing: 0.4, color: nuit.texteTertiaire },
  apercuBouton: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  apercuTexte: { fontSize: 14, fontFamily: polices.texteMoyen, color: nuit.texteTertiaire },
  onglets: {
    backgroundColor: couleurs.carte,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: 17.6,
    padding: 6.4,
    marginBottom: espace(6),
    boxShadow: '0 4px 16px rgba(21, 21, 21, 0.016)',
  } as ViewStyle,
  onglet: { minHeight: 44, borderRadius: 12.8, justifyContent: 'center' },
  ongletTexte: { fontFamily: polices.texteMoyen, color: couleurs.texteDoux },
  sousNav: { backgroundColor: couleurs.discret, borderRadius: 16, padding: 5.6 },
  sousOnglet: { minHeight: 44 },
  sousOngletInterne: { flex: 1, minHeight: 44, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  sousOngletActif: { backgroundColor: couleurs.carte, boxShadow: '0 2px 8px rgba(17, 17, 17, 0.027)' } as ViewStyle,
  sousOngletTexte: { fontFamily: polices.texteMoyen, color: couleurs.texteDoux, textAlign: 'center' },
  sidebar: {
    backgroundColor: couleurs.carte,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: 19.2,
    padding: 11.2,
    alignSelf: 'flex-start',
    boxShadow: '0 4px 20px rgba(17, 17, 17, 0.012)',
  } as ViewStyle,
  contour: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: couleurs.saisie,
    borderRadius: arrondi.controle,
    backgroundColor: couleurs.carte,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'flex-start',
  },
  contourTexte: { fontSize: 14, fontFamily: polices.texteMoyen, color: couleurs.texte },
  selecteurLibelle: { marginBottom: 8, fontSize: 12, fontFamily: polices.texteMoyen, color: couleurs.texteDoux },
  selecteur: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: couleurs.saisie,
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: couleurs.carte,
  },
  selecteurTexte: { fontSize: 14, fontFamily: polices.texte, color: couleurs.texte },
  voile: { flex: 1, backgroundColor: 'rgba(17,18,22,0.35)', justifyContent: 'center', padding: espace(5) },
  liste: { backgroundColor: couleurs.carte, borderRadius: 20, padding: 8, maxWidth: 420, width: '100%', alignSelf: 'center' },
  listeRecherche: {
    minHeight: 44,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: couleurs.saisie,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontFamily: polices.texte,
    fontSize: 15,
    color: couleurs.texte,
  },
  listeLigne: { minHeight: 46, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' },
  libelleSection: { fontSize: 12, fontFamily: polices.texteGras, textTransform: 'uppercase', letterSpacing: 1.15, color: couleurs.texteDoux },
  rubrique: { minHeight: 46, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  puceRubrique: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.carte,
  },
  rubriqueActive: { backgroundColor: couleurs.rouge, boxShadow: '0 3px 12px rgba(215, 25, 32, 0.125)' } as ViewStyle,
  rubriqueTexte: { fontSize: 14, fontFamily: polices.texteMoyen, color: couleurs.texteDoux },
  barre: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    borderTopWidth: 1,
    borderTopColor: couleurs.bordure,
    backgroundColor: 'rgba(255,255,255,0.97)',
    backdropFilter: 'blur(16px)',
    boxShadow: '0 -4px 30px rgba(17, 17, 17, 0.03)',
  } as ViewStyle,
  barreLigne: { width: '100%', maxWidth: 896, alignSelf: 'center', flexDirection: 'row' },
  barreBouton: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    marginVertical: 4.8,
    marginHorizontal: 2.4,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 12,
  },
  barreBoutonSerre: { marginHorizontal: 1, paddingHorizontal: 1 },
  barreTrait: { position: 'absolute', top: 3.2, width: 18, height: 3, borderRadius: 99, backgroundColor: couleurs.rouge },
  barreTexte: { fontFamily: polices.texteMoyen, color: couleurs.texteDoux },
  hero: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: arrondi.hero + 6,
    gap: espace(4),
    boxShadow: '0 14px 30px -18px rgba(17, 18, 22, 0.55)',
  } as ViewStyle,
  heroLueur: { backgroundImage: 'radial-gradient(circle at 0% 0%, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 60%)' } as ViewStyle,
  heroKicker: { fontSize: 12, fontFamily: polices.texteGras, letterSpacing: 2, textTransform: 'uppercase' },
  heroSous: { marginTop: 8, fontSize: 14, lineHeight: 20, fontFamily: polices.texte, color: 'rgba(255,255,255,0.84)' },
  kicker: { fontSize: 12, fontFamily: polices.texteGras, letterSpacing: 1.75, textTransform: 'uppercase', color: couleurs.rouge },
  stat: {
    flexGrow: 1,
    flexBasis: 200,
    padding: 20,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: 16,
    backgroundColor: couleurs.carte,
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
  } as ViewStyle,
  statValeur: { marginTop: 12, fontSize: 30, fontFamily: polices.texteGras, color: couleurs.texte, fontVariant: ['tabular-nums'] },
  vide: {
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: couleurs.bordure,
    borderRadius: 18.4,
    backgroundColor: couleurs.carte,
    gap: 8,
  },
  videTitre: { textAlign: 'center', fontSize: 16, fontFamily: polices.texteGras, color: couleurs.texte },
  videTexte: { textAlign: 'center', fontSize: 13.6, lineHeight: 20, fontFamily: polices.texte, color: couleurs.texteDoux },
  demo: { borderRadius: 12, borderWidth: 1, borderColor: 'rgba(195, 24, 30, 0.2)', backgroundColor: 'rgba(195, 24, 30, 0.05)', padding: 12 },
  demoTexte: { fontSize: 13, fontFamily: polices.texteMoyen, color: couleurs.rougeTexte },
});
