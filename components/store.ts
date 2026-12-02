"use client";

import { useSyncExternalStore } from "react";

const EMPTY: string[] = [];

/** A string list kept in localStorage, shared by every component that reads it and synced across tabs. */
export function createListStore(key: string) {
  const listeners = new Set<() => void>();
  let snapshot: string[] | null = null;

  const read = (): string[] => {
    if (snapshot) return snapshot;
    try {
      const v = JSON.parse(localStorage.getItem(key) || "[]");
      snapshot = Array.isArray(v) ? v : [];
    } catch {
      snapshot = [];
    }
    return snapshot!;
  };

  const write = (next: string[]) => {
    snapshot = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    listeners.forEach((l) => l());
  };

  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        snapshot = null;
        cb();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  };

  return {
    read,
    write,
    toggle: (v: string) => {
      const cur = read();
      write(cur.includes(v) ? cur.filter((x) => x !== v) : [v, ...cur]);
    },
    use: () => useSyncExternalStore(subscribe, read, () => EMPTY),
  };
}
