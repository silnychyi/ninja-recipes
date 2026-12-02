import { RecipeBrowser } from "@/components/RecipeBrowser";
import { getCards } from "@/lib/recipes";

function counts(values: string[][]) {
  const map = new Map<string, number>();
  values.flat().forEach((v) => map.set(v, (map.get(v) || 0) + 1));
  return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

export default function Home() {
  const cards = getCards();
  const appliances = counts(cards.map((c) => c.a));
  const tags = counts(cards.map((c) => c.g)).slice(0, 16);
  return <RecipeBrowser cards={cards} appliances={appliances} tags={tags} />;
}
