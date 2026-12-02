"use client";

import { createListStore } from "./store";

/** The Ninja appliances the user owns — saved on this device. */
const store = createListStore("recipes:appliances");

export function useMyAppliances() {
  return { mine: store.use(), toggle: store.toggle, set: store.write };
}
