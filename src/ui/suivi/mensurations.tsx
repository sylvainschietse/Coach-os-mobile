import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { depot } from '@/data';
import { alimentation } from '@/data/alimentation';
import { lireCaptureBalance } from '@/data/capture-balance';
import { jourLocal } from '@/domain/crm';
import { formaterDate, lireDate } from '@/domain/programmes';
import { estDeLaBalance } from '@/domain/balance';
import { saisieDepuisCapture } from '@/domain/capture-balance';
import { CHAMPS_MENSURATIONS, erreursMensuration, erreursTaille, evolution, formaterNombre, imc, lireNombre } from '@/domain/suivi';
import type { Mensuration } from '@/domain/types';
import { nouvelId } from '@/lib/identifiant';
import { useCharger } from '@/lib/useCharger';

import { Bouton, Carte, Chargement, ChampTexte, Erreur, Puce, Puces, SousTitre, Texte } from '../composants';
import { useAccordIa } from '../alimentation/photo';
import { couleurs, espace, polices } from '../theme';
import { BalanceConnectee } from './balance';
import { Courbe } from './courbe';

const signe = (n: number) => (n > 0 ? `+${formaterNombre(n)}` : formaterNombre(n));

/**
 * Capture d'écran de l'appli de la balance (Renpho…) : Claude lit les valeurs affichées et remplit le formulaire.
 * Rien n'est enregistré avant que le client (ou le coach) relise et appuie sur « Enregistrer ».
 */
function CaptureBalance({ onLue, parCoach }: { parCoach?: boolean; onLue: (valeurs: Record<string, string>, date: string | undefined, message: string) => void }) {
  const accordIa = useAccordIa();
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');

  async function choisir() {
    setErreur('');
    try {
      const choix = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (choix.canceled || !choix.assets[0]) return;
      setEnCours(true);
      // Une capture est haute et pleine de petits chiffres : 1100 px de large les gardent lisibles.
      const largeur = Math.min(1100, choix.assets[0].width || 1100);
      const image = await ImageManipulator.manipulate(choix.assets[0].uri).resize({ width: largeur }).renderAsync();
      const reduite = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
      const lecture = await lireCaptureBalance(reduite.base64!, 'image/jpeg');
      const { valeurs, date, lues } = saisieDepuisCapture(lecture, jourLocal(new Date()));
      if (!lues) {
        setErreur(lecture.remarque || 'Aucune mesure lue sur cette capture. Essaie avec l’écran de détail de ta pesée.');
        return;
      }
      onLue(
        valeurs,
        date,
        `${lues} mesure${lues > 1 ? 's' : ''} lue${lues > 1 ? 's' : ''} sur la capture. Vérifie-les, corrige si besoin, puis enregistre.`,
      );
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Lecture impossible');
    } finally {
      setEnCours(false);
    }
  }

  if (accordIa.refuse)
    return (
      <View style={{ gap: espace(2) }}>
        <Texte doux style={{ fontSize: 13 }}>
          Pour lire une capture de ta balance, elle sera envoyée à Claude (Anthropic, États-Unis) puis oubliée. Tu peux couper cet accord dans « Mes
          données ».
        </Texte>
        <Bouton variante="discret" libelle="J’accepte l’analyse de mes photos par l’IA" onPress={accordIa.accepter} chargement={accordIa.envoi} />
        {accordIa.erreur && <Erreur message={accordIa.erreur} />}
      </View>
    );
  return (
    <View style={{ gap: espace(2) }}>
      <Bouton variante="secondaire" libelle={parCoach ? 'Remplir avec une capture de la balance' : 'Remplir avec une capture de ma balance'} onPress={choisir} chargement={enCours} />
      <Texte doux style={{ fontSize: 13 }}>
        {parCoach
          ? 'Une capture du détail de la pesée (Renpho Health ou autre) : graisse viscérale, muscle, protéines, âge métabolique… sont remplis pour toi.'
          : 'Dans Renpho Health (ou l’appli de ta balance), ouvre le détail de ta pesée et fais une capture d’écran : graisse viscérale, muscle, protéines, âge métabolique… seront remplis pour toi.'}
      </Texte>
      {!!erreur && <Erreur message={erreur} />}
    </View>
  );
}

