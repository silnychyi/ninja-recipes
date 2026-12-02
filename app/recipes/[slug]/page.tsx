import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecipeView } from "@/components/RecipeView";
import { getRecipe, getRecipes } from "@/lib/recipes";

export function generateStaticParams() {
  return getRecipes().map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: PageProps<"/recipes/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const r = getRecipe(slug);
  if (!r) return {};
  return { title: r.title, description: r.description, openGraph: { images: r.image ? [r.image] : [] } };
}

export default async function RecipePage({ params }: PageProps<"/recipes/[slug]">) {
  const { slug } = await params;
  const recipe = getRecipe(slug);
  if (!recipe) notFound();
  // imageRemote is only kept in the data for re-downloading; the page uses local photos.
  return <RecipeView recipe={{ ...recipe, imageRemote: undefined, keywords: undefined }} />;
}
