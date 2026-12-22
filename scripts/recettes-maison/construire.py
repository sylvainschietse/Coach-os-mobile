# Ajoute les recettes maison (recettes.py) à src/data/nutrition/recipes.json, au même format que les 200 recettes :
# quantités pour 1 portion, produits du catalogue, macros calculées avec Ciqual 2025, fiche pas à pas et conservation.
# Relançable : les recettes maison déjà présentes sont remplacées.  python3 scripts/recettes-maison/construire.py
import json, os, sys
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.abspath(os.path.join(ICI, '..', '..'))
sys.path.insert(0, os.path.join(RACINE, 'scripts', 'recettes-macros'))
from calcul import macros  # noqa: E402
from recettes import RECETTES  # noqa: E402
from recettes_guide import GUIDE, NOUVEAUX_PRODUITS, RECETTES_GUIDE  # noqa: E402

B = RACINE + '/src/data/nutrition/'
CATALOGUE = json.load(open(B + 'recipeFoods.json'))
P = CATALOGUE['products']
# Produits des recettes du guide absents du catalogue : ajoutés une fois, au format des produits « other: ».
for _cle, (_nom, _unite) in NOUVEAUX_PRODUITS.items():
    P.setdefault(_cle, {'id': _cle, 'name': _nom, 'pack': 'conditionnement', 'size': None, 'unit': _unite, 'piece': None, 'tbsp': None})
GROUPE = {'Italienne': 'Méditerranéenne', 'Grecque': 'Méditerranéenne', 'Marocaine': 'Orientale', 'Libanaise': 'Orientale', 'Turque': 'Orientale',
          'Mexicaine': 'Américaine', 'Thaïlandaise': 'Asiatique', 'Indienne': 'Asiatique', 'Vietnamienne': 'Asiatique', 'Japonaise': 'Asiatique',
          'Coréenne': 'Asiatique', 'Chinoise': 'Asiatique', 'Française': 'Française & traditionnelle', 'Internationale': 'Classiques & autres'}
LAIT = {'butter', 'milkSemi', 'feta', 'parmesan', 'greekYogurtZero', 'creamFraiche'}
ALLERGENES = {**{k: ['Lait'] for k in LAIT}, 'egg': ['Œuf'], 'flour': ['Gluten'], 'oats': ['Gluten'], 'pastaWholeRaw': ['Gluten'], 'pastaWheatRaw': ['Gluten'],
              'bulgur': ['Gluten'], 'soySauce': ['Gluten', 'Soja'], 'tofu': ['Soja'], 'protein:tunaCan': ['Poisson'], 'protein:salmonRaw': ['Poisson'],
              'other:bouillon de legumes': ['Céleri'], 'other:bouillon de poulet': ['Céleri'], 'celery': ['Céleri'], 'sesameOil': ['Sésame'],
              'other:graines de sesame': ['Sésame'], 'soyYogurt': ['Soja'], 'peanutButter': ['Arachide'], 'peanut': ['Arachide'],
              'walnut': ['Fruits à coque'], 'almondMilk': ['Fruits à coque'], 'soyMilk': ['Soja'], 'soyText': ['Soja'], 'tempeh': ['Soja'],
              'edamame': ['Soja'], 'other:tofu fume': ['Soja'], 'seitan': ['Gluten'], 'tahini': ['Sésame'], 'other:poudre de proteine': ['Soja'],
              'other:tortilla complete rechauffee': ['Gluten'], 'other:tranche de pain complet': ['Gluten']}
VIANDE = {'protein:turkeyMinceRaw', 'protein:chickenRaw', 'protein:beefMinceLeanRaw', 'protein:salmonRaw', 'protein:tunaCan', 'other:bouillon de poulet'}
ANIMAL = {**{k: 'meat' for k in VIANDE}, **{k: 'dairy' for k in LAIT}, 'egg': 'egg', 'honey': 'honey'}
# Viandes et poissons : référence de remplacement (tofu, tempeh, légumineuses…), comme dans les 200 recettes.
REF = {'protein:turkeyMinceRaw': 'turkeyRaw', 'protein:chickenRaw': 'chickenRaw', 'protein:beefMinceLeanRaw': 'beefLean', 'protein:salmonRaw': 'salmonRaw',
       'protein:tunaCan': 'tunaCan'}
BASE = {'sec': 'poids sec avant cuisson', 'egoutte': 'poids égoutté'}


