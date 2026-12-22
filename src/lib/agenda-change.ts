// Le client a placé, déplacé ou sauté une séance dans son agenda : les rappels du téléphone se recalculent
// tout de suite, sans attendre la prochaine ouverture de l'appli.
type Ecouteur = () => void;
const ecouteurs = new Set<Ecouteur>();

export function signalerAgendaChange() {
  for (const e of ecouteurs) e();
}

export function ecouterAgendaChange(e: Ecouteur) {
  ecouteurs.add(e);
  return () => {
    ecouteurs.delete(e);
  };
}
