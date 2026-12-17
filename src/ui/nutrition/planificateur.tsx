// RecipePlanner.tsx d'origine (N02, N03) : les 200 recettes avec filtres et fiche détaillée (versions, remplacements
// de protéines à équivalence, portions), la semaine du client (proposition automatique, portions, enregistrement
// versionné) et la liste de courses. Ajout : quand le coach a composé la semaine (onglet Nutrition coach), elle
// s'affiche en lecture seule et la liste de courses en est tirée.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Check, ChefHat, ChevronLeft, ChevronRight, FileText, Flame, Leaf, MessageCircle, Minus, Plus, RefreshCw, Replace, Send, ShoppingBasket, SlidersHorizontal, Timer, Trash2 } from '@/ui/icones';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { nutrition, type DonneesNutrition } from '@/data/nutrition';
import { IDS_PAR_TITRE, PHOTOS_RECETTES } from '@/data/nutrition/photos-recettes';
import correspondance from '@/data/nutrition/recettes-uuid.json';
import { plansRepas } from '@/data/plan-repas';
import { applySwaps, proteinEquivalent, replacementFoods, replacementOptions } from '@/domain/nutrition/operations';
import {
  compatible,
  dateAt,
  dietFits,
  excluded,
  generateWeek,
  grocery,
  mealLabels,
  monday,
  multiply,
  norm,
  preferred,
  preparationFor,
  proteinRich,
  recipeOptions,
  recipes,
  REGIMES_SANS,
  round,
  slotLabels,
  total,
  targetNutrition,
  variantOf,
  versionVegetale,
  weekShift,
  type Meal,
  type Nutrition,
  type Plan,
  type Recipe,
  type Slot,
  type Swap,
} from '@/domain/nutrition/recettes';
import {
  cocheesValides,
  estPlacard,
  FOYER_SEUL,
  lireCochees,
  lireFoyer,
  partDuPlat,
  portionsFoyer,
  separerPlacard,
  texteFoyer,
  texteListeCourses,
  type Foyer,
} from '@/domain/nutrition/courses';
import { listeCoursesHtml } from '@/domain/nutrition/courses-pdf';
import { CALORIES, dansLeTemps, dansLesCalories, parMoment, TEMPS, THEMES_RECETTES } from '@/domain/nutrition/themes-recettes';
import { GOUTS, lireOptionsSemaine, STYLES, type OptionsSemaine } from '@/domain/nutrition/options-semaine';
import { joursDuPlan, joursDuPlanCoach, periodeSemaine, planRepasHtml } from '@/domain/nutrition/plan-pdf';
import { ouvrirPdf } from '@/lib/pdf';
import { policeTitrePdf } from '@/lib/police-pdf';
import { alternativesRepas } from '@/domain/nutrition/remplacement';
import { detailEtape, ingredientsDesEtapes, quantiteTexte, seCuitEnEntier, texteConservation, texteTemps } from '@/domain/nutrition/fiche';
import { totalJour, type PlanRepas } from '@/domain/plan-repas';
import type { MomentRepas } from '@/domain/types';
import { brouillonsOuverts, demanderSortie, ecrireBrouillon, lireBrouillon } from '@/lib/brouillon';
import { nouvelId } from '@/lib/identifiant';
import { ouvrirLien } from '@/lib/ouvrir-lien';
import { roleWeb } from '@/lib/role-web';

import { BoutonContour, Selecteur } from '../coque';
import { CaseACocher, Modale, Repliable, Saisie } from '../crm/dossier';
import { Action, Confirmation, Etat, ts } from '../entrainement/commun';
import { Puce, Puces } from '../composants';
import { couleurs, polices } from '../theme';
import { BatchCooking, SeanceDeLaSemaine } from './batch';
import { Bloc, choixPortions, doux, Lien, Valeurs } from './commun';
import { etatA11y } from '@/lib/accessibilite';

const blank = (): Plan => Array.from({ length: 7 }, () => []);
const SLOTS = Object.entries(slotLabels).map(([cle, libelle]) => ({ cle: cle as Slot, libelle }));
const CUISINES = [{ cle: '', libelle: 'Toutes les cuisines' }, ...Array.from(new Set(recipes.map((r) => r.cuisineGroup))).sort().map((c) => ({ cle: c, libelle: c }))];
const REGIMES = [
  { cle: '', libelle: 'Tous' },
  { cle: 'vegetarien', libelle: 'Végétarien' },
  { cle: 'vegan', libelle: 'Vegan' },
  { cle: 'pescetarien', libelle: 'Pescétarien' },
];
const planValide = (p: unknown): p is Plan =>
  Array.isArray(p) &&
  p.length === 7 &&
  p.every(
    (d) =>
      Array.isArray(d) &&
      d.length <= 12 &&
      d.every((m) => !!variantOf(m as Meal) && typeof (m as Meal).portions === 'number' && (m as Meal).portions >= 0.125 && (m as Meal).portions <= 4),
  );

// Semaine du coach (plans_repas) : ses recettes viennent des 200 recettes importées (identifiants uuid v5).
const ORIGINE = correspondance as Record<string, string>;
// Nom d'un ingrédient sous une étape : le nom du produit, en minuscule (« farine de blé »).
const nomCourt = (i: { foodName?: string; label: string }) => {
  const t = i.foodName || i.label;
  return t.charAt(0).toLowerCase() + t.slice(1);
};
// Et dans l'autre sens, pour retrouver la photo d'une recette (rangée par uuid).
const UUID_DE = Object.fromEntries(Object.entries(ORIGINE).map(([uuid, cle]) => [cle, uuid]));
// Les recettes maison CoachGo n'ont pas d'uuid : leur photo est rangée sous leur identifiant.
const photoDe = (id: string): number | undefined => PHOTOS_RECETTES[UUID_DE[id]] ?? PHOTOS_RECETTES[id];
// Recette du plan du coach : rangée par uuid, ou retrouvée par son titre pour une copie personnelle.
const photoPlan = (r: { recetteId: string; titre: string }): number | undefined =>
  PHOTOS_RECETTES[r.recetteId] ?? PHOTOS_RECETTES[IDS_PAR_TITRE[r.titre.trim()]];