def ingredient(t, portions):
    cle, qte, unite, label, original, *opts = t
    assert cle in P, cle
    q = None if qte is None else round(qte / portions, 2)
    approx = unite in ('c. à café', 'c. à soupe') or cle in ('oliveOil', 'rapeseedOil', 'garlic', 'ginger')
    return {'label': label, 'quantity': q, 'unit': unite, 'original': original, 'animal': ANIMAL.get(cle, ''), 'allergens': ALLERGENES.get(cle, []),
            'descriptionFr': label, 'foodKey': cle, 'foodName': P[cle]['name'], 'amount': q, 'amountUnit': unite, 'amountApprox': approx,
            'purchaseBasis': next((BASE[o] for o in opts if o in BASE), 'quantité des ingrédients'), 'optional': 'option' in opts,
            **({'proteinRef': REF[cle], 'proteinGrams': q, 'proteinApprox': False} if cle in REF and unite == 'g' else {})}


def regime(ings):
    a = {i['animal'] for i in ings}
    return 'omnivore' if 'meat' in a else 'vegetarien' if a - {''} else 'vegan'


def recette(d):
    n = d['yield_']
    ings = [ingredient(t, n) for t in d['ingredients']]
    tot = {'kcal': 0, 'p': 0, 'c': 0, 'f': 0}
    for i in ings:
        if i['optional']: continue
        m = macros(i)
        if m is None:
            # Recettes du guide : macros publiées dans le livre, le calcul Ciqual ne sert qu'à comparer.
            assert 'macros' in d or i['amountUnit'] == 'selon goût', f"{d['id']} : macros inconnues pour {i['foodKey']}"
            continue
        for k in tot: tot[k] += m[k]
    calcul = {'kcal': round(tot['kcal']), 'protein': round(tot['p']), 'carbs': round(tot['c']), 'fat': round(tot['f'])}
    etapes = []
    for e in d['etapes']:
        typ, mn, txt, *x = e
        etapes.append({'t': txt, 'type': typ, 'min': mn, **(x[0] if x else {})})
    return {
        'id': d['id'], 'name': d['name'], 'meal': d['meals'][0], 'cuisine': d['cuisine'], 'method': d['method'],
        'prepMinutes': d['prep'], 'minutes': d['total'], 'source': '', 'sourceName': d.get('source_name', 'CoachGo'), 'rating': 0, 'votes': 0, 'checked': '2026-12-14',
        'sourceYield': str(n), 'yield': float(n),
        'summary': d.get('summary', 'Recette maison CoachGo, pensée pour cuisiner à l’avance : fiche pas à pas, temps, conservation et réchauffage.'),
        'variants': [{'id': 'original', 'label': d.get('variant_label', 'Recette maison'), 'diet': regime(ings),
                      'macros': d.get('macros', calcul),
                      'ingredients': ings, 'notes': d.get('notes', []), 'adapted': False}],
        'steps': [e['t'] for e in etapes], 'meals': d['meals'], 'cuisineGroup': GROUPE[d['cuisine']], 'etapes': etapes,
        'conservation': {'frigo': d['frigo'], 'congel': d['congel'], 'rechauffer': d['rechauffer']},
        **({'guidePage': d['page']} if 'page' in d else {}),
    }, calcul


if __name__ == '__main__':
    chemin = B + 'recipes.json'
    tout = [r for r in json.load(open(chemin)) if not r['id'].startswith('maison-')]
    faites = [recette(d) for d in RECETTES] + [recette({**GUIDE, **d}) for d in RECETTES_GUIDE]
    nouvelles = [r for r, _ in faites]
    for r, calcul in faites:
        if r['sourceName'] != 'CoachGo':
            m = r['variants'][0]['macros']
            print(f"  guide {r['name'][:44]:44} livre {m['kcal']:4} kcal P {m['protein']:3} | Ciqual {calcul['kcal']:4} kcal P {calcul['protein']:3}")
    assert len({r['id'] for r in tout + nouvelles}) == len(tout) + len(nouvelles)
    for r in nouvelles:
        v = r['variants'][0]; m = v['macros']
        print(f"{r['name'][:58]:58} {v['diet']:10} {m['kcal']:4} kcal  P {m['protein']:3}  G {m['carbs']:3}  L {m['fat']:3}")
    if '--sec' not in sys.argv:
        open(chemin, 'w').write(json.dumps(tout + nouvelles, ensure_ascii=False, separators=(',', ':')))
        brut = open(B + 'recipeFoods.json').read()
        if any(k not in json.loads(brut)['products'] for k in NOUVEAUX_PRODUITS):
            open(B + 'recipeFoods.json', 'w').write(json.dumps(CATALOGUE, ensure_ascii=False, separators=(',', ':') if '\n' not in brut.strip() else None, indent=None if '\n' not in brut.strip() else 2))
        print(len(tout) + len(nouvelles), 'recettes')
        # Ingrédients sous chaque étape (etapes[].ing) : à recalculer après chaque reconstruction.
        import subprocess
        subprocess.run([sys.executable, os.path.join(RACINE, 'scripts', 'etapes-ingredients', 'relier.py')], check=True)
