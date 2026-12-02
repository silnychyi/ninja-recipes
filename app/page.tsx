import { RecipeBrowser } from "@/components/RecipeBrowser";
import { getCards } from "@/lib/recipes";

const DIETS = ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "High Protein"];

function counts(values: string[][]) {
  const map = new Map<string, number>();
  values.flat().forEach((v) => map.set(v, (map.get(v) || 0) + 1));
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

export default function Home() {
  const cards = getCards();
  const appliances = counts(cards.map((c) => c.a)).map(([name, count]) => ({ name, count }));
  const tags = counts(cards.map((c) => c.g)).filter(([, n]) => n >= 5).map(([name]) => name);
  return (
    <RecipeBrowser
      cards={cards}
      appliances={appliances}
      meals={tags.filter((t) => !DIETS.includes(t))}
      diets={DIETS.filter((d) => tags.includes(d))}
    />
  );
}
