// Batch cooking : 7 menus, chacun avec sa liste de courses, le déroulé de la séance minute par minute
// et le plan de rangement (frigo pour les premiers jours, congélateur pour la suite).
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { MENUS_BATCH, heure, planDuMenu, seanceBatch, seanceDeLaSemaine, texteDuree, type MenuBatch, type Seance } from '@/domain/nutrition/batch';
import { separerPlacard } from '@/domain/nutrition/courses';
import { duree } from '@/domain/nutrition/fiche';
import { grocery, recipes, type Plan, type Recipe } from '@/domain/nutrition/recettes';
import { ChefHat, Timer } from '@/ui/icones';

import { Modale, Repliable } from '../crm/dossier';
import { ts } from '../entrainement/commun';
import { couleurs, polices } from '../theme';
import { Bloc, doux } from './commun';

const REGIME = { omnivore: 'Omnivore', vegetarien: 'Végétarien', vegan: 'Vegan' } as const;

function pourQui(m: MenuBatch) {
  const repas = m.repasParJour === 2 ? 'déjeuners et dîners' : 'dîners';
  return `${m.jours} jours de ${repas} · ${m.personnes === 1 ? '1 personne' : `${m.personnes} personnes`}`;
}

export function BatchCooking({ largeur, onOuvrirRecette }: { largeur: number; onOuvrirRecette: (r: Recipe) => void }) {
  const [ouvert, setOuvert] = useState<MenuBatch | null>(null);
  const durees = useMemo(() => Object.fromEntries(MENUS_BATCH.map((m) => [m.id, seanceBatch(m).dureeTotale])), []);
  const colonnes = largeur >= 900 ? 3 : largeur >= 600 ? 2 : 1;
  return (
    <Bloc style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Timer size={20} color={couleurs.rouge} />
        <View style={{ flexShrink: 1 }}>
          <Text style={ts.titre}>{`Batch cooking · ${MENUS_BATCH.length} menus prêts`}</Text>
          <Text style={doux}>Une séance de cuisine, toute la semaine couverte : liste de courses, déroulé minute par minute et rangement.</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {MENUS_BATCH.map((m) => (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityLabel={m.nom}
            onPress={() => setOuvert(m)}
            style={(e) => [
              {
                borderWidth: 1,
                borderColor: couleurs.bordure,
                borderRadius: 12,
                padding: 12,
                gap: 4,
                width: colonnes === 1 ? '100%' : `${100 / colonnes - 2}%`,
                flexGrow: 1,
              },
              (e as { hovered?: boolean }).hovered && { borderColor: couleurs.rouge },
            ]}
          >
            <Text style={ts.titreChamp}>{m.nom.replace('Batch cooking · ', '')}</Text>
            <Text style={doux}>{pourQui(m)}</Text>
            <Text style={[doux, { color: couleurs.rouge, fontFamily: polices.texteGras }]}>
              Séance ≈ {texteDuree(durees[m.id])} · {REGIME[m.regime]}
            </Text>
          </Pressable>
        ))}
      </View>
      {ouvert && (
        <DetailMenu
          menu={ouvert}
          onFermer={() => setOuvert(null)}
          onOuvrirRecette={(r) => {
            setOuvert(null);
            onOuvrirRecette(r);
          }}
        />
      )}
    </Bloc>
  );
}

