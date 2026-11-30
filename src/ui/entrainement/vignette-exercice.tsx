// Petite image carrée d'un exercice dans une liste de choix : une image du milieu de sa vidéo de démonstration (on y
// voit le mouvement, la machine ou le matériel ; à défaut, la miniature de la vidéo), pour distinguer
// d'un coup d'œil des exercices au nom proche (les variantes de machines, par exemple). Sans vidéo, ou si l'image ne
// se charge pas, un carré neutre avec une haltère garde la liste alignée.
import { useState } from 'react';
import { Image, View } from 'react-native';

import { idYoutube, imageMilieuYoutube, miniatureYoutube } from '@/domain/video';
import { Dumbbell } from '@/ui/icones';

import { couleurs } from '../theme';

/** Une vidéo « shorts » est verticale : sa miniature 16:9 a des bandes noires de chaque côté. */
const estVerticale = (url: string) => /\/shorts\//.test(url);

export function VignetteExercice({ videoUrl, taille = 60 }: { videoUrl?: string; taille?: number }) {
  // 0 : image du milieu de la vidéo ; 1 : miniature de la vidéo ; 2 : rien n'a chargé.
  const [essai, setEssai] = useState(0);
  const echec = essai > 1;
  const image = essai === 0 ? imageMilieuYoutube(videoUrl) : miniatureYoutube(videoUrl);
  const cadre = { width: taille, height: taille, borderRadius: 8, overflow: 'hidden' as const, backgroundColor: couleurs.discret };

  if (!image || echec || !idYoutube(videoUrl))
    return (
      <View style={[cadre, { alignItems: 'center', justifyContent: 'center' }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Dumbbell size={Math.round(taille * 0.42)} color={couleurs.texteDoux} />
      </View>
    );

  // Image 320 × 180. Vidéo verticale : on agrandit pour que le carré ne montre que l'image utile, sans les bandes.
  const hauteur = estVerticale(videoUrl!) ? taille * 1.78 : taille;
  const largeur = (hauteur * 16) / 9;
  return (
    <View style={cadre} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image
        key={image}
        source={{ uri: image }}
        onError={() => setEssai((e) => e + 1)}
        resizeMode="cover"
        style={{ position: 'absolute', width: largeur, height: hauteur, left: (taille - largeur) / 2, top: (taille - hauteur) / 2 }}
      />
    </View>
  );
}
