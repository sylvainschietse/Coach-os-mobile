// Corps et mobilité : masse grasse (plis cutanés, mesures), indices de santé, souplesse et amplitudes.
import { arrondir, asymetrie, niveauMasseGrasse, num, seuils, siri, type ChampTest, type ProfilTest, type ProtocoleTest, type Resultat, type Valeurs } from './types';

const PINCE = ['Une pince à plis cutanés', 'Un crayon dermographique pour marquer les sites'];
const DEROULE_PLIS = [
  'Ton client est debout, détendu. Toutes les mesures se font du côté droit.',
  'Marque chaque site au crayon (le descriptif est sous chaque case).',
  'Pince la peau et la graisse entre le pouce et l’index, 1 cm au-dessus du site, et pose la pince.',
  'Lis la valeur après 2 secondes. Fais 2 mesures par site et garde la moyenne (3 si l’écart dépasse 1 mm).',
];
const CONSEILS_PLIS = ['Mesurer avant l’entraînement, peau sèche, sans crème.', 'Toujours la même personne et la même pince pour comparer d’une fois sur l’autre.'];

const SITES: Record<string, ChampTest> = {
  pectoral: { id: 'pectoral', libelle: 'Pectoral', unite: 'mm', min: 2, max: 60, aide: 'Pli en diagonale, à mi-chemin entre l’aisselle et le mamelon (au tiers chez la femme).' },
  abdominal: { id: 'abdominal', libelle: 'Abdominal', unite: 'mm', min: 3, max: 80, aide: 'Pli vertical, 2 cm à droite du nombril.' },
  cuisse: { id: 'cuisse', libelle: 'Cuisse', unite: 'mm', min: 3, max: 80, aide: 'Pli vertical, à mi-chemin entre le pli de l’aine et la rotule, sur le devant.' },
  triceps: { id: 'triceps', libelle: 'Triceps', unite: 'mm', min: 2, max: 60, aide: 'Pli vertical, à l’arrière du bras, à mi-distance entre l’épaule et le coude.' },
  suprailiaque: { id: 'suprailiaque', libelle: 'Supra-iliaque', unite: 'mm', min: 2, max: 70, aide: 'Pli en diagonale, juste au-dessus de l’os de la hanche, sur le côté.' },
  sousScapulaire: { id: 'sousScapulaire', libelle: 'Sous-scapulaire', unite: 'mm', min: 3, max: 70, aide: 'Pli en diagonale, 2 cm sous la pointe de l’omoplate.' },
  axillaire: { id: 'axillaire', libelle: 'Axillaire', unite: 'mm', min: 2, max: 60, aide: 'Pli vertical, sur le côté du thorax, à hauteur du sternum.' },
  biceps: { id: 'biceps', libelle: 'Biceps', unite: 'mm', min: 1, max: 40, aide: 'Pli vertical, à l’avant du bras, au même niveau que le triceps.' },
  mollet: { id: 'mollet', libelle: 'Mollet', unite: 'mm', min: 2, max: 50, aide: 'Pli vertical, à l’intérieur du mollet, là où il est le plus large.' },
};

const somme = (v: Valeurs, ids: string[]) => {
  let s = 0;
  for (const id of ids) {
    const x = num(v, id);
    if (x === undefined) return undefined;
    s += x;
  }
  return s;
};

function resultatsMasseGrasse(pct: number, p: ProfilTest, sommePlis?: number): Resultat[] {
  const r: Resultat[] = [{ libelle: 'Masse grasse', valeur: arrondir(pct), unite: '%', principal: true, ...niveauMasseGrasse(pct, p.sexe) }];
  if (p.poids) {
    const mg = (p.poids * pct) / 100;
    r.push({ libelle: 'Masse grasse', valeur: arrondir(mg), unite: 'kg' });
    r.push({ libelle: 'Masse maigre', valeur: arrondir(p.poids - mg), unite: 'kg' });
  }
  if (sommePlis !== undefined) r.push({ libelle: 'Somme des plis', valeur: arrondir(sommePlis), unite: 'mm', repere: 'La somme des plis suffit pour suivre l’évolution, sans formule.' });
  return r;
}

