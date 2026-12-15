# Relie chaque ingrédient à la première étape qui le mentionne : l'appli affiche alors sous l'étape
# « ce qu'il te faut » avec les quantités pour les portions choisies. Écrit etapes[].ing (indices d'ingrédients).
#   python3 scripts/etapes-ingredients/relier.py [--rapport]
import json, os, re, sys, unicodedata
RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
CHEMIN = RACINE + '/src/data/nutrition/recipes.json'
n = lambda t: unicodedata.normalize('NFD', t.lower().replace('œ', 'oe').replace('’', "'")).encode('ascii', 'ignore').decode()
VIDES = set('''de du des la le les l d un une au aux et ou en a pour avec sans plus pour servir frais fraiche fraiches frais
 finement grossierement hache hachee hachees haches emince emincee emincees coupe coupee coupees cuit cuite cuits cuites
 moulu moulue sec seche seches secs petit petite petits petites gros grosse grand grande bien mur mure mures ecrase ecrasees
 rape rapee pele pelee nature leger legere morceaux morceau tranche tranches tranchee boite boites conserve paquet cuillere
 cuilleres soupe cafe pincee filet poignee gousse gousses quantite selon gout supplementaire environ type votre choix
 egoutte egouttes egouttee egouttees rince rinces rincee rincees optionnel facultatif chaud chaude froid froide entier entiere
 jeunes pousses branche branches feuille feuilles tige tiges bouquet bouquets cubes cube des dés des'''.split())
SYN = {'huile': ['huile'], 'oignon': ['oignon'], 'ail': ['ail'], 'eau': ['eau'], 'sel': ['sel', 'saler'], 'poivre': ['poivre', 'poivrer'],
       'bouillon': ['bouillon'], 'lait': ['lait', 'boisson'], 'soja': ['soja'], 'citron': ['citron'], 'tomates': ['tomate'],
       'oeufs': ['oeuf'], 'oeuf': ['oeuf'], 'farine': ['farine'], 'sucre': ['sucre'], 'levure': ['levure'], 'beurre': ['beurre']}


def racine(m):
    m = re.sub(r"(es|s|x)$", '', m)
    return m[:6] if len(m) > 6 else m


EPICES = {racine(w) for w in 'cumin curcuma coriandre paprika cannelle garam masala piment muscade poivre gingembre cardamome clou curry ras hanout cinq'.split()}
HERBES = {racine(w) for w in 'basilic menthe coriandre persil aneth ciboulette sauge thym romarin origan estragon'.split()}


def mots(i):
    """(mot principal, autres mots) : le principal vient du nom du produit, il compte double."""
    ws = lambda t: [racine(w) for w in re.findall(r"[a-z]+", n(t or '')) if len(w) > 2 and w not in VIDES]
    nom, lab = ws(i.get('foodName')), ws(i.get('label'))
    tete = (nom or lab or [''])[0]
    autres = set(nom + lab) - {tete}
    if (set(nom + lab) & EPICES) or i.get('foodKey', '').startswith('spice:'): autres.add('epice')
    if set(nom + lab) & HERBES: autres |= {'herbe', 'aromat'}
    return tete, autres


def relier(r, v):
    etapes = [n(e['t']) for e in r['etapes']]
    toks = [{racine(w) for w in re.findall(r"[a-z]+", t)} for t in etapes]
    lien, seuls = [[] for _ in etapes], []
    for k, i in enumerate(v['ingredients']):
        tete, autres = mots(i)
        scores = [(2 if tete in t else 0) + len(autres & t) for t in toks]
        j = max(range(len(toks)), key=lambda x: (scores[x], -x)) if any(scores) else None
        if j is None: seuls.append(i['label'])
        else: lien[j].append(k)
    return lien, seuls


if __name__ == '__main__':
    R = json.load(open(CHEMIN))
    total = manques = 0
    for r in R:
        lien, seuls = relier(r, r['variants'][0])
        total += len(r['variants'][0]['ingredients']); manques += len(seuls)
        if '--rapport' in sys.argv and seuls: print(r['id'], '→', seuls)
        for e, l in zip(r['etapes'], lien):
            if l: e['ing'] = l
            else: e.pop('ing', None)
    print(f'{total - manques}/{total} ingrédients reliés à une étape')
    if '--rapport' not in sys.argv:
        open(CHEMIN, 'w').write(json.dumps(R, ensure_ascii=False, separators=(',', ':')))
