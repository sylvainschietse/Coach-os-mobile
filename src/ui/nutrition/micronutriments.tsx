// « Vitamines et minéraux » du journal alimentaire : fibres, minéraux et vitamines du jour comparés aux repères de
// l'Anses, plus ce qu'il vaut mieux limiter (sucres, graisses saturées, sel). Seuls les aliments choisis dans Ciqual
// sont détaillés ; la part des calories détaillées est toujours affichée.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import {
  bilanMicros,
  formaterMicro,
  partDetaillee,
  pointsASurveiller,
  totalMicros,
  type LigneBilanMicro,
  type Sexe,
  type TableMicros,
} from '@/domain/nutrition/micronutriments';
import type { Entry } from '@/domain/nutrition/personnel';

import { Repliable } from '../crm/dossier';
import { ts } from '../entrainement/commun';
import { couleurs, polices, univers } from '../theme';
import { Bloc, doux } from './commun';

// La table (≈ 220 Ko) ne se charge qu'à la première ouverture d'un journal.
let table: Promise<TableMicros> | null = null;
const chargerTable = () => (table ??= import('@/data/nutrition/micronutriments.json').then((m) => m.default as unknown as TableMicros));

const COULEUR: Record<LigneBilanMicro['statut'], string> = {
  bas: couleurs.orange,
  haut: couleurs.rouge,
  ok: univers.vert.fonce,
  inconnu: couleurs.texteDoux,
};

function Ligne({ l }: { l: LigneBilanMicro }) {
  const largeur = Math.min(100, l.pourcentage ?? 0);
  return (
    <View style={{ gap: 4 }} accessible accessibilityLabel={`${l.libelle} : ${formaterMicro(l.valeur, l.unite)}${l.repere ? `, ${l.pourcentage} % du repère` : ''}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[ts.texte, { flexShrink: 1 }]}>{l.libelle}</Text>
        <Text style={{ fontFamily: polices.texteGras, fontSize: 14, color: couleurs.texte }}>
          {l.incomplet ? '≥ ' : ''}
          {formaterMicro(l.valeur, l.unite)}
          {l.repere ? <Text style={doux}>{`  ${l.sens === 'limiter' ? 'max ' : '/ '}${formaterMicro(l.repere, l.unite)}`}</Text> : null}
        </Text>
      </View>
      {l.repere ? (
        <View style={{ height: 6, borderRadius: 3, backgroundColor: couleurs.discret, overflow: 'hidden' }}>
          <View style={{ height: 6, width: `${largeur}%`, backgroundColor: COULEUR[l.statut] }} />
        </View>
      ) : null}
      <Text style={doux}>{l.role}</Text>
    </View>
  );
}

export function MicronutrimentsDuJour({ entries, sexe, kcalCible, coach = false }: { entries: Entry[]; sexe: Sexe; kcalCible?: number | null; coach?: boolean }) {
  const [t, setT] = useState<TableMicros | null>(null);
  useEffect(() => {
    let actif = true;
    chargerTable()
      .then((x) => actif && setT(x))
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, []);
  if (!t || !entries.length) return null;

  const totaux = totalMicros(entries, t);
  const part = partDetaillee(totaux);
  const lignes = bilanMicros(totaux, sexe, kcalCible);
  const points = pointsASurveiller(lignes);
  const aAtteindre = lignes.filter((l) => l.sens === 'atteindre');
  const aLimiter = lignes.filter((l) => l.sens === 'limiter');

  return (
    <Bloc style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={ts.titre}>
        Vitamines et minéraux
      </Text>
      {part === 0 ? (
        <Text style={doux}>
          {coach
            ? 'Aucun aliment de la table Ciqual ce jour-là : seuls les aliments choisis dans Ciqual sont détaillés (pas les produits scannés, les photos ni les recettes).'
            : 'Choisis tes aliments dans la liste Ciqual pour voir tes fibres, vitamines et minéraux. Les produits scannés, les photos et les recettes ne donnent que les calories et les macros.'}
        </Text>
      ) : (
        <>
          <Text style={doux}>
            Calculé sur {part} % des calories du jour
            {totaux.nonDetailles.length ? ` (non détaillés : ${totaux.nonDetailles.slice(0, 3).join(', ')}${totaux.nonDetailles.length > 3 ? '…' : ''})` : ''}. Repères
            Anses pour un adulte{sexe ? '' : ' (sexe non renseigné : repères des femmes)'}.
          </Text>
          {points.length ? (
            <View style={{ gap: 4 }}>
              <Text style={ts.titreChamp}>À surveiller</Text>
              {points.map((p) => (
                <Text key={p} style={ts.texte}>
                  • {p}
                </Text>
              ))}
            </View>
          ) : (
            <Text style={ts.texte}>Rien à signaler sur la partie détaillée de la journée.</Text>
          )}
          <Repliable resume="Voir le détail">
            <View style={{ gap: 14 }}>
              {aAtteindre.map((l) => (
                <Ligne key={l.cle} l={l} />
              ))}
              <Text style={[ts.titreChamp, { marginTop: 4 }]}>À limiter</Text>
              {aLimiter.map((l) => (
                <Ligne key={l.cle} l={l} />
              ))}
              <Text style={doux}>
                « ≥ » : Ciqual n’a pas mesuré ce nutriment dans tous les aliments, le total est un minimum. Un seul jour ne suffit pas à juger : regarde
                plutôt la tendance sur la semaine. Valeurs : table Ciqual 2025 de l’Anses (Licence Ouverte Etalab 2.0).
              </Text>
            </View>
          </Repliable>
        </>
      )}
    </Bloc>
  );
}