function DetailMenu({ menu, onFermer, onOuvrirRecette }: { menu: MenuBatch; onFermer: () => void; onOuvrirRecette: (r: Recipe) => void }) {
  const seance = useMemo(() => seanceBatch(menu), [menu]);
  const courses = useMemo(() => separerPlacard(grocery(planDuMenu(menu))), [menu]);
  return (
    <Modale titre={menu.nom} onFermer={onFermer}>
      <Text style={ts.texte}>{menu.resume}</Text>
      <Text style={doux}>
        {pourQui(menu)} · {REGIME[menu.regime]} · séance ≈ {texteDuree(seance.dureeTotale)}
        {seance.fours.length ? ` · four à ${seance.fours.join(' puis ')} °C` : ' · sans four'}
      </Text>

      <View style={{ gap: 8 }}>
        <Text style={ts.titre}>Les recettes</Text>
        {menu.recettes.map((x) => {
          const r = recipes.find((y) => y.id === x.id)!;
          return (
            <Pressable
              key={x.id}
              accessibilityRole="button"
              accessibilityLabel={`Voir la recette ${r.name}`}
              onPress={() => onOuvrirRecette(r)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}
            >
              <ChefHat size={16} color={couleurs.rouge} />
              <Text style={[ts.texte, { flexShrink: 1, textDecorationLine: 'underline' }]}>{r.name}</Text>
              <Text style={doux}>
                {x.portions} portions · {r.conservation!.congel ? 'se congèle' : 'frigo seulement'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Repliable resume={`Liste de courses (${courses.aAcheter.length} produits + ${courses.placard.length} à vérifier au placard)`}>
        <View style={{ gap: 4 }}>
          {courses.aAcheter.map((i) => (
            <Text key={i.key} style={ts.texte}>
              • {i.label} : {i.purchase}
            </Text>
          ))}
          {!!courses.placard.length && <Text style={[ts.titreChamp, { marginTop: 8 }]}>Placard : à vérifier chez toi</Text>}
          {courses.placard.map((i) => (
            <Text key={i.key} style={doux}>
              • {i.label} : {i.purchase}
            </Text>
          ))}
        </View>
      </Repliable>

      <ContenuSeance seance={seance} jours={menu.jours} />
      <Text style={doux}>
        Menus composés par CoachGo à partir des recettes de l’app. Chaque déroulé est vérifié automatiquement : une seule personne en cuisine, 4 feux et un four
        au plus.
      </Text>
    </Modale>
  );
}

/** Découpe groupée, déroulé minute par minute et rangement jour par jour. */
export function ContenuSeance({
  seance,
  jours: nbJours,
  libelleJour = (j: number) => `Jour ${j}`,
}: {
  seance: Seance;
  jours: number;
  libelleJour?: (j: number) => string;
}) {
  const jours = Array.from({ length: nbJours }, (_, i) => i + 1).filter((j) => seance.rangement.some((x) => x.jour === j));
  return (
    <>
      <View style={{ gap: 6 }}>
        <Text style={ts.titre}>1. Tout éplucher et couper d’un coup</Text>
        <Text style={doux}>Quantités cumulées pour toutes les recettes : lave, épluche et coupe tout avant d’allumer le feu.</Text>
        {seance.aCouper.map((a) => (
          <Text key={a.libelle} style={ts.texte}>
            • {a.libelle.charAt(0).toUpperCase() + a.libelle.slice(1)} : {a.quantite}
          </Text>
        ))}
      </View>

      <View style={{ gap: 10 }}>
        <Text style={ts.titre}>2. Le déroulé, minute par minute</Text>
        <Text style={doux}>
          On commence par ce qui cuit le plus longtemps. Pendant un mijotage ou un passage au four, passe à l’étape suivante. Les temps sont ceux des fiches :
          un plus gros volume peut demander quelques minutes de plus.
        </Text>
        {seance.moments.map((m, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <View style={{ width: 44, paddingTop: 2 }}>
              <Text style={{ fontFamily: polices.texteGras, fontSize: 13, color: couleurs.rouge }}>{heure(m.debut)}</Text>
            </View>
            <View style={{ flexShrink: 1, gap: 2 }}>
              {!!m.recette && <Text style={ts.titreChamp}>{m.recette}</Text>}
              <Text style={[ts.texte, { lineHeight: 21 }]}>{m.texte}</Text>
              <Text style={[doux, { fontSize: 12 }]}>
                {[m.min ? duree(m.min) : '', m.detail, m.attente ? 'tu peux passer à la suite' : ''].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View style={{ gap: 6 }}>
        <Text style={ts.titre}>3. Ranger et manger</Text>
        <Text style={doux}>
          Frigo à 4 °C au plus. Une boîte au congélateur se sort la veille au soir et passe la nuit au frigo. Réchauffe jusqu’à ce que ce soit brûlant au cœur,
          une seule fois.
        </Text>
        {jours.map((j) => (
          <View key={j} style={{ flexDirection: 'row', gap: 10, paddingVertical: 4, borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
            <Text style={[ts.titreChamp, { width: 96, flexShrink: 0 }]}>{libelleJour(j)}</Text>
            <View style={{ flexShrink: 1 }}>
              {seance.rangement
                .filter((x) => x.jour === j)
                .map((x, k) => (
                  <Text key={k} style={ts.texte}>
                    {x.recette} · {x.portions.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} portion{x.portions > 1 ? 's' : ''} ·{' '}
                    {x.ou === 'frigo' ? 'frigo' : 'congélateur (sortir la veille)'}
                  </Text>
                ))}
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

/** « Ma séance batch cooking » : la séance de la veille calculée à partir des plats de la semaine du client. */
export function SeanceDeLaSemaine({
  plan,
  autres,
  libelleJour,
  onFermer,
}: {
  plan: Plan;
  autres: number;
  libelleJour: (j: number) => string;
  onFermer: () => void;
}) {
  const { seance, plats, auMoment } = useMemo(() => seanceDeLaSemaine(plan, autres), [plan, autres]);
  return (
    <Modale titre="Ma séance batch cooking" onFermer={onFermer}>
      {seance ? (
        <>
          <Text style={ts.texte}>
            Cuisine tes {plats} plat{plats > 1 ? 's' : ''} de la semaine en une séance, la veille du premier jour : environ {texteDuree(seance.dureeTotale)}
            {seance.fours.length ? `, four à ${seance.fours.join(' puis ')} °C` : ''}.
          </Text>
          {autres > 0 && <Text style={doux}>Les quantités comptent tout le foyer.</Text>}
          <ContenuSeance seance={seance} jours={7} libelleJour={libelleJour} />
        </>
      ) : (
        <Text style={ts.texte}>Ajoute des déjeuners ou des dîners à ta semaine pour préparer ta séance batch cooking.</Text>
      )}
      {!!auMoment.length && (
        <View style={{ gap: 4, borderRadius: 8, backgroundColor: couleurs.discret, padding: 12 }}>
          <Text style={ts.titreChamp}>À cuisiner la veille ou le jour même</Text>
          <Text style={doux}>Ces plats ne se gardent pas jusqu’au jour prévu : prépare-les la veille au soir ou le jour même.</Text>
          {[...new Set(auMoment.map((x) => x.recette))].map((nom) => {
            const lignes = auMoment.filter((x) => x.recette === nom);
            return (
              <Text key={nom} style={ts.texte}>
                • {nom} ({lignes[0].raison}) : {lignes.map((x) => libelleJour(x.jour)).join(', ')}
              </Text>
            );
          })}
        </View>
      )}
      <Text style={doux}>Les petits déjeuners et collations ne sont pas comptés : ils se préparent en quelques minutes.</Text>
    </Modale>
  );
}
