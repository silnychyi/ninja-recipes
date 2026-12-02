import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Recipe, RecipeCard } from "./types";
import { normalize } from "./text";

let cache: Recipe[] | null = null;

export function getRecipes(): Recipe[] {
  if (!cache) {
    const file = path.join(process.cwd(), "data/recipes.json");
    cache = JSON.parse(fs.readFileSync(file, "utf8")) as Recipe[];
  }
  return cache;
}

export function getRecipe(slug: string): Recipe | undefined {
  return getRecipes().find((r) => r.slug === slug);
}

export function getCards(): RecipeCard[] {
  return getRecipes().map((r) => ({
    s: r.slug,
    t: r.title,
    i: r.image,
    m: r.totalTime,
    a: r.appliances,
    g: r.tags,
    h: normalize(
      [
        ...r.ingredients.flatMap((g) => g.items.map(stripQuantity)),
        ...(r.keywords ?? []),
      ].join(" "),
    ),
  }));
}

/** "200g plain flour, sifted" → "plain flour" — keeps the search index small and relevant. */
function stripQuantity(s: string) {
  return s
    .replace(/\(.*?\)/g, "")
    .split(",")[0]
    .replace(/^[\d¼½¾⅓⅔⅛.,/\s x×-]+/i, "")
    .replace(/^(g|kg|ml|l|tbsp|tsp|cups?|oz|lb|tins?|cans?|cloves?|pinch|handful|large|small|medium)\b\.?\s*(of\s+)?/i, "")
    .trim();
}
