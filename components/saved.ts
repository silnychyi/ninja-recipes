"use client";

import { createListStore } from "./store";

const store = createListStore("recipes:saved");

export function useSaved() {
  const saved = store.use();
  return { saved, toggle: store.toggle, isSaved: (slug: string) => saved.includes(slug) };
}
