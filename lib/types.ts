export type IngredientGroup = { title?: string; items: string[] };
export type StepGroup = { title?: string; steps: string[] };

export type Recipe = {
  id: string;
  slug: string;
  title: string;
  description?: string;
  image?: string;
  imageRemote?: string;
  url: string;
  prepTime?: number;
  cookTime?: number;
  totalTime?: number;
  servings?: string;
  difficulty?: string;
  appliances: string[];
  tags: string[];
  keywords?: string[];
  ingredients: IngredientGroup[];
  method: StepGroup[];
  nutrition?: Record<string, string>;
};

/** Compact shape shipped to the browser for search/browse. */
export type RecipeCard = {
  s: string; // slug
  t: string; // title
  i?: string; // image
  m?: number; // total minutes
  a: string[]; // appliances
  g: string[]; // tags
  h: string; // search haystack (normalised ingredients + keywords)
};