const plis = (id: string, nom: string, objectif: string, sitesH: string[], sitesF: string[], densite: (s: number, p: ProfilTest) => number | undefined, source: string, extra: Partial<ProtocoleTest> = {}): ProtocoleTest => {
  const ids = [...new Set([...sitesH, ...sitesF])];
  return {
    id,
    nom,
    famille: 'morpho',
    objectif,
    duree: 10,
    niveau: 'tous',
    materiel: PINCE,
    deroule: sitesH.join() === sitesF.join() ? DEROULE_PLIS : [...DEROULE_PLIS, `Les sites diffèrent : homme (${sitesH.map((s) => SITES[s].libelle.toLowerCase()).join(', ')}), femme (${sitesF.map((s) => SITES[s].libelle.toLowerCase()).join(', ')}). Remplis ceux qui correspondent.`],
    conseils: CONSEILS_PLIS,
    champs: ids.map((s) => ({ ...SITES[s], facultatif: !(sitesH.includes(s) && sitesF.includes(s)) })),
    besoin: ['sexe', 'age', 'poids'],
    mieux: 'bas',
    source,
    calcul: (v, p) => {
      const sites = p.sexe === 'femme' ? sitesF : sitesH;
      const s = somme(v, sites);
      if (s === undefined) return [];
      const d = densite(s, p);
      if (d === undefined) return [];
      return resultatsMasseGrasse(d > 2 ? d : siri(d), p, s);
    },
    ...extra,
  };
};

const age = (p: ProfilTest) => p.age ?? 35;
const femme = (p: ProfilTest) => p.sexe === 'femme';

/** Durnin et Womersley : coefficients par tranche d'âge (somme de 4 plis, log10). */
const DURNIN: Record<'homme' | 'femme', [number, number, number][]> = {
  homme: [[20, 1.162, 0.063], [30, 1.1631, 0.0632], [40, 1.1422, 0.0544], [50, 1.162, 0.07], [200, 1.1715, 0.0779]],
  femme: [[20, 1.1549, 0.0678], [30, 1.1599, 0.0717], [40, 1.1423, 0.0632], [50, 1.1333, 0.0612], [200, 1.1339, 0.0645]],
};

const champ = (id: string, libelle: string, unite: string, min: number, max: number, aide?: string, plus: Partial<ChampTest> = {}): ChampTest => ({ id, libelle, unite, min, max, aide, ...plus });

/** Amplitude articulaire en degrés, à gauche et à droite, avec la norme. */
const amplitude = (id: string, nom: string, objectif: string, deroule: string[], norme: number, materiel = ['Un goniomètre ou l’appli de mesure d’angle']): ProtocoleTest => ({
  id,
  nom,
  famille: 'morpho',
  objectif,
  duree: 5,
  niveau: 'tous',
  materiel,
  deroule: [...deroule, 'Mesure les deux côtés.'],
  conseils: ['Bien bloquer les compensations : c’est l’articulation testée qui bouge, pas le reste du corps.'],
  champs: [champ('angle', 'Angle', '°', 0, 200, undefined, { cotes: true })],
  mieux: 'haut',
  source: 'Normes AAOS',
  calcul: (v) => amplitudeRes(v, norme),
});

