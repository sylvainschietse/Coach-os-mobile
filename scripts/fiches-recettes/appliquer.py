"""Applique les fiches pas à pas (lot-*.json) aux recettes de src/data/nutrition/recipes.json.

Pour chaque recette : `steps` devient le texte des étapes, et on ajoute `etapes`
(type, durée, feu, four) et `conservation`. Lancer : python3 scripts/fiches-recettes/appliquer.py
"""
import glob, json, os, re, sys

ICI = os.path.dirname(os.path.abspath(__file__))
CHEMIN = os.path.join(ICI, '..', '..', 'src', 'data', 'nutrition', 'recipes.json')
TYPES = {'prep', 'cuisson', 'four', 'repos', 'assemblage'}
FEUX = {'doux', 'moyen', 'vif'}

fiches = {}
for f in sorted(glob.glob(os.path.join(ICI, 'lot-*.json'))):
    for x in json.load(open(f, encoding='utf-8')):
        if x['id'] in fiches:
            sys.exit(f"Recette en double : {x['id']}")
        fiches[x['id']] = x

recettes = json.load(open(CHEMIN, encoding='utf-8'))
erreurs = []
for r in recettes:
    f = fiches.pop(r['id'], None)
    if not f:
        erreurs.append(f"{r['id']} : pas de fiche")
        continue
    for e in f['etapes']:
        if e['type'] not in TYPES or not isinstance(e['min'], (int, float)) or e['min'] < 0 or not e['t'].strip():
            erreurs.append(f"{r['id']} : étape invalide {e}")
        if e.get('feu') and e['feu'] not in FEUX:
            erreurs.append(f"{r['id']} : feu inconnu {e['feu']}")
    anciens = sorted(set(re.findall(r'\{[\d.]+ml\}', ' '.join(r['steps']))))
    nouveaux = sorted(set(re.findall(r'\{[\d.]+ml\}', ' '.join(e['t'] for e in f['etapes']))))
    if anciens != nouveaux:
        print(f"  attention {r['id']} : quantités d’eau {anciens} → {nouveaux}")
    c = f['conservation']
    if not isinstance(c.get('frigo'), int) or not isinstance(c.get('congel'), bool) or not c.get('rechauffer'):
        erreurs.append(f"{r['id']} : conservation incomplète")
    r['steps'] = [e['t'] for e in f['etapes']]
    r['etapes'] = [{k: e[k] for k in ('t', 'type', 'min', 'feu', 'four', 'actif') if k in e} for e in f['etapes']]
    r['conservation'] = {'frigo': c['frigo'], 'congel': c['congel'], 'rechauffer': c['rechauffer']}

if fiches:
    erreurs.append('Fiches sans recette : ' + ', '.join(fiches))
if erreurs:
    sys.exit('\n'.join(erreurs))
with open(CHEMIN, 'w', encoding='utf-8') as out:
    out.write(json.dumps(recettes, ensure_ascii=False, separators=(',', ':')))
print(f'{len(recettes)} recettes mises à jour.')
