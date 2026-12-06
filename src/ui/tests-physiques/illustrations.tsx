// Une illustration par famille de tests, dessinée en traits ronds : un cœur qui bat, un saut, un mètre ruban,
// une planche, une barre chargée, un équilibre sur une jambe, un sprint. Sur la fiche, elle orne le bandeau en blanc ;
// dans le catalogue, elle prend la couleur de la famille.
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

import type { FamilleTest } from '@/domain/tests-physiques';

type P = { couleur: string; taille?: number; opacite?: number };

/** Un bonhomme : tête, puis segments [x1, y1, x2, y2] en coordonnées 0-100. */
function Bonhomme({ tete, membres, couleur }: { tete: [number, number]; membres: [number, number, number, number][]; couleur: string }) {
  return (
    <G>
      <Circle cx={tete[0]} cy={tete[1]} r={7} fill={couleur} />
      {membres.map(([a, b, c, d], i) => (
        <Line key={i} x1={a} y1={b} x2={c} y2={d} stroke={couleur} strokeWidth={6} strokeLinecap="round" />
      ))}
    </G>
  );
}

function Cardio({ couleur }: { couleur: string }) {
  return (
    <G>
      <Path d="M50 82 C20 62 10 46 18 32 C25 20 42 20 50 34 C58 20 75 20 82 32 C90 46 80 62 50 82 Z" fill={couleur} opacity={0.25} />
      <Path d="M8 52 H32 L38 40 L46 66 L54 30 L60 52 H92" stroke={couleur} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </G>
  );
}

function Puissance({ couleur }: { couleur: string }) {
  return (
    <G>
      <Line x1={20} y1={92} x2={80} y2={92} stroke={couleur} strokeWidth={4} strokeLinecap="round" opacity={0.4} />
      <Path d="M30 80 Q50 66 70 80" stroke={couleur} strokeWidth={3} strokeDasharray="3 6" fill="none" strokeLinecap="round" opacity={0.6} />
      <Bonhomme
        couleur={couleur}
        tete={[50, 14]}
        membres={[
          [50, 24, 50, 50],
          [50, 30, 34, 12],
          [50, 30, 66, 12],
          [50, 50, 40, 64],
          [40, 64, 44, 76],
          [50, 50, 60, 64],
          [60, 64, 56, 76],
        ]}
      />
    </G>
  );
}

function Morpho({ couleur }: { couleur: string }) {
  return (
    <G>
      <Rect x={14} y={40} width={72} height={22} rx={6} fill={couleur} opacity={0.25} />
      <Rect x={14} y={40} width={72} height={22} rx={6} stroke={couleur} strokeWidth={4} fill="none" />
      {[24, 34, 44, 54, 64, 74].map((x, i) => (
        <Line key={x} x1={x} y1={40} x2={x} y2={i % 2 ? 48 : 52} stroke={couleur} strokeWidth={3} strokeLinecap="round" />
      ))}
      <Circle cx={50} cy={20} r={9} stroke={couleur} strokeWidth={4} fill="none" />
      <Path d="M50 29 V36" stroke={couleur} strokeWidth={4} strokeLinecap="round" />
      <Path d="M30 78 Q50 70 70 78 Q50 90 30 78 Z" fill={couleur} opacity={0.4} />
    </G>
  );
}

function Renfo({ couleur }: { couleur: string }) {
  return (
    <G>
      <Line x1={8} y1={80} x2={92} y2={80} stroke={couleur} strokeWidth={4} strokeLinecap="round" opacity={0.4} />
      <Bonhomme
        couleur={couleur}
        tete={[20, 46]}
        membres={[
          [26, 52, 80, 66],
          [30, 54, 30, 70],
          [30, 70, 40, 70],
          [80, 66, 86, 74],
        ]}
      />
    </G>
  );
}

function Force({ couleur }: { couleur: string }) {
  return (
    <G>
      <Line x1={10} y1={24} x2={90} y2={24} stroke={couleur} strokeWidth={5} strokeLinecap="round" />
      <Rect x={8} y={10} width={10} height={28} rx={3} fill={couleur} />
      <Rect x={82} y={10} width={10} height={28} rx={3} fill={couleur} />
      <Bonhomme
        couleur={couleur}
        tete={[50, 40]}
        membres={[
          [50, 48, 50, 70],
          [50, 54, 34, 42],
          [34, 42, 34, 26],
          [50, 54, 66, 42],
          [66, 42, 66, 26],
          [50, 70, 40, 92],
          [50, 70, 60, 92],
        ]}
      />
    </G>
  );
}

function Equilibre({ couleur }: { couleur: string }) {
  return (
    <G>
      <Path d="M30 94 Q50 86 70 94" stroke={couleur} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.4} />
      <Bonhomme
        couleur={couleur}
        tete={[50, 14]}
        membres={[
          [50, 24, 50, 54],
          [50, 32, 22, 30],
          [50, 32, 78, 30],
          [50, 54, 50, 90],
          [50, 54, 66, 66],
          [66, 66, 54, 74],
        ]}
      />
    </G>
  );
}

function Vitesse({ couleur }: { couleur: string }) {
  return (
    <G>
      {[30, 44, 58].map((y) => (
        <Line key={y} x1={6} y1={y} x2={24} y2={y} stroke={couleur} strokeWidth={4} strokeLinecap="round" opacity={0.45} />
      ))}
      <Bonhomme
        couleur={couleur}
        tete={[64, 14]}
        membres={[
          [62, 24, 52, 52],
          [60, 30, 76, 40],
          [76, 40, 84, 30],
          [60, 30, 44, 38],
          [44, 38, 40, 48],
          [52, 52, 72, 64],
          [72, 64, 70, 84],
          [52, 52, 38, 66],
          [38, 66, 26, 62],
        ]}
      />
    </G>
  );
}

const DESSINS: Record<FamilleTest, (p: { couleur: string }) => React.JSX.Element> = {
  cardio: Cardio,
  puissance: Puissance,
  morpho: Morpho,
  renfo: Renfo,
  force: Force,
  equilibre: Equilibre,
  vitesse: Vitesse,
};

export function IllustrationFamille({ famille, couleur, taille = 96, opacite = 1 }: P & { famille: FamilleTest }) {
  const Dessin = DESSINS[famille];
  return (
    <Svg width={taille} height={taille} viewBox="0 0 100 100" opacity={opacite} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Dessin couleur={couleur} />
    </Svg>
  );
}
