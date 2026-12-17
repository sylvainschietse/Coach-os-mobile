// Garde d'écran : si une partie de l'écran plante à l'affichage, on montre un message et « Réessayer »
// au lieu d'une page entièrement blanche (React retire tout l'arbre quand une erreur de rendu n'est pas attrapée).
import { Component, type ReactNode } from 'react';
import { View } from 'react-native';

import { Bouton, Carte, Texte } from './composants';
import { couleurs } from './theme';

type Props = {
  children: ReactNode;
  /** Ce qui n'a pas pu s'afficher, pour le message (« Mes records »). */
  nom?: string;
  /** Change quand on ouvre une autre page : la garde repart de zéro. */
  cle?: string;
};
type Etat = { erreur: Error | null; cle?: string };

export class GardeEcran extends Component<Props, Etat> {
  state: Etat = { erreur: null, cle: this.props.cle };

  static getDerivedStateFromError(erreur: Error): Partial<Etat> {
    return { erreur };
  }

  static getDerivedStateFromProps(props: Props, etat: Etat): Partial<Etat> | null {
    return props.cle !== etat.cle ? { erreur: null, cle: props.cle } : null;
  }

  componentDidCatch(erreur: Error) {
    console.error(`[GardeEcran] ${this.props.nom ?? 'écran'} :`, erreur);
  }

  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <Carte style={{ borderColor: couleurs.rouge }}>
        <Texte>{this.props.nom ? `« ${this.props.nom} » n’a pas pu s’afficher.` : 'Cette page n’a pas pu s’afficher.'}</Texte>
        <Texte doux style={{ fontSize: 14 }}>Réessaie : si ça recommence, préviens ton coach.</Texte>
        <View>
          <Bouton libelle="Réessayer" variante="secondaire" onPress={() => this.setState({ erreur: null })} />
        </View>
      </Carte>
    );
  }
}
