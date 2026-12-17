// Photos des recettes maison CoachGo : rangées sous l'identifiant de la recette, et le fichier existe bien.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { recipes } from "../src/domain/nutrition/recettes";

const racine = join(__dirname, "..");
const source = readFileSync(
  join(racine, "src/data/nutrition/photos-recettes.ts"),
  "utf8",
);
const cles = [
  ...source.matchAll(
    /'(maison-[a-z0-9-]+)': require\('\.\.\/\.\.\/\.\.\/(assets\/images\/recettes\/[a-z0-9-]+\.webp)'\)/g,
  ),
];

describe("photos des recettes maison", () => {
  it("chaque photo correspond à une recette maison et à un fichier présent", () => {
    expect(cles.length).toBeGreaterThanOrEqual(16);
    const ids = new Set(recipes.map((r) => r.id));
    for (const [, id, fichier] of cles) {
      expect(ids.has(id), id).toBe(true);
      expect(fichier, id).toBe(`assets/images/recettes/${id}.webp`);
      expect(existsSync(join(racine, fichier)), fichier).toBe(true);
    }
  });

  it("les recettes végétariennes pauvres en FODMAP ajoutées en décembre ont toutes leur photo", () => {
    const avecPhoto = new Set(cles.map(([, id]) => id));
    for (const id of [
      "maison-tofu-gingembre-haricots-verts",
      "maison-curry-tofu-courge-epinards",
      "maison-nouilles-riz-oeuf-tofu-cacahuetes",
      "maison-frittata-pommes-de-terre-epinards-feta",
      "maison-bol-quinoa-tofu-sauce-cacahuete",
      "maison-riz-saute-oeufs-tofu-legumes",
      "maison-courge-feta-oeufs-quinoa",
      "maison-tofu-brouille-pommes-de-terre-epinards",
      "maison-salade-quinoa-tofu-concombre-menthe",
      "maison-porridge-myrtilles-cacahuete",
      "maison-pancakes-avoine-banane-fraises",
      "maison-omelette-epinards-poivron-feta",
      "maison-galettes-pommes-de-terre-carotte-oeuf",
      "maison-dessert-soja-fraises-noix",
      "maison-boules-energie-avoine-cacahuete",
      "maison-smoothie-fraise-banane-soja",
    ])
      expect(avecPhoto.has(id), id).toBe(true);
  });
});