function Saisie({ clientId, onAjoute, parCoach }: { clientId: string; onAjoute: () => void; parCoach?: boolean }) {
  const [date, setDate] = useState(formaterDate(jourLocal(new Date())));
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [composition, setComposition] = useState(false);
  const [lue, setLue] = useState('');

  async function enregistrer() {
    const jour = lireDate(date);
    const m: Mensuration = { id: nouvelId(), clientId, date: jour ?? '', note: note.trim() || undefined };
    for (const c of CHAMPS_MENSURATIONS) m[c.cle] = lireNombre(valeurs[c.cle] ?? '');
    const liste = erreursMensuration(m);
    if (!jour) liste.unshift('Date illisible : écris-la comme 20/10/2026.');
    setErreurs(liste);
    if (liste.length) return;
    setEnCours(true);
    try {
      await depot.ajouterMensuration(m);
      setValeurs({});
      setNote('');
      setLue('');
      onAjoute();
    } catch (e) {
      setErreurs([e instanceof Error ? e.message : 'Enregistrement impossible']);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Carte>
      <SousTitre>Nouvelle mesure</SousTitre>
      <Texte doux style={{ fontSize: 14 }}>
        {parCoach
          ? 'Les mesures prises en séance. Ton client les voit dans son suivi, avec ses courbes.'
          : 'Remplis seulement ce que tu as mesuré. Idéalement le matin, à jeun, toujours dans les mêmes conditions.'}
      </Texte>
      <CaptureBalance
        parCoach={parCoach}
        onLue={(lues, jour, message) => {
          setValeurs({ ...valeurs, ...lues });
          if (jour) setDate(formaterDate(jour));
          setComposition(true);
          setLue(message);
          setErreurs([]);
        }}
      />
      {!!lue && <Texte style={{ fontSize: 14, color: couleurs.vert }}>{lue}</Texte>}
      <ChampTexte libelle="Date" valeur={date} onChange={setDate} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace(3) }}>
        {CHAMPS_MENSURATIONS.filter((c) => !c.composition || composition).map((c) => (
          <View key={c.cle} style={{ flexBasis: '46%', flexGrow: 1 }}>
            <ChampTexte
              libelle={c.unite ? `${c.libelle} (${c.unite})` : `${c.libelle} (indice)`}
              type="nombre"
              valeur={valeurs[c.cle] ?? ''}
              onChange={(t) => setValeurs({ ...valeurs, [c.cle]: t })}
            />
          </View>
        ))}
      </View>
      <Pressable accessibilityRole="button" onPress={() => setComposition(!composition)} hitSlop={8}>
        <Texte style={{ fontSize: 14, color: couleurs.rouge }}>
          {composition ? 'Masquer la composition corporelle' : 'Composition corporelle (balance) : graisse viscérale, muscle, eau…'}
        </Texte>
      </Pressable>
      <ChampTexte libelle="Note (facultatif)" valeur={note} onChange={setNote} />
      {erreurs.length > 0 && <Erreur message={erreurs.join('\n')} />}
      <Bouton libelle="Enregistrer" onPress={enregistrer} chargement={enCours} />
    </Carte>
  );
}

/**
 * Taille : rangée dans le profil (elle sert aussi aux besoins caloriques), pas à chaque mesure puisqu'elle ne bouge pas.
 * Avec la dernière pesée, elle donne l'IMC.
 */
function Taille({ clientId, saisie, poidsKg }: { clientId: string; saisie: boolean; poidsKg?: number }) {
  // Enveloppé : un profil absent (null) ne doit pas se confondre avec un chargement en cours.
  const { donnee, erreur: erreurChargement, recharger } = useCharger(() => alimentation.profil(clientId).then((p) => ({ p })), `taille-${clientId}`);
  const profil = donnee?.p;
  const [texte, setTexte] = useState<string>();
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  if (!donnee && !erreurChargement) return null;
  const taille = profil?.tailleCm;
  const valeurIMC = imc(poidsKg, taille);

  async function enregistrer() {
    const cm = lireNombre(texte ?? '');
    const liste = erreursTaille(cm);
    setErreur(liste.join('\n'));
    if (liste.length) return;
    setEnCours(true);
    try {
      await alimentation.enregistrerProfil({ ...(profil ?? { clientId, regimes: [] }), tailleCm: cm });
      setTexte(undefined);
      recharger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Carte>
      <SousTitre>Taille</SousTitre>
      {erreurChargement && <Erreur message={erreurChargement} />}
      <Texte style={{ fontSize: 15 }}>
        {taille ? `${formaterNombre(taille)} cm` : 'Pas encore renseignée.'}
        {valeurIMC !== undefined && (
          <Texte doux style={{ fontSize: 14 }}>
            {'  '}· IMC {formaterNombre(valeurIMC)} (avec la dernière pesée)
          </Texte>
        )}
      </Texte>
      {saisie && (
        <>
          <ChampTexte
            libelle={taille ? 'Corriger la taille (cm)' : 'Taille (cm)'}
            type="nombre"
            valeur={texte ?? ''}
            placeholder={taille ? String(taille) : '170'}
            onChange={setTexte}
          />
          {erreur !== '' && <Erreur message={erreur} />}
          <Bouton libelle="Enregistrer la taille" variante="discret" desactive={!texte?.trim()} onPress={enregistrer} chargement={enCours} />
        </>
      )}
    </Carte>
  );
}

function Ligne({ m, onSupprime }: { m: Mensuration; onSupprime: () => void }) {
  const [confirmer, setConfirmer] = useState(false);
  const valeurs = CHAMPS_MENSURATIONS.filter((c) => m[c.cle] !== undefined).map((c) => `${c.libelle} ${formaterNombre(m[c.cle] as number)} ${c.unite}`.trimEnd());
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: couleurs.bordure, paddingTop: espace(2), gap: espace(1) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Texte style={{ fontWeight: '600' }}>
          {formaterDate(m.date)}
          {estDeLaBalance(m) && (
            <Texte doux style={{ fontSize: 13, fontWeight: '400' }}>
              {'  '}· balance connectée
            </Texte>
          )}
        </Texte>
        {!confirmer ? (
          <Pressable accessibilityRole="button" onPress={() => setConfirmer(true)} hitSlop={8}>
            <Texte doux style={{ fontSize: 13 }}>
              Supprimer
            </Texte>
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', gap: espace(4) }}>
            <Pressable accessibilityRole="button" onPress={onSupprime} hitSlop={8}>
              <Texte style={{ fontSize: 13, color: couleurs.rouge }}>Confirmer</Texte>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirmer(false)} hitSlop={8}>
              <Texte doux style={{ fontSize: 13 }}>
                Annuler
              </Texte>
            </Pressable>
          </View>
        )}
      </View>
      <Texte doux style={{ fontSize: 14 }}>
        {valeurs.join(' · ')}
      </Texte>
      {m.note && <Texte style={{ fontSize: 14 }}>« {m.note} »</Texte>}
    </View>
  );
}

