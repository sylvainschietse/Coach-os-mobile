// Mémoire des écrans (useCharger) : une clé = une seule donnée.
// Deux écrans qui rangeaient des données différentes sous la même clé (« clientId » tout court) se passaient la mauvaise
// liste au retour sur la page : Mes records recevait les mensurations de Mon corps et l'appli plantait (écran blanc).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const racine = join(__dirname, '..');

function fichiers(dossier: string, liste: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) fichiers(chemin, liste);
    else if (/\.tsx?$/.test(nom)) liste.push(chemin);
  }
  return liste;
}

type Appel = { cle: string; chargeur: string; ou: string };

function appelsUseCharger(): Appel[] {
  const appels: Appel[] = [];
  for (const fichier of fichiers(join(racine, 'src'))) {
    const texte = readFileSync(fichier, 'utf8');
    const source = ts.createSourceFile(fichier, texte, ts.ScriptTarget.Latest, true, fichier.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visiter = (n: ts.Node) => {
      if (ts.isCallExpression(n) && n.expression.getText(source) === 'useCharger' && n.arguments.length >= 2) {
        const ligne = source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1;
        appels.push({
          cle: n.arguments[1].getText(source),
          chargeur: n.arguments[0].getText(source).replace(/\s+/g, ' '),
          ou: `${relative(racine, fichier)}:${ligne}`,
        });
      }
      ts.forEachChild(n, visiter);
    };
    visiter(source);
  }
  return appels;
}

describe('clés de la mémoire des écrans', () => {
  const appels = appelsUseCharger();

  it('trouve les chargements', () => {
    expect(appels.length).toBeGreaterThan(50);
  });

  it('aucune clé n’est un identifiant tout seul (clientId, coachId, id…) : elle dit ce qu’elle range', () => {
    // `cle` dans useNonLus est un paramètre : ses appelants donnent une clé préfixée.
    const nues = appels.filter((a) => /^[A-Za-z_$][\w$.]*$/.test(a.cle) && a.cle !== 'cle').map((a) => `${a.ou} → ${a.cle}`);
    expect(nues).toEqual([]);
  });

  it('une même clé charge toujours la même donnée', () => {
    // La donnée, c'est la fonction appelée (depot.records, abonnements.packs…), quelle que soit l'écriture autour
    // (garde « clientId ? … : Promise.resolve([]) », .catch(() => null)).
    const donnee = (chargeur: string) =>
      [...new Set([...chargeur.matchAll(/(?<![\w.])([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?)\(/g)].map((m) => m[1]))]
        .filter((f) => !['Promise.resolve', 'Promise.all', 'String', 'Number'].includes(f))
        .sort()
        .join(' + ');
    const parCle = new Map<string, Appel[]>();
    for (const a of appels) parCle.set(a.cle, [...(parCle.get(a.cle) ?? []), a]);
    const conflits = [...parCle.entries()]
      .filter(([, liste]) => new Set(liste.map((a) => donnee(a.chargeur))).size > 1)
      .map(([cle, liste]) => `${cle} : ${liste.map((a) => `${a.ou} (${donnee(a.chargeur)})`).join(', ')}`);
    expect(conflits).toEqual([]);
  });
});