export const MORPHO: ProtocoleTest[] = [
  plis('jackson-pollock-3', 'Masse grasse · 3 plis (Jackson-Pollock)', 'Estimer le pourcentage de masse grasse avec 3 plis de peau : rapide et fiable.', ['pectoral', 'abdominal', 'cuisse'], ['triceps', 'suprailiaque', 'cuisse'], (s, p) =>
    femme(p) ? 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * age(p) : 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * age(p), 'Jackson et Pollock, 1978 et 1980'),
  plis('jackson-pollock-4', 'Masse grasse · 4 plis (Jackson-Pollock)', 'Estimer la masse grasse avec 4 plis, sans pince sur le torse.', ['abdominal', 'suprailiaque', 'triceps', 'cuisse'], ['abdominal', 'suprailiaque', 'triceps', 'cuisse'], (s, p) =>
    femme(p) ? 0.29669 * s - 0.00043 * s * s + 0.02963 * age(p) + 1.4072 : 0.29288 * s - 0.0005 * s * s + 0.15845 * age(p) - 5.76377, 'Jackson et Pollock, 1985'),
  plis('jackson-pollock-7', 'Masse grasse · 7 plis (Jackson-Pollock)', 'La mesure la plus complète aux plis : 7 sites sur tout le corps.', ['pectoral', 'axillaire', 'triceps', 'sousScapulaire', 'abdominal', 'suprailiaque', 'cuisse'], ['pectoral', 'axillaire', 'triceps', 'sousScapulaire', 'abdominal', 'suprailiaque', 'cuisse'], (s, p) =>
    femme(p) ? 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * age(p) : 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * age(p), 'Jackson et Pollock, 1978 et 1980', { duree: 15 }),
  plis('durnin-womersley', 'Masse grasse · 4 plis (Durnin-Womersley)', 'La méthode de référence en Europe : 4 plis sur le haut du corps, ajustée selon l’âge.', ['biceps', 'triceps', 'sousScapulaire', 'suprailiaque'], ['biceps', 'triceps', 'sousScapulaire', 'suprailiaque'], (s, p) => {
    const [, c, m] = DURNIN[femme(p) ? 'femme' : 'homme'].find(([lim]) => age(p) < lim)!;
    return c - m * Math.log10(s);
  }, 'Durnin et Womersley, 1974'),
  plis('sloan', 'Masse grasse · 2 plis (Sloan)', 'Estimer la masse grasse avec seulement 2 plis : idéal pour un premier bilan.', ['cuisse', 'sousScapulaire'], ['suprailiaque', 'triceps'], (s, p) => (femme(p) ? 1.0764 - 0.00081 * s : 1.1043 - 0.00133 * s), 'Sloan, 1967'),
  plis('yuhasz', 'Masse grasse · 6 plis (Yuhasz)', 'Une méthode prisée des sportifs : 6 plis, sans tenir compte de l’âge.', ['triceps', 'sousScapulaire', 'suprailiaque', 'abdominal', 'cuisse', 'mollet'], ['triceps', 'sousScapulaire', 'suprailiaque', 'abdominal', 'cuisse', 'mollet'], (s, p) => (femme(p) ? s * 0.1548 + 3.58 : s * 0.1051 + 2.585), 'Yuhasz, 1974'),
  plis('parillo', 'Masse grasse · 9 plis (Parillo)', 'Une estimation simple à partir de 9 plis et du poids : appréciée en musculation.', ['pectoral', 'abdominal', 'cuisse', 'biceps', 'triceps', 'sousScapulaire', 'suprailiaque', 'mollet', 'axillaire'], ['pectoral', 'abdominal', 'cuisse', 'biceps', 'triceps', 'sousScapulaire', 'suprailiaque', 'mollet', 'axillaire'], (s, p) => (p.poids ? (s * 27) / (p.poids * 2.2046) : undefined), 'Parillo', { duree: 15 }),
  plis('slaughter', 'Masse grasse enfant · 2 plis (Slaughter)', 'Estimer la masse grasse d’un enfant ou d’un ado (8-18 ans) avec 2 plis.', ['triceps', 'mollet'], ['triceps', 'mollet'], (s, p) => (femme(p) ? 0.61 * s + 5.1 : 0.735 * s + 1), 'Slaughter, 1988', { niveau: 'enfant' }),
  {
    id: 'imc',
    nom: 'IMC et poids de forme',
    famille: 'morpho',
    objectif: 'Calculer l’indice de masse corporelle : un repère simple, à croiser avec le tour de taille.',
    duree: 2,
    niveau: 'tous',
    materiel: ['Une balance', 'Une toise'],
    deroule: ['Pèse ton client le matin, à jeun, en sous-vêtements.', 'Mesure sa taille pieds nus, dos au mur.'],
    conseils: ['L’IMC ne fait pas la différence entre muscle et graisse : un sportif musclé peut avoir un IMC élevé.'],
    champs: [champ('poids', 'Poids', 'kg', 25, 250), champ('taille', 'Taille', 'cm', 100, 230)],
    mieux: 'bas',
    source: 'OMS',
    calcul: (v) => {
      const poids = num(v, 'poids');
      const t = num(v, 'taille');
      if (poids === undefined || t === undefined) return [];
      const m = t / 100;
      const imc = poids / (m * m);
      const niveau = imc < 18.5 ? 'moyen' : imc < 25 ? 'bon' : imc < 30 ? 'moyen' : 'alerte';
      const repere = imc < 18.5 ? 'Maigreur.' : imc < 25 ? 'Corpulence normale.' : imc < 30 ? 'Surpoids.' : 'Obésité : un suivi médical est conseillé.';
      return [
        { libelle: 'IMC', valeur: arrondir(imc), unite: 'kg/m²', principal: true, niveau, repere },
        { libelle: 'Poids pour un IMC de 18,5 à 25', valeur: Math.round(18.5 * m * m), unite: `à ${Math.round(25 * m * m)} kg`, decimales: 0 },
      ];
    },
  },
  {
    id: 'tour-taille',
    nom: 'Tour de taille et rapport taille / hanches',
    famille: 'morpho',
    objectif: 'Mesurer la graisse du ventre, la plus liée aux risques pour la santé.',
    duree: 3,
    niveau: 'tous',
    materiel: ['Un mètre ruban souple'],
    deroule: [
      'Ton client est debout, ventre détendu, en fin d’expiration.',
      'Tour de taille : à mi-chemin entre la dernière côte et le haut de la hanche.',
      'Tour de hanches : à l’endroit le plus large des fesses.',
      'Le ruban est bien horizontal et ne serre pas la peau.',
    ],
    champs: [champ('taille', 'Tour de taille', 'cm', 40, 200), champ('hanches', 'Tour de hanches', 'cm', 50, 200, undefined, { facultatif: true }), champ('hauteur', 'Taille (hauteur)', 'cm', 100, 230, 'Pour le rapport taille / hauteur.', { facultatif: true })],
    besoin: ['sexe', 'taille'],
    mieux: 'bas',
    source: 'OMS ; Ashwell, 2012',
    calcul: (v, p) => {
      const tt = num(v, 'taille');
      if (tt === undefined) return [];
      const [ok, risque] = femme(p) ? [80, 88] : [94, 102];
      const r: Resultat[] = [{ libelle: 'Tour de taille', valeur: tt, unite: 'cm', principal: true, decimales: 0, niveau: tt < ok ? 'bon' : tt < risque ? 'moyen' : 'alerte', repere: `Au-delà de ${ok} cm le risque augmente ; au-delà de ${risque} cm il est élevé.` }];
      const h = num(v, 'hanches');
      if (h) {
        const rth = tt / h;
        const lim = femme(p) ? 0.85 : 0.9;
        r.push({ libelle: 'Rapport taille / hanches', valeur: arrondir(rth, 2), decimales: 2, niveau: rth < lim ? 'bon' : 'alerte', repere: `Repère : sous ${String(lim).replace('.', ',')}.` });
      }
      const hauteur = num(v, 'hauteur') ?? p.taille;
      if (hauteur) {
        const rh = tt / hauteur;
        r.push({ libelle: 'Rapport taille / hauteur', valeur: arrondir(rh, 2), decimales: 2, niveau: rh < 0.5 ? 'bon' : rh < 0.6 ? 'moyen' : 'alerte', repere: 'Le tour de taille doit rester sous la moitié de la hauteur.' });
      }
      return r;
    },
  },
  {
    id: 'masse-grasse-navy',
    nom: 'Masse grasse au mètre ruban (US Navy)',
    famille: 'morpho',
    objectif: 'Estimer la masse grasse sans pince, avec 3 ou 4 tours mesurés au ruban.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Un mètre ruban souple'],
    deroule: ['Cou : juste sous la pomme d’Adam.', 'Taille : au nombril pour un homme, à l’endroit le plus fin pour une femme.', 'Hanches (femme seulement) : à l’endroit le plus large.', 'Mesure 2 fois chaque tour et garde la moyenne.'],
    champs: [champ('cou', 'Tour de cou', 'cm', 20, 70), champ('taille', 'Tour de taille', 'cm', 40, 200), champ('hanches', 'Tour de hanches (femme)', 'cm', 50, 200, undefined, { facultatif: true })],
    besoin: ['sexe', 'taille', 'poids'],
    mieux: 'bas',
    source: 'Hodgdon et Beckett, 1984',
    calcul: (v, p) => {
      const cou = num(v, 'cou');
      const tt = num(v, 'taille');
      const h = num(v, 'hanches');
      if (cou === undefined || tt === undefined || !p.taille) return [];
      if (femme(p) && h === undefined) return [];
      const pct = femme(p)
        ? 495 / (1.29579 - 0.35004 * Math.log10(tt + (h ?? 0) - cou) + 0.221 * Math.log10(p.taille)) - 450
        : 495 / (1.0324 - 0.19077 * Math.log10(tt - cou) + 0.15456 * Math.log10(p.taille)) - 450;
      return resultatsMasseGrasse(pct, p);
    },
  },
  {
    id: 'deurenberg',
    nom: 'Masse grasse estimée par l’IMC (Deurenberg)',
    famille: 'morpho',
    objectif: 'Une estimation sans matériel de la masse grasse, à partir de l’IMC, de l’âge et du sexe.',
    duree: 1,
    niveau: 'tous',
    materiel: ['Le poids et la taille du client'],
    deroule: ['Vérifie que le poids et la taille du profil sont à jour.', 'Le calcul se fait tout seul.'],
    conseils: ['Peu précis chez les sportifs musclés : préférer les plis.'],
    champs: [champ('poids', 'Poids du jour', 'kg', 25, 250, 'Laisse vide pour prendre le poids du profil.', { facultatif: true })],
    besoin: ['sexe', 'age', 'taille'],
    mieux: 'bas',
    source: 'Deurenberg, 1991',
    calcul: (v, p) => {
      const poids = num(v, 'poids') ?? p.poids;
      if (!poids || !p.taille) return [];
      const imc = poids / (p.taille / 100) ** 2;
      const pct = 1.2 * imc + 0.23 * age(p) - 10.8 * (femme(p) ? 0 : 1) - 5.4;
      return resultatsMasseGrasse(pct, { ...p, poids });
    },
  },
  {
    id: 'mensurations-completes',
    nom: 'Mensurations complètes',
    famille: 'morpho',
    objectif: 'Suivre les tours (bras, poitrine, taille, hanches, cuisses, mollets) pour voir le corps changer.',
    duree: 8,
    niveau: 'tous',
    materiel: ['Un mètre ruban souple'],
    deroule: ['Mesure toujours au même endroit, le matin de préférence.', 'Bras : au plus gros du biceps, bras relâché.', 'Cuisse : 15 cm au-dessus de la rotule.', 'Mollet : au plus large.'],
    champs: [
      champ('poitrine', 'Poitrine', 'cm', 50, 180),
      champ('taille', 'Taille', 'cm', 40, 200),
      champ('hanches', 'Hanches', 'cm', 50, 200),
      champ('bras', 'Bras', 'cm', 15, 70, undefined, { cotes: true }),
      champ('cuisse', 'Cuisse', 'cm', 30, 100, undefined, { cotes: true }),
      champ('mollet', 'Mollet', 'cm', 20, 70, undefined, { cotes: true, facultatif: true }),
    ],
    mieux: 'bas',
    calcul: (v) => {
      const tt = num(v, 'taille');
      const r: Resultat[] = tt !== undefined ? [{ libelle: 'Tour de taille', valeur: tt, unite: 'cm', principal: true, decimales: 0 }] : [];
      for (const [id, lib] of [['bras', 'bras'], ['cuisse', 'cuisses']] as const) {
        const a = asymetrie(num(v, `${id}G`), num(v, `${id}D`));
        if (a) r.push({ ...a, libelle: `Écart des ${lib}` });
      }
      return r;
    },
  },
  {
    id: 'flexion-avant-assis',
    nom: 'Flexion du tronc assis (sit and reach)',
    famille: 'morpho',
    objectif: 'Mesurer la souplesse de l’arrière des jambes et du bas du dos.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Une boîte de souplesse, ou une règle posée sur une marche'],
    deroule: ['Ton client s’assoit jambes tendues, pieds à plat contre la boîte.', 'Il pousse lentement les mains vers l’avant, sans à-coup, et tient 2 secondes.', 'Note la distance par rapport aux pieds : négative avant, positive au-delà.', '2 essais.'],
    securite: ['Pas sur une sciatique ou un lumbago en cours.'],
    champs: [champ('distance', 'Distance par rapport aux pieds', 'cm', -40, 45)],
    besoin: ['sexe'],
    mieux: 'haut',
    source: 'Wells et Dillon, 1952',
    calcul: (v, p) => {
      const d = num(v, 'distance');
      if (d === undefined) return [];
      const s: [number, number, number] = femme(p) ? [-2, 4, 10] : [-6, 1, 7];
      return [{ libelle: 'Distance', valeur: d, unite: 'cm', decimales: 0, principal: true, niveau: seuils(d, s), repere: 'Toucher ses pieds (0 cm) est un bon repère.' }];
    },
  },
  {
    id: 'flexion-chaise',
    nom: 'Flexion assis sur une chaise',
    famille: 'morpho',
    objectif: 'Mesurer la souplesse des ischio-jambiers d’un senior, sans descendre au sol.',
    duree: 5,
    niveau: 'senior',
    materiel: ['Une chaise contre un mur', 'Une règle'],
    deroule: ['Ton client s’assoit au bord de la chaise, une jambe tendue talon au sol, l’autre pliée.', 'Mains l’une sur l’autre, il penche doucement vers les orteils.', 'Mesure la distance doigts-orteils (négative si ne touche pas). 2 essais par jambe.'],
    champs: [champ('distance', 'Distance doigts-orteils', 'cm', -40, 30, undefined, { cotes: true })],
    mieux: 'haut',
    source: 'Senior Fitness Test',
    calcul: (v) => {
      const g = num(v, 'distanceG');
      const d = num(v, 'distanceD');
      const m = g === undefined ? d : d === undefined ? g : Math.max(g, d);
      return m === undefined ? [] : [{ libelle: 'Meilleure jambe', valeur: m, unite: 'cm', decimales: 0, principal: true, niveau: seuils(m, [-10, -3, 3]) }];
    },
  },
  {
    id: 'epaules-dos',
    nom: 'Mains dans le dos (back scratch)',
    famille: 'morpho',
    objectif: 'Mesurer la souplesse des épaules : rapprocher les mains dans le dos.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Une règle'],
    deroule: ['Une main passe par-dessus l’épaule, l’autre par le bas, dans le dos.', 'Ton client essaie de rapprocher les doigts.', 'Mesure l’écart entre les majeurs (négatif si ils ne se touchent pas, positif s’ils se croisent).', 'Main droite en haut, puis main gauche en haut.'],
    champs: [champ('ecart', 'Écart des majeurs (main en haut)', 'cm', -50, 25, undefined, { cotes: true })],
    mieux: 'haut',
    source: 'Senior Fitness Test',
    calcul: (v) => {
      const g = num(v, 'ecartG');
      const d = num(v, 'ecartD');
      const r: Resultat[] = [];
      if (g !== undefined) r.push({ libelle: 'Main gauche en haut', valeur: g, unite: 'cm', decimales: 0, principal: true, niveau: seuils(g, [-15, -5, 0]) });
      if (d !== undefined) r.push({ libelle: 'Main droite en haut', valeur: d, unite: 'cm', decimales: 0, principal: g === undefined, niveau: seuils(d, [-15, -5, 0]) });
      if (g !== undefined && d !== undefined) r.push({ libelle: 'Écart entre les côtés', valeur: Math.abs(g - d), unite: 'cm', decimales: 0, niveau: Math.abs(g - d) <= 5 ? 'bon' : 'alerte' });
      return r;
    },
  },
  {
    id: 'genou-mur',
    nom: 'Genou au mur (cheville)',
    famille: 'morpho',
    objectif: 'Mesurer la mobilité de la cheville vers l’avant : essentielle pour le squat et la course.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Un mur', 'Un mètre ruban'],
    deroule: ['Ton client se place en fente face au mur, pied avant à plat.', 'Il pousse le genou vers le mur sans décoller le talon.', 'Recule le pied jusqu’à la plus grande distance où le genou touche encore.', 'Mesure orteil-mur. Les deux côtés.'],
    champs: [champ('distance', 'Distance orteil-mur', 'cm', 0, 25, undefined, { cotes: true })],
    mieux: 'haut',
    source: 'Bennell, 1998',
    calcul: (v) => {
      const g = num(v, 'distanceG');
      const d = num(v, 'distanceD');
      const r: Resultat[] = [];
      const n = (x: number) => seuils(x, [6, 9, 12]);
      if (g !== undefined) r.push({ libelle: 'Gauche', valeur: g, unite: 'cm', principal: true, niveau: n(g), repere: 'Moins de 9 cm : cheville raide.' });
      if (d !== undefined) r.push({ libelle: 'Droite', valeur: d, unite: 'cm', principal: g === undefined, niveau: n(d) });
      if (g !== undefined && d !== undefined) r.push({ libelle: 'Écart', valeur: Math.abs(g - d), unite: 'cm', niveau: Math.abs(g - d) < 1.5 ? 'bon' : 'alerte', repere: 'Plus de 1,5 cm d’écart : à travailler.' });
      return r;
    },
  },
  {
    id: 'thomas',
    nom: 'Test de Thomas (hanches)',
    famille: 'morpho',
    objectif: 'Voir si l’avant de la hanche (psoas, quadriceps) est raide.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Une table de massage ou un banc solide'],
    deroule: ['Ton client s’assoit au bord de la table et s’allonge en ramenant les deux genoux contre lui.', 'Il garde un genou contre la poitrine et laisse descendre l’autre jambe.', 'Regarde la cuisse : touche-t-elle la table ? Le genou se plie-t-il à 90° ?', 'Les deux côtés.'],
    champs: [
      { id: 'cuisse', libelle: 'La cuisse touche la table', type: 'choix', options: ['Oui', 'Non'], cotes: true },
      { id: 'genou', libelle: 'Le genou se plie à 90°', type: 'choix', options: ['Oui', 'Non'], cotes: true },
    ],
    mieux: 'haut',
    source: 'Thomas, 1876 ; Kendall',
    calcul: (v) => {
      const r: Resultat[] = [];
      for (const [c, lib] of [['G', 'Gauche'], ['D', 'Droite']] as const) {
        const cuisse = v[`cuisse${c}`];
        const genou = v[`genou${c}`];
        if (!cuisse || !genou) continue;
        const ok = (cuisse === 'Oui' ? 1 : 0) + (genou === 'Oui' ? 1 : 0);
        r.push({ libelle: lib, valeur: ok, unite: '/ 2', decimales: 0, principal: r.length === 0, niveau: ok === 2 ? 'bon' : ok === 1 ? 'moyen' : 'faible', repere: cuisse === 'Non' ? 'Psoas raide.' : genou === 'Non' ? 'Quadriceps (droit fémoral) raide.' : 'Souplesse normale.' });
      }
      return r;
    },
  },
  {
    id: 'jambe-tendue',
    nom: 'Élévation jambe tendue (ischios)',
    famille: 'morpho',
    objectif: 'Mesurer la souplesse de l’arrière de la cuisse, jambe par jambe.',
    duree: 5,
    niveau: 'tous',
    materiel: ['Un tapis', 'Un goniomètre ou l’appli de mesure d’angle'],
    deroule: ['Ton client est allongé sur le dos, jambes tendues.', 'Monte une jambe tendue, cheville relâchée, jusqu’à la première tension ou jusqu’à ce que le bassin bouge.', 'Mesure l’angle avec le sol.'],
    champs: [champ('angle', 'Angle', '°', 20, 130, undefined, { cotes: true })],
    mieux: 'haut',
    calcul: (v) => amplitudeRes(v, 80),
  },
  amplitude('rotation-interne-hanche', 'Rotation interne de hanche', 'Mesurer la rotation de la hanche vers l’intérieur : souvent limitée chez les golfeurs et les coureurs.', ['Ton client est assis au bord d’une table, genoux à 90°.', 'Fais tourner le pied vers l’extérieur (la hanche tourne vers l’intérieur) jusqu’à ce que le bassin bouge.', 'Mesure l’angle de la jambe avec la verticale.'], 40),
  amplitude('rotation-externe-hanche', 'Rotation externe de hanche', 'Mesurer la rotation de la hanche vers l’extérieur.', ['Ton client est assis au bord d’une table, genoux à 90°.', 'Fais tourner le pied vers l’intérieur (la hanche tourne vers l’extérieur).', 'Mesure l’angle de la jambe avec la verticale.'], 45),
  amplitude('flexion-epaule', 'Flexion d’épaule', 'Mesurer jusqu’où le bras monte devant, au-dessus de la tête.', ['Ton client est allongé sur le dos, bas du dos plaqué.', 'Il monte le bras tendu au-dessus de la tête, sans cambrer.', 'Mesure l’angle du bras avec le corps.'], 180),
  amplitude('rotation-externe-epaule', 'Rotation externe d’épaule', 'Mesurer la rotation de l’épaule vers l’arrière, coude à 90°.', ['Ton client est allongé, bras écarté à 90°, coude plié à 90°.', 'Il laisse tomber la main vers l’arrière, sans décoller l’épaule.', 'Mesure l’angle de l’avant-bras avec la verticale.'], 90),
  amplitude('rotation-interne-epaule', 'Rotation interne d’épaule', 'Mesurer la rotation de l’épaule vers l’avant, coude à 90°.', ['Même position que la rotation externe.', 'Ton client laisse tomber la main vers l’avant, sans que l’épaule se soulève.'], 70),
  amplitude('rotation-thoracique', 'Rotation du haut du dos', 'Mesurer la rotation du haut du dos, assis ou en quadrupédie : clé pour le golf et les lancers.', ['Ton client s’assoit sur ses talons, une main derrière la tête, l’autre au sol.', 'Il tourne le coude vers le plafond le plus loin possible.', 'Mesure l’angle de la ligne des épaules avec le sol.'], 50),
  amplitude('flexion-dorsale-cheville', 'Flexion de cheville (goniomètre)', 'Mesurer en degrés la flexion de la cheville en charge.', ['Même position que le genou au mur.', 'Mesure l’angle du tibia avec la verticale.'], 40),
  amplitude('extension-hanche', 'Extension de hanche', 'Mesurer jusqu’où la cuisse part en arrière.', ['Ton client est allongé sur le ventre.', 'Il monte une jambe tendue en arrière sans décoller le bassin.'], 20),
  amplitude('abduction-hanche', 'Écart de hanche (abduction)', 'Mesurer jusqu’où la jambe s’écarte sur le côté.', ['Ton client est allongé sur le dos.', 'Écarte une jambe tendue sur le côté jusqu’à ce que le bassin bouge.'], 45),
  amplitude('flexion-genou', 'Flexion du genou', 'Mesurer la flexion du genou, par exemple après une blessure.', ['Ton client est allongé sur le ventre.', 'Il plie le genou au maximum, talon vers la fesse.'], 135),
];

function amplitudeRes(v: Valeurs, norme: number): Resultat[] {
  const g = num(v, 'angleG');
  const d = num(v, 'angleD');
  const n = (x: number) => seuils((x / norme) * 100, [75, 90, 100]);
  const r: Resultat[] = [];
  if (g !== undefined) r.push({ libelle: 'Gauche', valeur: g, unite: '°', decimales: 0, principal: true, niveau: n(g), repere: `Norme : ${norme}°.` });
  if (d !== undefined) r.push({ libelle: 'Droite', valeur: d, unite: '°', decimales: 0, principal: g === undefined, niveau: n(d) });
  const a = asymetrie(g, d);
  if (a) r.push(a);
  return r;
}