type EvolutionChamp = { c: (typeof CHAMPS_MENSURATIONS)[number]; e: NonNullable<ReturnType<typeof evolution>> };

/**
 * Une courbe à la fois : le client choisit la mesure (mensurations, puis composition corporelle de la balance), l'écart
 * depuis la première mesure est en tête. Une mesure notée une seule fois a déjà sa puce : sa courbe se dessine à la suivante.
 */
function Evolution({ evolutions }: { evolutions: EvolutionChamp[] }) {
  const [cle, setCle] = useState(evolutions[0].c.cle);
  const { c, e } = evolutions.find((x) => x.c.cle === cle) ?? evolutions[0];
  const groupes = [
    { titre: 'Mensurations', liste: evolutions.filter((x) => !x.c.composition) },
    { titre: 'Composition corporelle', liste: evolutions.filter((x) => x.c.composition) },
  ].filter((g) => g.liste.length);
  return (
    <Carte>
      <SousTitre>Évolution</SousTitre>
      {groupes.map((g) => (
        <View key={g.titre} style={{ gap: espace(2) }}>
          {groupes.length > 1 && (
            <Texte doux style={{ fontSize: 13 }}>
              {g.titre}
            </Texte>
          )}
          <Puces>
            {g.liste.map((x) => (
              <Puce key={x.c.cle} libelle={x.c.libelle} actif={x.c.cle === c.cle} onPress={() => setCle(x.c.cle)} />
            ))}
          </Puces>
        </View>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: espace(2), flexWrap: 'wrap' }}>
        <Texte style={{ fontSize: 26, fontFamily: polices.texteGras }}>
          {formaterNombre(e.dernier.valeur)} {c.unite}
        </Texte>
        <Texte doux style={{ fontSize: 14 }}>
          {e.points.length > 1 ? `${`${signe(e.ecart)} ${c.unite}`.trimEnd()} depuis le ${formaterDate(e.premier.date)}` : `le ${formaterDate(e.dernier.date)}`}
        </Texte>
      </View>
      {e.points.length > 1 ? (
        <Courbe key={c.cle} points={e.points} unite={c.unite} libelle={c.libelle} />
      ) : (
        <Texte doux style={{ fontSize: 14 }}>
          Une seule mesure pour l’instant : la courbe se dessine dès la prochaine.
        </Texte>
      )}
    </Carte>
  );
}

/** Mensurations : saisie, évolution depuis la première mesure, historique. Le coach voit la même chose et peut aussi saisir (mesures prises en séance). */
export function Mensurations({ clientId, saisie = true, parCoach }: { clientId: string; saisie?: boolean; parCoach?: boolean }) {
  const { donnee, erreur, recharger } = useCharger(() => depot.mensurations(clientId), `mensurations-${clientId}`);
  const evolutions = donnee
    ? CHAMPS_MENSURATIONS.flatMap((c): EvolutionChamp[] => {
        const e = evolution(donnee, c.cle);
        return e ? [{ c, e }] : [];
      })
    : [];

  return (
    <View style={{ gap: espace(4) }}>
      <Taille clientId={clientId} saisie={saisie && !parCoach} poidsKg={donnee ? evolution(donnee, 'poidsKg')?.dernier.valeur : undefined} />
      {saisie && !parCoach && <BalanceConnectee clientId={clientId} onSynchro={recharger} />}
      {saisie && <Saisie clientId={clientId} onAjoute={recharger} parCoach={parCoach} />}
      {erreur && <Erreur message={erreur} />}
      {!donnee && !erreur && <Chargement />}
      {evolutions.length > 0 && <Evolution evolutions={evolutions} />}
      {donnee && donnee.length === 0 && <Texte doux>Aucune mesure enregistrée pour l’instant.</Texte>}
      {donnee && donnee.length > 0 && (
        <Carte>
          <SousTitre>Historique</SousTitre>
          {donnee.map((m) => (
            <Ligne
              key={m.id}
              m={m}
              onSupprime={async () => {
                await depot.supprimerMensuration(m.id);
                recharger();
              }}
            />
          ))}
        </Carte>
      )}
    </View>
  );
}