// Miniature au-dessus d'un plat de la journée, pour donner envie.
function Miniature({ source }: { source?: number }) {
  if (!source) return null;
  return (
    <View style={{ width: '100%', aspectRatio: 16 / 7, borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(195,24,30,0.05)' }}>
      <Image source={source} accessible={false} contentFit="cover" transition={120} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}
const MOMENT_SLOT: Record<MomentRepas, Slot> = { petit_dejeuner: 'breakfast', dejeuner: 'lunch', diner: 'dinner', collation: 'snack' };
function planDuCoach(p: PlanRepas) {
  const horsCatalogue = new Set<string>();
  const plan: Plan = p.jours.map((jour) =>
    jour.flatMap((r) => {
      const recette = recipes.find((x) => x.id === ORIGINE[r.recetteId]);
      const variantId = r.varianteId ?? recette?.variants.find((v) => v.id === 'original')?.id ?? recette?.variants[0]?.id;
      const meal: Meal | null = recette && variantId ? { recipeId: recette.id, variantId, portions: r.portions, slot: MOMENT_SLOT[r.moment] } : null;
      if (!meal || !variantOf(meal)) {
        horsCatalogue.add(r.titre);
        return [];
      }
      return [meal];
    }),
  );
  return { plan, horsCatalogue: [...horsCatalogue] };
}
// Dernière version lue de chaque semaine, pour la réafficher sans attente quand on revient sur « Ma semaine ».
const cleSemaine = (profilId: string, semaine: string) => `coachos-mealplan:${profilId}:${semaine}`;
const semainesVues = new Map<string, { plan: Plan; coach: PlanRepas | null }>();

// Texte de recherche d'une recette (nom et ingrédients), préparé une fois.
const textesRecherche = new Map<string, string>();
const texteRecherche = (r: Recipe) => {
  let t = textesRecherche.get(r.id);
  if (t === undefined) textesRecherche.set(r.id, (t = norm(r.name + ' ' + r.variants[0].ingredients.map((i) => i.label).join(' '))));
  return t;
};
const versNutrition = (m: { kcal: number; proteines: number; glucides: number; lipides: number }): Nutrition => ({
  kcal: m.kcal,
  protein: m.proteines,
  carbs: m.glucides,
  fat: m.lipides,
});

export function Planificateur({
  data,
  vue,
  onVue,
  onProfil,
}: {
  data: DonneesNutrition;
  vue: 'recettes' | 'semaine';
  onVue: (s: 'recettes' | 'semaine') => void;
  /** Ouvre « Mes objectifs », où le client corrige ce qui bloque le calcul. */
  onProfil?: () => void;
}) {
  const cible = data.objectifCoach || data.calcul.cible;
  const prefs = data.preferences;
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [temps, setTemps] = useState('');
  const [kcal, setKcal] = useState('');
  const [diet, setDiet] = useState('');
  const [rich, setRich] = useState(false);
  const [personal, setPersonal] = useState(true);
  const [limit, setLimit] = useState(24);
  const [swaps, setSwaps] = useState<Swap[]>([]);
  const [formats, setFormats] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [slot, setSlot] = useState<Slot>('lunch');
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [seanceBatch, setSeanceBatch] = useState(false);
  const [variant, setVariant] = useState('original');
  const [portion, setPortion] = useState(1);
  const [week, setWeek] = useState(() => monday());
  const [day, setDay] = useState(0);
  // Semaine déjà vue : elle s'affiche tout de suite, en lecture, pendant que la version à jour arrive.
  const [plan, setPlan] = useState<Plan>(() => semainesVues.get(cleSemaine(data.profilId, monday()))?.plan ?? blank());
  const [coachPlan, setCoachPlan] = useState<PlanRepas | null>(() => semainesVues.get(cleSemaine(data.profilId, monday()))?.coach ?? null);
  const [loading, setLoading] = useState(() => !semainesVues.has(cleSemaine(data.profilId, monday())));
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const [showList, setShowList] = useState(false);
  const [pdfEnCours, setPdfEnCours] = useState(false);
  const [remplacer, setRemplacer] = useState(false);
  // « Remplacer ce repas » : le repas du jour affiché, et les recettes déjà proposées (pour « D’autres idées »).
  const [echange, setEchange] = useState<{ index: number; dejaVues: string[] } | null>(null);
  const [jeton, setJeton] = useState({ n: 0, restaurer: true });
  const version = useRef('');
  const envoi = useRef(nouvelId());
  const sending = useRef(false);
  const key = cleSemaine(data.profilId, week);
  const cleFormats = `coachos-shopping-formats:${data.profilId}`;

  // Filtres changés : on repart des 24 premières recettes.
  const filtres = `${search}|${category}|${cuisine}|${diet}|${rich}|${personal}`;
  const [filtresVus, setFiltresVus] = useState(filtres);
  if (filtresVus !== filtres) {
    setFiltresVus(filtres);
    setLimit(24);
  }

  useEffect(() => {
    let actif = true;
    AsyncStorage.getItem(cleFormats)
      .then((brut) => {
        const raw = JSON.parse(brut || '{}') as Record<string, unknown>;
        if (actif) setFormats(Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'number' && v > 0 && v <= 10000)) as Record<string, number>);
      })
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [cleFormats]);
  const changerFormats = (suivants: Record<string, number>) => {
    setFormats(suivants);
    AsyncStorage.setItem(cleFormats, JSON.stringify(suivants)).catch(() => {});
  };
  // Le reste du foyer qui mange les mêmes repas : les courses (et le PDF) en tiennent compte, pas les portions du client.
  const cleFoyer = `coachos-foyer:${data.profilId}`;
  const [foyer, setFoyer] = useState<Foyer>(FOYER_SEUL);
  useEffect(() => {
    let actif = true;
    AsyncStorage.getItem(cleFoyer)
      .then((brut) => actif && setFoyer(lireFoyer(brut)))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [cleFoyer]);
  const changerFoyer = (f: Foyer) => {
    setFoyer(f);
    AsyncStorage.setItem(cleFoyer, JSON.stringify(f)).catch(() => {});
  };

  // Options de la semaine (goût du petit-déjeuner et des collations, style) : gardées sur le téléphone.
  const cleOptions = `coachos-options-semaine:${data.profilId}`;
  const [opts, setOpts] = useState<OptionsSemaine>(() => lireOptionsSemaine(null, prefs));
  useEffect(() => {
    let actif = true;
    AsyncStorage.getItem(cleOptions)
      .then((brut) => actif && setOpts(lireOptionsSemaine(brut, prefs)))
      .catch(() => {});
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleOptions]);
  const changerOpts = (o: Partial<OptionsSemaine>) => {
    const suivantes = { ...opts, ...o };
    setOpts(suivantes);
    AsyncStorage.setItem(cleOptions, JSON.stringify(suivantes)).catch(() => {});
  };

  useEffect(() => {
    let actif = true;
    (async () => {
      try {
        const [r, c] = await Promise.all([nutrition.semaine(data.profilId, week), plansRepas.plan(data.profilId, week)]);
        semainesVues.set(key, { plan: r.plan, coach: c && c.jours.some((j) => j.length) ? c : null });
        const draft = jeton.restaurer ? await lireBrouillon<{ plan: Plan; version: string; envoiId: string }>(key) : null;
        if (!actif) return;
        version.current = r.version;
        envoi.current = nouvelId();
        setPlan(r.plan);
        setCoachPlan(c && c.jours.some((j) => j.length) ? c : null);
        setDirty(false);
        setError('');
        setNotice('');
        if (draft && planValide(draft.plan)) {
          setPlan(draft.plan);
          version.current = draft.version;
          envoi.current = draft.envoiId;
          setDirty(true);
          // Repris de l'appareil, pas encore retouché : déjà sauvegardé, il ne déclenche pas « Saisie non enregistrée ».
          ecrireBrouillon(key, draft, false);
          setNotice('Brouillon récupéré : enregistre ta semaine.');
        }
        setReady(true);
      } catch (e) {
        if (actif) setError(e instanceof Error ? e.message : 'Planning indisponible');
      } finally {
        if (actif) setLoading(false);
      }
    })();
    return () => {
      actif = false;
      brouillonsOuverts.delete(key);
    };
  }, [data.profilId, week, key, jeton]);

  const actualiser = () =>
    demanderSortie(() => {
      ecrireBrouillon(key, null);
      setLoading(true);
      setReady(false);
      setJeton((j) => ({ n: j.n + 1, restaurer: false }));
    }, [key]);

  const change = (next: Plan) => {
    // Tant que la semaine à jour n'est pas arrivée, on n'écrit rien par-dessus.
    if (!ready) return;
    setPlan(next);
    setDirty(true);
    setError('');
    ecrireBrouillon(key, { plan: next, version: version.current, envoiId: envoi.current });
  };
  const save = async () => {
    if (sending.current || !ready) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const r = await nutrition.enregistrerSemaine(data.profilId, week, plan, version.current, envoi.current);
      setPlan(r.plan);
      semainesVues.set(key, { plan: r.plan, coach: coachPlan });
      version.current = r.version;
      envoi.current = nouvelId();
      setDirty(false);
      ecrireBrouillon(key, null);
      setNotice('Semaine enregistrée et disponible dans la nutrition du client et du coach.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const mois = new Date(`${week}T12:00:00Z`).getUTCMonth() + 1;
  const options = (r: Recipe) =>
    recipeOptions(r).filter((v) => (!diet || dietFits(v, diet)) && (!rich || proteinRich(v)) && dansLesCalories(v.macros.kcal, kcal) && (!personal || compatible(r, v, prefs, mois)));
  // Le tri des 200 recettes ne sert qu'à l'onglet Recettes : « Ma semaine » s'ouvre sans l'attendre. Chaque recette est
  // évaluée une seule fois (et non à chaque comparaison du tri), ce qui coûtait plusieurs secondes sur téléphone.
  const enRecettes = vue === 'recettes';
  // Tous les filtres sauf le moment du repas : les puces du haut montrent combien chaque moment garde de recettes.
  const tousMoments = useMemo(() => {
    if (!enRecettes) return [];
    const s = norm(search);
    const lignes: { r: Recipe; score: number }[] = [];
    for (const r of recipes) {
      if ((cuisine && r.cuisineGroup !== cuisine) || !dansLeTemps(r.minutes, temps) || (s && !texteRecherche(r).includes(s))) continue;
      const o = recipeOptions(r).filter(
        (v) => (!diet || dietFits(v, diet)) && (!rich || proteinRich(v)) && dansLesCalories(v.macros.kcal, kcal) && (!personal || compatible(r, v, prefs, mois)),
      );
      if (o.length) lignes.push({ r, score: personal ? Math.max(...o.map((v) => preferred(v, prefs))) : 0 });
    }
    return lignes.sort((a, b) => b.score - a.score).map((l) => l.r);
  }, [enRecettes, search, cuisine, temps, kcal, diet, rich, personal, prefs, mois]);
  const list = category ? tousMoments.filter((r) => r.meal === category) : tousMoments;
  const moments = useMemo(() => parMoment(tousMoments), [tousMoments]);

  const open = (r: Recipe, v?: string, p = 1, index: number | null = null) => {
    setSwaps(index !== null ? plan[day][index].swaps || [] : !v ? options(r)[0]?.presetSwaps || [] : []);
    setEditing(index);
    setSlot(
      index !== null
        ? plan[day][index].slot || 'lunch'
        : r.meal === 'sucre' || r.meal === 'sale'
          ? 'breakfast'
          : r.meal === 'collation'
            ? 'snack'
            : plan[day].some((m) => m.slot === 'lunch')
              ? 'dinner'
              : 'lunch',
    );
    setSelected(r);
    setVariant(v || options(r)[0]?.id || 'original');
    setPortion(p);
  };
  const baseV = selected?.variants.find((x) => x.id === variant) || selected?.variants[0];
  let v = baseV;
  let swapError = '';
  if (selected && baseV) {
    try {
      v = applySwaps(selected, baseV, swaps);
    } catch (e) {
      swapError = e instanceof Error ? e.message : 'Remplacement indisponible';
    }
  }
  const parEtape = selected && v ? ingredientsDesEtapes(selected, v) : [];
  const entier = !!selected && seCuitEnEntier(selected);
  const add = () => {
    if (!selected || !v || !ready || busy || swapError) return;
    if (editing === null && plan[day].length >= 12) {
      setError('Maximum de 12 éléments par jour.');
      return;
    }
    const item: Meal = { recipeId: selected.id, variantId: v.id, portions: portion, slot, ...(swaps.length ? { swaps } : {}) };
    const next = plan.map((d, i) => (i === day ? (editing === null ? [...d, item] : d.map((m, j) => (j === editing ? item : m))) : d));
    change(next);
    setNotice((editing === null ? 'Ajouté au ' : 'Repas mis à jour pour le ') + dateAt(week, day) + '. Enregistre la semaine.');
    setSelected(null);
    onVue('semaine');
  };
  const generate = () => {
    try {
      if (!cible || !ready) return;
      const r = generateWeek({ ...prefs, ...opts }, cible, week);
      change(r.plan);
      setNotice(r.note);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Génération impossible');
    }
  };
  const update = (index: number, p: number) => change(plan.map((d, i) => (i === day ? d.map((m, j) => (j === index ? { ...m, portions: p } : m)) : d)));
  const remove = (index: number) => change(plan.map((d, i) => (i === day ? d.filter((_, j) => j !== index) : d)));
  const shift = (n: number) =>
    demanderSortie(() => {
      const suivante = weekShift(week, n);
      const dejaVue = semainesVues.get(cleSemaine(data.profilId, suivante));
      if (dejaVue) {
        setPlan(dejaVue.plan);
        setCoachPlan(dejaVue.coach);
      }
      setLoading(!dejaVue);
      setReady(false);
      setJeton((j) => ({ n: j.n + 1, restaurer: true }));
      setWeek(suivante);
    }, [key]);
  const targetN = cible ? targetNutrition(cible) : null;
  const colonnes = width >= 1024 ? 3 : width >= 640 ? 2 : 1;
  const largeurCarte = Math.min(320, width - 72);
  const carte = (r: Recipe, largeur?: number) => {
    const choice = options(r)[0];
    return (
      <Pressable
        key={r.id}
        accessibilityRole="button"
        accessibilityLabel={r.name}
        onPress={() => open(r)}
        style={(e) => [
          ts.carte,
          { borderRadius: 16, padding: 16, gap: 0, ...(largeur ? { width: largeur } : { width: colonnes === 1 ? '100%' : `${100 / colonnes - 2}%`, flexGrow: 1 }) },
          (e as { hovered?: boolean }).hovered && { borderColor: couleurs.rouge },
        ]}
      >
        {photoDe(r.id) ? (
          <View style={{ marginBottom: 12, aspectRatio: 16 / 10, width: '100%', borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(195,24,30,0.05)' }}>
            <Image source={photoDe(r.id)} accessible={false} contentFit="cover" transition={120} style={{ width: '100%', height: '100%' }} />
          </View>
        ) : (
          <View style={{ marginBottom: 12, aspectRatio: 16 / 10, width: '100%', borderRadius: 12, backgroundColor: 'rgba(195,24,30,0.05)', alignItems: 'center', justifyContent: 'center' }}>
            <ChefHat size={48} color="rgba(195,24,30,0.3)" />
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flexShrink: 1, borderRadius: 999, backgroundColor: 'rgba(195,24,30,0.1)', paddingHorizontal: 8, paddingVertical: 4 }}>
            <Text style={{ fontFamily: polices.texteGras, fontSize: 12, textTransform: 'uppercase', color: couleurs.rouge }}>{r.cuisine}</Text>
          </View>
          <Text style={doux}>{r.minutes || '—'} min</Text>
        </View>
        <Text style={[ts.titre, { marginTop: 12, marginBottom: 4 }]}>{r.name}</Text>
        <Text style={[doux, { marginBottom: 12 }]}>
          {r.meals.map((m) => mealLabels[m]).join(' · ')}
          {choice.id !== 'original' || choice.presetSwaps ? ' · ' + choice.label : ''}
        </Text>
        <View style={{ marginTop: 'auto' }}>
          <Valeurs n={choice.macros} />
          <Text style={[doux, { marginTop: 12 }]}>
            {r.cuisine}
            {choice.diet !== 'omnivore' ? ' · ' + (choice.diet === 'vegan' ? 'Vegan' : 'Végétarien') : ''}
          </Text>
        </View>
      </Pressable>
    );
  };
  const duCoach = coachPlan ? planDuCoach(coachPlan) : null;
  const semaineCourses = duCoach ? duCoach.plan : plan;
  const totalDuJour = (i: number) => (coachPlan ? versNutrition(totalJour(coachPlan.jours[i])) : total(plan[i]));

  // Le plan de la semaine affichée (celui du coach s'il existe) en PDF A4, avec la liste de courses : à imprimer
  // ou à envoyer (WhatsApp, mail) depuis le partage du téléphone.
  const exporterPdf = async () => {
    setPdfEnCours(true);
    setError('');
    try {
      const html = planRepasHtml(
        {
          prenom: data.nom,
          periode: periodeSemaine(week),
          jours: coachPlan ? joursDuPlanCoach(coachPlan) : joursDuPlan(plan, week),
          objectif: targetN ? { kcal: targetN.kcal, proteines: targetN.protein, glucides: targetN.carbs, lipides: targetN.fat } : null,
          courses: grocery(semaineCourses, formats, portionsFoyer(foyer)).map((c) => ({ libelle: c.label, achat: c.purchase, placard: estPlacard(c) })),
          horsCatalogue: duCoach?.horsCatalogue ?? [],
          auteur: coachPlan ? 'coach' : 'client',
        },
        { police: await policeTitrePdf() },
      );
      await ouvrirPdf(html, `Plan de repas · ${data.nom}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF impossible pour le moment.');
    } finally {
      setPdfEnCours(false);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      {!!error && (
        <View style={{ borderRadius: 12, borderWidth: 1, borderColor: 'rgba(195,24,30,0.3)', padding: 12, gap: 8 }}>
          <Etat erreur={error} />
          <View style={{ alignSelf: 'flex-start' }}>
            <Action petit variante="contour" libelle="Actualiser" desactive={loading || busy} onPress={actualiser} />
          </View>
        </View>
      )}
      {!!notice && (
        <View {...roleWeb('status')} style={{ borderRadius: 12, backgroundColor: 'rgba(195,24,30,0.05)', padding: 12 }}>
          <Text style={ts.texte}>{notice}</Text>
        </View>
      )}
      {vue === 'recettes' ? (
        <>
          <Bloc>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ChefHat size={20} color={couleurs.rouge} />
              <View style={{ flexShrink: 1 }}>
                <Text style={ts.titre}>{recipes.length} recettes · cuisines du monde</Text>
                <Text style={doux}>Des idées notées par les lecteurs, à adapter à tes objectifs.</Text>
              </View>
            </View>
            <Saisie libelle="Rechercher une recette ou un ingrédient" placeholder="Poulet, porridge, lentilles…" valeur={search} onChange={setSearch} />
            <View style={{ flexDirection: width >= 640 ? 'row' : 'column', gap: 8 }}>
              <View style={{ flex: width >= 640 ? 1 : undefined }}>
                <Selecteur libelle="Temps" options={TEMPS} valeur={temps} onChange={setTemps} />
              </View>
              <View style={{ flex: width >= 640 ? 1 : undefined }}>
                <Selecteur libelle="Calories par portion" options={CALORIES} valeur={kcal} onChange={setKcal} />
              </View>
              <View style={{ flex: width >= 640 ? 1 : undefined }}>
                <Selecteur libelle="Famille de cuisine" options={CUISINES} valeur={cuisine} onChange={setCuisine} />
              </View>
              <View style={{ flex: width >= 640 ? 1 : undefined }}>
                <Selecteur libelle="Régime" options={REGIMES} valeur={diet} onChange={setDiet} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
              <CaseACocher libelle="Riche en protéines" valeur={rich} onChange={setRich} />
              <CaseACocher libelle="Mes préférences enregistrées" valeur={personal} onChange={setPersonal} />
            </View>
            <Text style={doux}>
              {list.length} recettes correspondent{personal ? ' · régime, ingrédients exclus, préparation, saison et budget indicatif' : ''}. « Riche en
              protéines » : au moins 20 % de l’énergie et 10 g par portion.
            </Text>
            <Repliable resume="Sources, photos et estimations">
              <View style={{ gap: 8 }}>
                <Text style={[doux, { color: couleurs.texte }]}>
                  Chaque recette source a une note d’au moins 4/5 et au moins 10 avis relevés le 12 octobre 2026. Ces avis concernent la recette
                  originale, pas nos adaptations. Les préparations sont reformulées en français dans chaque fiche. Les photos d’illustration de l’app
                  d’origine n’ont pas été fournies : les photos affichées sont des illustrations créées pour CoachGo, pas celles des sources.
                </Text>
                <Text style={[doux, { color: couleurs.texte }]}>
                  Les recettes maison CoachGo sont écrites pour l’appli, sans source extérieure : leurs calories et macros sont calculées
                  ingrédient par ingrédient avec Ciqual 2025.
                </Text>
                <Text style={[doux, { color: couleurs.texte }]}>
                  Les calories et macros originales sont celles de l’éditeur. Les adaptations sont estimées par différence à partir de Ciqual 2025 ; les
                  quantités en cuillères et millilitres peuvent être approximatives. Les poudres utilisent les étiquettes précises indiquées dans la
                  variante.
                </Text>
                <Text style={[doux, { color: couleurs.texte }]}>
                  Les exclusions textuelles sont des filtres par mots clés, pas une vérification exhaustive des allergies. Vérifie les ingrédients, les
                  produits composés, leurs étiquettes et les traces. La saison est indicative pour la France métropolitaine ; le budget est une estimation
                  par type d’ingrédient, sans relevé de prix.
                </Text>
                <Lien url="https://doi.org/10.57745/RDMHWY">Anses · Ciqual 2025, licence Etalab 2.0</Lien>
              </View>
            </Repliable>
          </Bloc>
          {(!search.trim() || /batch|cooking|menu/i.test(search)) && <BatchCooking largeur={width} onOuvrirRecette={(r) => open(r)} />}
          {moments.length > 1 && (
            <Puces>
              <Puce libelle={`Tout · ${tousMoments.length}`} actif={!category} onPress={() => setCategory('')} />
              {moments.map((g) => (
                <Puce
                  key={g.theme.cle}
                  libelle={`${g.theme.nom} · ${g.recettes.length}`}
                  actif={category === g.theme.cle}
                  onPress={() => {
                    setCategory(category === g.theme.cle ? '' : g.theme.cle);
                    setLimit(24);
                  }}
                />
              ))}
            </Puces>
          )}
          {category || moments.length < 2 ? (
            <View style={{ gap: 12 }}>
              {category && <EnTeteMoment cle={category} nombre={list.length} />}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{list.slice(0, limit).map((r) => carte(r))}</View>
            </View>
          ) : (
            // Comme les newsletters : un moment du repas par rangée qui défile ; « Tout voir » ouvre la grille du moment.
            moments.map((g) => (
              <View key={g.theme.cle} style={{ gap: 12 }}>
                <EnTeteMoment cle={g.theme.cle} nombre={g.recettes.length} onToutVoir={g.recettes.length > PAR_RANGEE ? () => setCategory(g.theme.cle) : undefined} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
                  {g.recettes.slice(0, PAR_RANGEE).map((r) => carte(r, largeurCarte))}
                </ScrollView>
              </View>
            ))
          )}
          {!list.length && (
            <Bloc>
              <Text style={ts.texte}>
                Aucune recette avec ces filtres. Change les catégories ou consulte le catalogue complet en décochant « Mes préférences enregistrées ».
              </Text>
            </Bloc>
          )}
          {(category || moments.length < 2) && list.length > limit && <Action variante="contour" libelle={`Voir plus de recettes (${list.length - limit} restantes)`} onPress={() => setLimit(limit + 24)} />}
        </>
      ) : (
        <>
          <Bloc>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <BoutonContour icone={ChevronLeft} nom="Semaine précédente" desactive={loading || busy} onPress={() => shift(-1)} />
              <View style={{ alignItems: 'center', flexShrink: 1 }}>
                <Text style={ts.titre}>Ma semaine</Text>
                <Text style={[doux, { textAlign: 'center' }]}>
                  Du {dateAt(week, 0)} au {dateAt(week, 6)}
                </Text>
              </View>
              <BoutonContour icone={ChevronRight} nom="Semaine suivante" desactive={loading || busy} onPress={() => shift(1)} />
            </View>
            {coachPlan ? (
              <Text style={ts.texte}>
                Ton coach a composé cette semaine : elle s’affiche telle qu’il l’a enregistrée, en lecture seule. La liste de courses en est tirée.
              </Text>
            ) : (
              <>
                <OptionsDeLaSemaine opts={opts} repas={prefs.repas} sans={prefs.sans ?? []} onChange={changerOpts} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Action
                    icone={Flame}
                    libelle="Proposer mes 7 jours"
                    desactive={!ready || busy || !cible}
                    onPress={() => (plan.some((d) => d.length) ? setRemplacer(true) : generate())}
                  />
                  <Action icone={Plus} variante="contour" libelle="Choisir une recette" desactive={!ready || busy} onPress={() => onVue('recettes')} />
                  <Action icone={RefreshCw} variante="contour" nom="Actualiser le planning" desactive={loading || busy} onPress={actualiser} />
                </View>
                {!cible && (
                  <>
                    <Text style={doux}>
                      {data.enregistre && data.calcul.raison
                        ? `La proposition automatique a besoin de tes calories du jour, et elles ne sont pas calculées : ${data.calcul.raison} Corrige-le dans Mes objectifs ou demande des objectifs au coach. Tu peux aussi choisir tes recettes manuellement.`
                        : 'Enregistre ton profil ou demande des objectifs au coach pour activer la proposition automatique. Tu peux choisir tes recettes manuellement.'}
                    </Text>
                    {onProfil && <Action icone={SlidersHorizontal} variante="contour" libelle="Ouvrir Mes objectifs" desactive={busy} onPress={onProfil} />}
                  </>
                )}
                <Text style={doux}>
                  La proposition utilise les préférences enregistrées et {prefs.repas} repas par jour. Les totaux restent estimés et peuvent être ajustés.
                  Seule une semaine enregistrée est partagée avec le coach.
                </Text>
              </>
            )}
          </Bloc>
          {loading ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={couleurs.texteDoux} />
              <Text style={ts.texte}>Chargement de la semaine…</Text>
            </View>
          ) : (
            (ready || semainesVues.has(key)) && (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
                  {Array.from({ length: 7 }, (_, i) => (
                    <View key={i} style={{ width: width >= 640 ? `${100 / 7}%` : '25%', padding: 4 }}>
                      <Pressable
                        accessibilityRole="button"
                        {...etatA11y({ selected: day === i })}
                        onPress={() => setDay(i)}
                        style={{
                          minHeight: 64,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: day === i ? couleurs.rouge : couleurs.bordure,
                          backgroundColor: day === i ? 'rgba(195,24,30,0.1)' : couleurs.carte,
                          paddingHorizontal: 4,
                          paddingVertical: 8,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ fontFamily: polices.texteGras, fontSize: 12, textAlign: 'center', color: day === i ? couleurs.rouge : couleurs.texte }}>{dateAt(week, i)}</Text>
                        <Text style={{ marginTop: 4, fontFamily: polices.texte, fontSize: 12, color: day === i ? couleurs.rouge : couleurs.texte }}>
                          {Math.round(totalDuJour(i).kcal)} kcal
                        </Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
                <Bloc>
                  <Text style={ts.titreChamp}>
                    Total du {dateAt(week, day)} {targetN ? '· objectif sous chaque valeur' : ''}
                  </Text>
                  <Valeurs n={totalDuJour(day)} cible={targetN} />
                  {targetN && (coachPlan ? coachPlan.jours[day].length > 0 : plan[day].length > 0) && (
                    <Text style={doux}>
                      Écart : {Math.round(totalDuJour(day).kcal - targetN.kcal) > 0 ? '+' : ''}
                      {Math.round(totalDuJour(day).kcal - targetN.kcal)} kcal · P {round(totalDuJour(day).protein - targetN.protein)} g · G{' '}
                      {round(totalDuJour(day).carbs - targetN.carbs)} g · L {round(totalDuJour(day).fat - targetN.fat)} g.
                    </Text>
                  )}
                </Bloc>
                {coachPlan
                  ? coachPlan.jours[day].map((r) => (
                      <Bloc key={r.id}>
                        <Miniature source={photoPlan(r)} />
                        <Text style={[ts.kicker, { fontSize: 12 }]}>{slotLabels[MOMENT_SLOT[r.moment]]}</Text>
                        <Text style={ts.titre}>{r.titre}</Text>
                        <Text style={doux}>{r.portions.toLocaleString('fr-FR')} portion(s) · choisie par ton coach</Text>
                        <Valeurs n={versNutrition(r.macros)} />
                      </Bloc>
                    ))
                  : plan[day].map((m, index) => {
                      const r = recipes.find((x) => x.id === m.recipeId)!;
                      const mv = variantOf(m)!;
                      const vegetale = versionVegetale(r, m, mv);
                      return (
                        <Bloc key={index}>
                          <Pressable accessibilityRole="button" accessibilityLabel={'Voir ' + r.name} onPress={() => open(r, m.variantId, m.portions, index)}>
                            <Miniature source={photoDe(r.id)} />
                          </Pressable>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                            <Pressable accessibilityRole="button" style={{ flexShrink: 1 }} onPress={() => open(r, m.variantId, m.portions, index)}>
                              <Text style={[ts.kicker, { fontSize: 12 }]}>
                                {m.slot ? slotLabels[m.slot] : mealLabels[r.meal]}
                                {m.slot === 'lunch' && day > 0 && plan[day - 1].some((x) => x.slot === 'dinner' && x.recipeId === m.recipeId) ? ' · restes d’hier soir' : ''}
                              </Text>
                              <Text style={[ts.titre, { marginTop: 4 }]}>{r.name}</Text>
                              {!!vegetale && <Text style={[doux, { marginTop: 4, color: couleurs.texte, fontFamily: polices.texteGras }]}>{vegetale}</Text>}
                              {m.slot === 'dinner' && day < 6 && plan[day + 1].some((x) => x.slot === 'lunch' && x.recipeId === m.recipeId) && (
                                <Text style={[doux, { marginTop: 4, color: couleurs.texte }]}>Cuisine-le en double : les restes font ton déjeuner de demain.</Text>
                              )}
                              <Text style={[doux, { marginTop: 4 }]}>
                                {mv.label} · {r.cuisine}
                              </Text>
                            </Pressable>
                            <Action variante="fantome" icone={Trash2} nom={'Retirer ' + r.name} desactive={busy || !ready} onPress={() => remove(index)} />
                          </View>
                          <View style={{ alignSelf: 'flex-start' }}>
                            <Action
                              petit
                              variante="contour"
                              icone={Replace}
                              libelle="Remplacer ce repas"
                              nom={'Remplacer ' + r.name + ' par un repas aux macros proches'}
                              desactive={busy || !ready}
                              onPress={() => setEchange({ index, dejaVues: [] })}
                            />
                          </View>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                            <View style={{ minWidth: 120 }}>
                              <Selecteur libelle="Portions" options={choixPortions(m.portions)} valeur={String(m.portions)} onChange={(p) => update(index, Number(p))} />
                            </View>
                            {!compatible(r, mv, prefs, mois) && <Text style={[doux, { color: couleurs.rouge }]}>À revoir avec tes préférences actuelles.</Text>}
                          </View>
                          <Valeurs n={multiply(mv.macros, m.portions)} />
                        </Bloc>
                      );
                    })}
                {!(coachPlan ? coachPlan.jours[day].length : plan[day].length) && (
                  <View style={{ borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: couleurs.bordure, padding: 24, alignItems: 'center', gap: 12 }}>
                    <Text style={[ts.texte, { color: couleurs.texteDoux }]}>Aucun repas prévu ce jour.</Text>
                    {!coachPlan && <Action variante="contour" libelle="Choisir dans les recettes" onPress={() => onVue('recettes')} />}
                  </View>
                )}
                {!coachPlan && (
                  <Action
                    libelle={busy ? 'Enregistrement…' : dirty ? 'Enregistrer ma semaine' : 'Semaine enregistrée'}
                    chargement={busy}
                    desactive={!dirty || busy}
                    onPress={save}
                  />
                )}
                <Action
                  variante="contour"
                  icone={ShoppingBasket}
                  libelle={`${showList ? 'Masquer' : 'Voir'} la liste de courses`}
                  desactive={!(coachPlan ? coachPlan.jours.some((d) => d.length) : plan.some((d) => d.length))}
                  onPress={() => setShowList(!showList)}
                />
                <Action
                  variante="contour"
                  icone={Timer}
                  libelle="Ma séance batch cooking"
                  nom="Ma séance batch cooking : tout cuisiner la veille, avec le déroulé minute par minute et le rangement"
                  desactive={!semaineCourses.some((d) => d.length)}
                  onPress={() => setSeanceBatch(true)}
                />
                {seanceBatch && (
                  <SeanceDeLaSemaine
                    plan={semaineCourses}
                    autres={portionsFoyer(foyer)}
                    libelleJour={(j) => dateAt(week, j - 1)}
                    onFermer={() => setSeanceBatch(false)}
                  />
                )}
                <Action
                  variante="contour"
                  icone={FileText}
                  libelle={pdfEnCours ? 'Préparation du PDF…' : 'Plan et courses en PDF'}
                  nom="Plan de la semaine et liste de courses en PDF, à imprimer ou envoyer"
                  chargement={pdfEnCours}
                  desactive={pdfEnCours || !(coachPlan ? coachPlan.jours.some((d) => d.length) : plan.some((d) => d.length))}
                  onPress={exporterPdf}
                />
                {showList && (
                  <Courses
                    plan={semaineCourses}
                    formats={formats}
                    onFormats={changerFormats}
                    foyer={foyer}
                    onFoyer={changerFoyer}
                    horsCatalogue={duCoach?.horsCatalogue ?? []}
                    semaine={week}
                    cleCochees={`coachos-courses-cochees:${data.profilId}:${week}`}
                  />
                )}
              </>
            )
          )}
        </>
      )}
      {remplacer && (
        <Confirmation
          titre="Nouvelle proposition"
          texte="Remplacer les recettes de cette semaine par une nouvelle proposition ?"
          action="Remplacer"
          onConfirmer={generate}
          onFermer={() => setRemplacer(false)}
        />
      )}
      {echange && plan[day][echange.index] && (
        <ChoixRemplacement
          repas={plan[day][echange.index]}
          exclues={[...plan[day].map((m) => m.recipeId), ...echange.dejaVues]}
          prefs={prefs}
          mois={mois}
          onAutres={(ids) => setEchange({ ...echange, dejaVues: [...echange.dejaVues, ...ids] })}
          onChoisir={(m, nom) => {
            change(plan.map((d, i) => (i === day ? d.map((x, j) => (j === echange.index ? m : x)) : d)));
            setNotice(`Repas du ${dateAt(week, day)} remplacé par « ${nom} ». Enregistre ta semaine.`);
            setEchange(null);
          }}
          onFermer={() => setEchange(null)}
        />
      )}
      {selected && v && (
        <Modale titre={selected.name} onFermer={() => setSelected(null)}>
          {photoDe(selected.id) && (
            <View style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, overflow: 'hidden' }}>
              <Image source={photoDe(selected.id)} accessible={false} contentFit="cover" transition={120} style={{ width: '100%', height: '100%' }} />
            </View>
          )}
          <Text style={doux}>
            {selected.cuisine} · {selected.minutes} min
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {selected.variants.map((choice) => (
              <Action
                key={choice.id}
                petit
                variante={baseV?.id === choice.id ? 'plein' : 'contour'}
                libelle={choice.label}
                onPress={() => {
                  setVariant(choice.id);
                  setSwaps([]);
                }}
              />
            ))}
          </View>
          <Selecteur
            libelle="Version"
            options={selected.variants.map((x) => ({
              cle: x.id,
              libelle: x.label + (x.diet === 'vegan' ? ' · Vegan' : x.diet === 'vegetarien' ? ' · Végétarien' : ''),
            }))}
            valeur={baseV?.id ?? ''}
            onChange={(id) => {
              setVariant(id);
              setSwaps([]);
            }}
          />
          <View style={{ borderRadius: 12, borderWidth: 1, borderColor: 'rgba(195,24,30,0.25)', backgroundColor: 'rgba(195,24,30,0.05)', padding: 16, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Leaf size={16} color={couleurs.rouge} />
              <Text style={[ts.titreChamp, { fontFamily: polices.texteGras, flexShrink: 1 }]}>Remplacer la viande, le poisson ou les fruits de mer</Text>
            </View>
            {baseV && baseV.ingredients.some((i) => replacementOptions(i, selected).length) ? (
              <>
                <Text style={doux}>
                  Choisis une alternative : sa quantité est calculée automatiquement pour conserver le même apport en protéines. Ingrédients, macros et
                  courses se recalculent. Les quantités ci-dessous correspondent à une portion.
                </Text>
                {baseV.ingredients.map((i, index) => {
                  const choices = replacementOptions(i, selected);
                  const swap = swaps.find((s) => s.ingredientIndex === index);
                  if (!choices.length) return null;
                  return (
                    <View key={index} style={{ marginTop: 8, gap: 8 }}>
                      <Selecteur
                        libelle={i.descriptionFr || i.label}
                        options={[{ cle: '', libelle: 'Garder cet ingrédient' }, ...choices.map((c) => ({ cle: c.id, libelle: c.name }))]}
                        valeur={swap?.foodId || ''}
                        onChange={(foodId) => {
                          const next = swaps.filter((s) => s.ingredientIndex !== index);
                          if (foodId) next.push({ ingredientIndex: index, foodId, grams: proteinEquivalent(i, foodId).grams });
                          setSwaps(next);
                        }}
                      />
                      <Text style={[doux, { fontSize: 12 }]}>
                        Quantité d’origine : {i.proteinApprox ? '≈ ' : ''}
                        {round(i.proteinGrams!)} g comestibles par portion{i.proteinApprox ? ' · poids ou référence nutritionnelle estimés' : ''}.
                      </Text>
                      {swap && (
                        <>
                          <Grammes
                            valeur={swap.grams}
                            onChange={(g) => setSwaps(swaps.map((s) => (s.ingredientIndex === index ? { ...s, grams: g } : s)))}
                          />
                          <Text style={doux}>
                            Équivalence calculée : {Number(proteinEquivalent(i, swap.foodId).grams.toFixed(2))} g pour{' '}
                            {Number(proteinEquivalent(i, swap.foodId).protein.toFixed(2))} g de protéines par portion. Pour {portion} portion(s) :{' '}
                            {Number((swap.grams * portion).toFixed(2))} g de cet aliment.
                          </Text>
                          <Pressable
                            accessibilityRole="button"
                            style={{ alignSelf: 'flex-start', minHeight: 28, justifyContent: 'center' }}
                            onPress={() => setSwaps(swaps.map((s) => (s.ingredientIndex === index ? { ...s, grams: proteinEquivalent(i, s.foodId).grams } : s)))}
                          >
                            <Text style={{ fontFamily: polices.texteMoyen, fontSize: 12, color: couleurs.rouge, textDecorationLine: 'underline' }}>
                              Recalculer l’équivalence protéique
                            </Text>
                          </Pressable>
                          <Text style={[doux, { color: couleurs.texte }]}>{replacementFoods[swap.foodId].cook}</Text>
                        </>
                      )}
                    </View>
                  );
                })}
              </>
            ) : (
              <Text style={doux}>
                Cette version ne contient pas de protéine animale avec une quantité suffisamment précisée pour ce remplacement. Les autres versions
                disponibles restent dans « Version ».
              </Text>
            )}
            {!!swapError && <Etat erreur={swapError} />}
            {swaps.length > 0 && !swapError && (
              <Text style={[doux, { color: couleurs.texte }]}>
                Version obtenue : {v.diet === 'vegan' ? 'végétalienne' : v.diet === 'vegetarien' ? 'végétarienne' : 'contient encore un ingrédient animal'}. Les
                valeurs sont estimées à partir des références Ciqual ; vérifie la composition des produits.
              </Text>
            )}
          </View>
          <Selecteur libelle="Nombre de portions" options={choixPortions(portion)} valeur={String(portion)} onChange={(p) => setPortion(Number(p))} />
          <Valeurs n={multiply(v.macros, portion)} />
          {portionsFoyer(foyer) > 0 && (
            <View style={{ borderRadius: 8, backgroundColor: 'rgba(195,24,30,0.05)', padding: 12, gap: 4 }}>
              <Text style={ts.titreChamp}>
                À cuisiner pour tout le foyer : {(portion + portionsFoyer(foyer)).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} portions ({texteFoyer(foyer).replace('Pour toi', 'toi')})
              </Text>
              <Text style={[doux, { color: couleurs.texte }]}>
                Ta part : {partDuPlat(portion, portionsFoyer(foyer))} % du plat. Pèse le plat cuit et prends-en {partDuPlat(portion, portionsFoyer(foyer))} % (par
                exemple {Math.round((partDuPlat(portion, portionsFoyer(foyer)) * 1000) / 100)} g sur 1 kg) : tes calories et macros ci-dessus restent justes.
              </Text>
            </View>
          )}
          <Text style={doux}>
            1 portion = 1/{selected.yield} de la recette source ({selected.sourceYield}). Les quantités précises sont recalculées ; les dosages libres sont à
            ajuster au goût. Les ingrédients en conserve indiquent le poids net avant égouttage. Les garnitures facultatives peuvent modifier les macros.
          </Text>
          {v.adapted && (
            <View style={{ borderRadius: 8, backgroundColor: 'rgba(195,24,30,0.05)', padding: 12 }}>
              <Text style={[doux, { color: couleurs.texte }]}>
                Adaptation proposée, non évaluée par les avis de la recette source. Macros estimées ; texture et goût à ajuster.
              </Text>
            </View>
          )}
          <View>
            <Text style={ts.titre}>Ingrédients{portionsFoyer(foyer) > 0 ? ' · pour tout le foyer' : ''}</Text>
            {v.ingredients.map((i, n) => (
              <View key={n} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderTopWidth: n ? 1 : 0, borderTopColor: couleurs.bordure }}>
                <View style={{ flexShrink: 1 }}>
                  <Text style={ts.texte}>{i.foodName || i.descriptionFr || i.label}</Text>
                  {(!!i.purchaseBasis && i.purchaseBasis !== 'quantité des ingrédients') || i.amountApprox ? (
                    <Text style={[doux, { fontSize: 12, marginTop: 2 }]}>
                      {[i.purchaseBasis !== 'quantité des ingrédients' && i.purchaseBasis, i.amountApprox && 'quantité estimée'].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                </View>
                <Text style={[ts.texte, { flexShrink: 0 }]}>{i.quantity === null ? 'À ajuster' : quantiteTexte(i, portion + portionsFoyer(foyer))}</Text>
              </View>
            ))}
          </View>
          <View style={{ gap: 12 }}>
            <Text style={ts.titre}>Préparation · étape par étape</Text>
            {parEtape.some((l) => l.length) && (
              <Text style={doux}>
                {entier
                  ? `Sous chaque étape : les ingrédients à sortir, pour la recette entière (${selected.sourceYield} parts) : elle se cuit en une fois.`
                  : 'Sous chaque étape : les ingrédients à sortir, pesés pour tes portions.'}
              </Text>
            )}
            {!v.steps && !!selected.etapes && <Text style={doux}>{texteTemps(selected.etapes)}</Text>}
            {preparationFor(selected, v, entier ? Math.max(selected.yield, portion + portionsFoyer(foyer)) : portion + portionsFoyer(foyer)).map((step, index) => {
              const etape = v.steps ? undefined : selected.etapes?.[index];
              const aSortir = parEtape[index] ?? [];
              return (
                <View key={index} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: couleurs.rouge, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: polices.texteGras, fontSize: 12, color: couleurs.blanc }}>{index + 1}</Text>
                  </View>
                  <View style={{ flexShrink: 1, paddingTop: 4, gap: 2 }}>
                    <Text style={[ts.texte, { lineHeight: 22 }]}>{step}</Text>
                    {aSortir.length > 0 && (
                      <View style={{ marginTop: 4, borderRadius: 8, backgroundColor: couleurs.discret, paddingHorizontal: 10, paddingVertical: 6, gap: 2 }}>
                        {aSortir.map((i, k) => (
                          <Text key={k} style={[ts.texte, { fontSize: 14 }]}>
                            <Text style={{ fontFamily: polices.texteGras }}>
                              {quantiteTexte(i, entier ? Math.max(selected.yield, portion + portionsFoyer(foyer)) : portion + portionsFoyer(foyer))}
                            </Text>{' '}
                            {nomCourt(i)}
                          </Text>
                        ))}
                      </View>
                    )}
                    {!!etape && !!detailEtape(etape) && <Text style={[doux, { fontSize: 12 }]}>{detailEtape(etape)}</Text>}
                  </View>
                </View>
              );
            })}
            {!!selected.conservation && (
              <View style={{ borderRadius: 8, backgroundColor: couleurs.discret, padding: 12, gap: 4 }}>
                <Text style={ts.titreChamp}>Conservation et réchauffage</Text>
                <Text style={ts.texte}>{texteConservation(selected.conservation, !!selected.etapes?.some((e) => e.type === 'cuisson' || e.type === 'four'))}</Text>
              </View>
            )}
            {v.notes.map((n, i) => (
              <View key={i} style={{ borderRadius: 8, backgroundColor: couleurs.discret, padding: 12 }}>
                <Text style={ts.texte}>{n}</Text>
              </View>
            ))}
            {selected.source ? (
              <Lien url={selected.source} icone>{`Source et avis · ${selected.sourceName}`}</Lien>
            ) : (
              <Text style={doux}>
                {selected.guidePage
                  ? `Recette du guide Nutrition sportive végétale (page ${selected.guidePage}) : calories et macros du guide.`
                  : 'Recette maison CoachGo : calories et macros calculées avec la table Ciqual 2025.'}
              </Text>
            )}
          </View>
          <Text style={doux}>
            Allergènes repérés : {Array.from(new Set(v.ingredients.flatMap((i) => i.allergens))).join(', ') || 'aucun repéré'}. Vérifier les produits et les
            traces ; cette liste n’est pas une certification.
          </Text>
          {!compatible(selected, v, prefs, mois) && <Text style={[doux, { color: couleurs.rouge }]}>Cette version ne correspond pas à toutes tes préférences enregistrées.</Text>}
          {coachPlan ? (
            <Text style={doux}>Ton coach a composé cette semaine : elle ne se modifie pas ici.</Text>
          ) : (
            <>
              {editing === null ? (
                <Selecteur
                  libelle="Ajouter au jour"
                  options={Array.from({ length: 7 }, (_, i) => ({ cle: String(i), libelle: dateAt(week, i) }))}
                  valeur={String(day)}
                  onChange={(d) => setDay(Number(d))}
                />
              ) : (
                <View style={{ gap: 4 }}>
                  <Text style={ts.titreChamp}>Jour du repas</Text>
                  <Text style={ts.texte}>{dateAt(week, day)}</Text>
                </View>
              )}
              <Selecteur libelle="Repas" options={SLOTS} valeur={slot} onChange={setSlot} />
              <Action
                icone={Plus}
                libelle={editing === null ? 'Ajouter à ma semaine' : 'Mettre à jour ce repas'}
                desactive={!ready || busy || !!swapError || excluded(v, prefs.allergies, true)}
                onPress={add}
              />
              {excluded(v, prefs.allergies, true) && <Text style={[doux, { color: couleurs.rouge }]}>Un allergène indiqué dans ton profil est repéré dans cette version.</Text>}
              {loading && <Text style={doux}>Chargement du planning…</Text>}
            </>
          )}
        </Modale>
      )}
    </View>
  );
}

/** Trois recettes du même moment de repas, aux macros proches, pour remplacer un repas de la semaine. */
function ChoixRemplacement({
  repas,
  exclues,
  prefs,
  mois,
  onAutres,
  onChoisir,
  onFermer,
}: {
  repas: Meal;
  exclues: string[];
  prefs: DonneesNutrition['preferences'];
  mois: number;
  onAutres: (ids: string[]) => void;
  onChoisir: (m: Meal, nom: string) => void;
  onFermer: () => void;
}) {
  const origine = recipes.find((r) => r.id === repas.recipeId);
  const base = variantOf(repas);
  const cle = exclues.join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const liste = useMemo(() => alternativesRepas(repas, prefs, { exclues, mois }), [repas, prefs, mois, cle]);
  return (
    <Modale titre="Remplacer ce repas" onFermer={onFermer}>
      {origine && base && (
        <Text style={doux}>
          À la place de « {origine.name} » ({Math.round(base.macros.kcal * repas.portions)} kcal) : des recettes du même moment de la journée, adaptées
          à tes préférences, avec des portions ajustées pour garder des macros proches.
        </Text>
      )}
      {liste.length === 0 && (
        <Text style={ts.texte}>Plus d’autre recette compatible avec tes préférences pour ce repas. Tu peux en choisir une dans les recettes.</Text>
      )}
      {liste.map((a) => (
        <View key={a.recipe.id} style={{ borderRadius: 14, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.carte, padding: 12, gap: 8 }}>
          <Miniature source={photoDe(a.recipe.id)} />
          <Text style={ts.titre}>{a.recipe.name}</Text>
          <Text style={doux}>
            {a.meal.portions.toLocaleString('fr-FR')} portion(s) · {a.recipe.minutes || '—'} min ·{' '}
            {a.ecartKcal === 0 ? 'mêmes calories' : `${a.ecartKcal > 0 ? '+' : ''}${a.ecartKcal} kcal`}
          </Text>
          <Valeurs n={a.macros} />
          <Action petit icone={Replace} libelle="Choisir ce repas" nom={'Choisir ' + a.recipe.name} onPress={() => onChoisir(a.meal, a.recipe.name)} />
        </View>
      ))}
      {liste.length > 0 && <Action variante="contour" icone={RefreshCw} libelle="D’autres idées" onPress={() => onAutres(liste.map((a) => a.recipe.id))} />}
    </Modale>
  );
}

/** Quantité de remplacement (g par portion, ajustable) : le texte saisi reste tel quel, la valeur suit dès qu'elle est un nombre. */
function Grammes({ valeur, onChange }: { valeur: number; onChange: (g: number) => void }) {
  const [texte, setTexte] = useState(String(Number(valeur.toFixed(2))));
  const [vu, setVu] = useState(valeur);
  if (vu !== valeur) {
    setVu(valeur);
    if (Number(texte.replace(',', '.')) !== valeur) setTexte(String(Number(valeur.toFixed(2))));
  }
  return (
    <View style={{ gap: 4 }}>
      <Text style={doux}>Quantité de remplacement (g par portion, ajustable)</Text>
      <TextInput
        accessibilityLabel="Quantité de remplacement (g par portion, ajustable)"
        value={texte}
        inputMode="decimal"
        keyboardType="decimal-pad"
        onChangeText={(t) => {
          setTexte(t);
          onChange(Number(t.replace(',', '.')));
        }}
        style={{ minHeight: 44, borderWidth: 1, borderColor: couleurs.saisie, borderRadius: 11, paddingHorizontal: 12, fontFamily: polices.texte, fontSize: 14, color: couleurs.texte, backgroundColor: couleurs.carte }}
      />
    </View>
  );
}

function Courses({
  plan,
  formats,
  onFormats,
  foyer,
  onFoyer,
  horsCatalogue,
  semaine,
  cleCochees,
}: {
  plan: Plan;
  formats: Record<string, number>;
  onFormats: (f: Record<string, number>) => void;
  foyer: Foyer;
  onFoyer: (f: Foyer) => void;
  horsCatalogue: string[];
  semaine: string;
  cleCochees: string;
}) {
  const items = grocery(plan, formats, portionsFoyer(foyer));
  const { aAcheter, placard } = separerPlacard(items);
  // Articles déjà dans le panier : gardés sur le téléphone, semaine par semaine.
  const [enregistrees, setEnregistrees] = useState<{ cle: string; liste: string[] }>({ cle: '', liste: [] });
  const [copie, setCopie] = useState(false);
  useEffect(() => {
    let actif = true;
    AsyncStorage.getItem(cleCochees)
      .then((brut) => actif && setEnregistrees({ cle: cleCochees, liste: lireCochees(brut) }))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [cleCochees]);
  // Semaine changée : les cases de l'ancienne semaine ne s'affichent pas le temps de lire la nouvelle.
  const cochees = cocheesValides(items, enregistrees.cle === cleCochees ? enregistrees.liste : []);
  const pris = new Set(cochees);
  const changerCochees = (suivantes: string[]) => {
    setEnregistrees({ cle: cleCochees, liste: suivantes });
    AsyncStorage.setItem(cleCochees, JSON.stringify(suivantes)).catch(() => {});
  };
  const basculer = (cle: string) => changerCochees(pris.has(cle) ? cochees.filter((c) => c !== cle) : [...cochees, cle]);
  const message = texteListeCourses(items, cochees, semaine);
  const [pdfListe, setPdfListe] = useState(false);
  // La liste seule, jolie, en PDF : à envoyer par WhatsApp (pièce jointe) ou à imprimer.
  const listePdf = async () => {
    setPdfListe(true);
    try {
      const html = listeCoursesHtml(
        { titre: 'Liste de courses', periode: periodeSemaine(semaine), articles: items, cochees, foyer: portionsFoyer(foyer) ? texteFoyer(foyer) : undefined, horsCatalogue },
        { police: await policeTitrePdf() },
      );
      await ouvrirPdf(html, 'Liste de courses');
    } finally {
      setPdfListe(false);
    }
  };
  const copier = async () => {
    await Clipboard.setStringAsync(message);
    setCopie(true);
    setTimeout(() => setCopie(false), 2500);
  };
  const champ = (libelle: string, cle: string, defaut: number, ok: (n: number) => boolean) => (
    <Format libelle={libelle} valeur={formats[cle] || defaut} onChange={(n) => ok(n) && onFormats({ ...formats, [cle]: n })} />
  );
  return (
    <Bloc>
      <Text style={ts.titre}>Courses · toute la semaine</Text>
      <Text style={doux}>
        Achats regroupés pour toute la semaine, avec formats indicatifs modifiables. Les besoins restent distincts selon le produit : cru ou cuit, frais ou
        conserve. Les poids moyens des pièces et les conversions estimées sont signalés ; vérifie le format de ton paquet.
      </Text>
      <Repliable resume={<Text style={ts.titreChamp}>{`${texteFoyer(foyer)} · modifier`}</Text>}>
        <View style={{ gap: 8 }}>
          <Text style={doux}>
            Les autres personnes qui mangent les mêmes repas. Chacune compte une portion normale de la recette, un enfant une demi-portion. Tes portions à
            toi ne changent pas.
          </Text>
          {(['adultes', 'enfants'] as const).map((cle) => (
            <View key={cle} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={[ts.texte, { flex: 1 }]}>{cle === 'adultes' ? 'Adultes en plus de toi' : 'Enfants'}</Text>
              <Action petit variante="contour" icone={Minus} nom={`Un ${cle === 'adultes' ? 'adulte' : 'enfant'} de moins`} desactive={!foyer[cle]} onPress={() => onFoyer({ ...foyer, [cle]: foyer[cle] - 1 })} />
              <Text style={[ts.titreChamp, { minWidth: 20, textAlign: 'center' }]} accessibilityLiveRegion="polite">
                {foyer[cle]}
              </Text>
              <Action petit variante="contour" icone={Plus} nom={`Un ${cle === 'adultes' ? 'adulte' : 'enfant'} de plus`} desactive={foyer[cle] >= 8} onPress={() => onFoyer({ ...foyer, [cle]: foyer[cle] + 1 })} />
            </View>
          ))}
        </View>
      </Repliable>
      {horsCatalogue.length > 0 && (
        <Text style={[doux, { color: couleurs.rouge }]}>
          Non comptées dans la liste, faute de fiche détaillée : {horsCatalogue.join(', ')}.
        </Text>
      )}
      {items.length > 0 && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <View style={{ flexGrow: 1 }}>
              <Action variante="contour" icone={MessageCircle} libelle="Envoyer par WhatsApp" onPress={() => void ouvrirLien(`https://wa.me/?text=${encodeURIComponent(message)}`)} />
            </View>
            <View style={{ flexGrow: 1 }}>
              {Platform.OS !== 'web' ? (
                <Action variante="contour" icone={Send} libelle="Envoyer par SMS ou autre…" onPress={() => void Share.share({ message })} />
              ) : (
                <Action variante="contour" icone={copie ? Check : Send} libelle={copie ? 'Liste copiée' : 'Copier la liste'} onPress={() => void copier()} />
              )}
            </View>
            <View style={{ flexGrow: 1 }}>
              <Action
                variante="contour"
                icone={FileText}
                libelle={pdfListe ? 'Préparation du PDF…' : 'Liste en PDF'}
                nom="Liste de courses en PDF, rangée par rayon, à envoyer ou imprimer"
                desactive={pdfListe}
                onPress={() => void listePdf()}
              />
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <Text style={doux} accessibilityLiveRegion="polite">
              {cochees.length ? `${cochees.length} sur ${items.length} dans le panier` : 'Coche les articles au fur et à mesure de tes achats.'}
            </Text>
            {cochees.length > 0 && <Action variante="fantome" petit libelle="Tout décocher" onPress={() => changerCochees([])} />}
          </View>
        </View>
      )}
      {[aAcheter, placard].map((liste, bloc) => {
        const lignes = (
          <View>
            {liste.map((i, n) => (
              <View key={i.key} style={{ paddingVertical: 12, borderTopWidth: n ? 1 : 0, borderTopColor: couleurs.bordure, gap: 4, opacity: pris.has(i.key) ? 0.55 : 1 }}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${i.label}, ${i.purchase}`}
                  {...etatA11y({ checked: pris.has(i.key) })}
                  onPress={() => basculer(i.key)}
                  style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, minHeight: 32 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, flexShrink: 1 }}>
                    <View
                      style={{
                        width: 22,
                        height: 22,
                        marginTop: 1,
                        borderRadius: 6,
                        borderWidth: 1.5,
                        borderColor: pris.has(i.key) ? couleurs.rouge : couleurs.saisie,
                        backgroundColor: pris.has(i.key) ? couleurs.rouge : couleurs.carte,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {pris.has(i.key) && <Check size={14} color={couleurs.blanc} />}
                    </View>
                    <Text style={[ts.titreChamp, { flexShrink: 1 }, pris.has(i.key) && { textDecorationLine: 'line-through' }]}>{i.label}</Text>
                  </View>
                  <Text
                    style={[
                      { maxWidth: '50%', textAlign: 'right', fontFamily: polices.texteGras, fontSize: 14, color: couleurs.rouge },
                      pris.has(i.key) && { textDecorationLine: 'line-through' },
                    ]}
                  >
                    {i.purchase}
                  </Text>
                </Pressable>
                <Text style={doux}>Besoin total : {i.needed}</Text>
                <Repliable resume={<Text style={doux}>Détail par recette et format d’achat</Text>}>
                  <View style={{ gap: 4 }}>
                    {i.contributions.map((c, j) => (
                      <Text key={j} style={[doux, { color: couleurs.texte }]}>
                        {c.recipe} : {c.unknown ? 'dosage libre' : round(c.amount) + ' ' + c.unit}
                      </Text>
                    ))}
                    {!!i.product?.size && i.product.unit === i.unit && i.product.pack !== 'pièce' &&
                      champ(`Format réel du conditionnement (${i.unit})`, i.key, i.product.size, (v) => v > 0 && v <= 10000)}
                    {!!i.product?.drainedSize && champ('Poids égoutté réel de la boîte (g)', i.key + ':drained', i.product.drainedSize, (v) => v > 0)}
                    {!!i.product?.dryFactor && i.product.dryFactor > 1 &&
                      champ('Multiplicateur de poids après réhydratation (selon l’emballage)', i.key + ':ratio', i.product.dryFactor, (v) => v >= 1 && v <= 10)}
                  </View>
                </Repliable>
              </View>
                ))}
          </View>
        );
        if (!bloc) return <View key="achat">{lignes}</View>;
        if (!liste.length) return null;
        return (
          <Repliable key="placard" resume={<Text style={ts.titreChamp}>{`Placard : à vérifier chez toi (${liste.length})`}</Text>}>
            <View style={{ gap: 4 }}>
              <Text style={doux}>Épices, huiles, sauces, sucre, farine… : ce qu’on a souvent déjà. Coche ce qui te manque.</Text>
              {lignes}
            </View>
          </Repliable>
        );
      })}
    </Bloc>
  );
}

function Format({ libelle, valeur, onChange }: { libelle: string; valeur: number; onChange: (n: number) => void }) {
  const [texte, setTexte] = useState(String(valeur));
  return (
    <View style={{ marginTop: 8 }}>
      <Saisie
        libelle={libelle}
        type="nombre"
        valeur={texte}
        onChange={(t) => {
          setTexte(t);
          onChange(Number(t.replace(',', '.')));
        }}
      />
    </View>
  );
}

/** Choix en boutons arrondis : un seul actif à la fois. */
function Segments<T extends string>({ libelle, options, valeur, onChange }: { libelle: string; options: { cle: T; libelle: string }[]; valeur: T; onChange: (v: T) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[ts.texte, { fontFamily: polices.titre, color: couleurs.texte }]}>{libelle}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={libelle} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const actif = o.cle === valeur;
          return (
            <Pressable
              key={o.cle}
              accessibilityRole="radio"
              {...etatA11y({ checked: actif })}
              onPress={() => onChange(o.cle)}
              style={{
                minHeight: 40,
                justifyContent: 'center',
                paddingHorizontal: 14,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: actif ? couleurs.rouge : couleurs.bordure,
                backgroundColor: actif ? couleurs.rouge : couleurs.carte,
              }}
            >
              <Text style={[ts.texte, { color: actif ? couleurs.blanc : couleurs.texte }]}>{o.libelle}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Avant « Proposer mes 7 jours » : petit-déjeuner et collations sucrés ou salés, et le style de la semaine. */
function OptionsDeLaSemaine({ opts, repas, sans, onChange }: { opts: OptionsSemaine; repas: number; sans: string[]; onChange: (o: Partial<OptionsSemaine>) => void }) {
  const style = STYLES.find((s) => s.cle === opts.style) ?? STYLES[1];
  const regimes = REGIMES_SANS.filter((r) => sans.includes(r.cle)).map((r) => r.libelle);
  return (
    <View style={{ gap: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: couleurs.bordure }}>
      <Segments libelle="Style de ma semaine" options={STYLES} valeur={opts.style} onChange={(v) => onChange({ style: v })} />
      <Text style={doux}>{style.detail}</Text>
      {repas >= 3 && <Segments libelle="Petit-déjeuner" options={GOUTS} valeur={opts.petitDej} onChange={(v) => onChange({ petitDej: v })} />}
      {repas >= 4 && <Segments libelle="Collations" options={GOUTS} valeur={opts.collation} onChange={(v) => onChange({ collation: v })} />}
      <Text style={doux}>
        {regimes.length
          ? `Régimes pris en compte : ${regimes.join(', ')}. Repérés dans les ingrédients, un repère et pas une certification.`
          : 'Sans gluten, sans lactose, pauvre en FODMAP… : à choisir dans Mes objectifs.'}
      </Text>
    </View>
  );
}

/** Recettes montrées par rangée avant « Tout voir ». */
const PAR_RANGEE = 12;

/** En-tête d'un moment du repas, comme celui des catégories de newsletters : filet de couleur, nom, accroche, nombre. */
function EnTeteMoment({ cle, nombre, onToutVoir }: { cle: string; nombre: number; onToutVoir?: () => void }) {
  const t = THEMES_RECETTES.find((x) => x.cle === cle);
  if (!t) return null;
  return (
    <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: t.couleur }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: polices.texteGras, fontSize: 18, color: couleurs.texte }}>{t.nom}</Text>
        <Text style={doux}>{t.accroche}</Text>
      </View>
      {onToutVoir ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Voir les ${nombre} recettes : ${t.nom}`} onPress={onToutVoir} hitSlop={8}>
          <Text style={{ fontFamily: polices.texteGras, fontSize: 14, color: t.couleur }}>Tout voir · {nombre}</Text>
        </Pressable>
      ) : (
        <Text style={{ fontFamily: polices.texteGras, fontSize: 15, color: t.couleur }}>{nombre}</Text>
      )}
    </View>
  );
}
