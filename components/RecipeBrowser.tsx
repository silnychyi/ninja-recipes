"use client";

import Link from "next/link";
import { memo, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RecipeCard } from "@/lib/types";
import { formatMinutes, normalize } from "@/lib/text";
import { HeartIcon, SearchIcon, XIcon } from "./icons";
import { RecipeImage } from "./RecipeImage";
import { cameFromList } from "./nav";
import { useSaved } from "./saved";

const PAGE = 24;
const TIME_OPTIONS = [15, 30, 60];

type Filters = { saved: boolean; time: number | null; appliances: string[]; tags: string[] };
const NO_FILTERS: Filters = { saved: false, time: null, appliances: [], tags: [] };

// Survives client-side navigation (recipe → back), so search, filters and scroll are kept.
const memory = { initialized: false, query: "", filters: NO_FILTERS, limit: PAGE, scrollY: 0 };

export function RecipeBrowser({
  cards,
  appliances,
  tags,
}: {
  cards: RecipeCard[];
  appliances: string[];
  tags: string[];
}) {
  const [query, setQuery] = useState(memory.query);
  const [filters, setFilters] = useState<Filters>(memory.filters);
  const [limit, setLimit] = useState(memory.limit);
  const { saved, toggle, isSaved } = useSaved();
  const q = useDeferredValue(query);

  useEffect(() => {
    memory.query = query;
    memory.filters = filters;
    memory.limit = limit;
  }, [query, filters, limit]);

  // Coming back from a recipe: restore scroll position.
  useLayoutEffect(() => {
    if (cameFromList.value && memory.scrollY) {
      const y = memory.scrollY;
      window.scrollTo(0, y);
      requestAnimationFrame(() => window.scrollTo(0, y));
    }
    cameFromList.value = false;
  }, []);

  // First load: read state from the URL (shareable searches, reloads).
  useEffect(() => {
    if (memory.initialized) return;
    memory.initialized = true;
    const p = new URLSearchParams(window.location.search);
    /* eslint-disable react-hooks/set-state-in-effect */
    if (p.get("q")) setQuery(p.get("q")!);
    setFilters({
      saved: p.get("saved") === "1",
      time: p.get("time") ? Number(p.get("time")) : null,
      appliances: p.getAll("a"),
      tags: p.getAll("tag"),
    });
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (filters.saved) p.set("saved", "1");
    if (filters.time) p.set("time", String(filters.time));
    filters.appliances.forEach((a) => p.append("a", a));
    filters.tags.forEach((t) => p.append("tag", t));
    const s = p.toString();
    const url = `${window.location.pathname}${s ? `?${s}` : ""}`;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", url);
  }, [q, filters]);

  const indexed = useMemo(
    () => cards.map((c) => ({ c, title: normalize(c.t), meta: normalize([...c.a, ...c.g].join(" ")) })),
    [cards],
  );

  const results = useMemo(() => {
    const tokens = normalize(q).split(" ").filter(Boolean);
    const out: { c: RecipeCard; score: number }[] = [];
    for (const { c, title, meta } of indexed) {
      if (filters.saved && !saved.includes(c.s)) continue;
      if (filters.time && !(c.m && c.m <= filters.time)) continue;
      if (filters.appliances.length && !filters.appliances.some((a) => c.a.includes(a))) continue;
      if (filters.tags.length && !filters.tags.some((t) => c.g.includes(t))) continue;
      let score = 0;
      if (tokens.length) {
        let ok = true;
        for (const tok of tokens) {
          if (title.includes(tok)) score += title.split(" ").some((w) => w.startsWith(tok)) ? 10 : 6;
          else if (meta.includes(tok)) score += 4;
          else if (c.h.includes(tok)) score += 2;
          else {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        if (title.startsWith(tokens[0])) score += 5;
      }
      out.push({ c, score });
    }
    if (tokens.length) out.sort((a, b) => b.score - a.score);
    return out.map((r) => r.c);
  }, [indexed, q, filters, saved]);

  // Reset paging whenever the result set changes.
  const resultKey = `${q}|${JSON.stringify(filters)}`;
  const [prevKey, setPrevKey] = useState(resultKey);
  if (prevKey !== resultKey) {
    setPrevKey(resultKey);
    setLimit(PAGE);
  }

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && setLimit((l) => l + PAGE),
      { rootMargin: "800px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [results.length]);

  const toggleIn = (key: "appliances" | "tags", v: string) =>
    setFilters((f) => ({ ...f, [key]: f[key].includes(v) ? f[key].filter((x) => x !== v) : [...f[key], v] }));

  const active = filters.saved || !!filters.time || filters.appliances.length > 0 || filters.tags.length > 0;
  const visible = results.slice(0, limit);

  return (
    <main className="mx-auto max-w-5xl pb-16">
      <header className="flex items-center justify-between px-4 pb-1 pt-safe">
        <h1 className="pt-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/icons/ninja-recipes-wordmark.svg`}
            alt="Ninja Recipes"
            width={92}
            height={60}
            className="h-[60px] w-auto"
          />
        </h1>
        <button
          onClick={() => setFilters((f) => ({ ...f, saved: !f.saved }))}
          className={`mt-3 flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition ${
            filters.saved ? "border-fg bg-fg text-bg" : "border-line text-fg"
          }`}
          aria-pressed={filters.saved}
        >
          <HeartIcon width={16} filled={filters.saved} />
          Saved{saved.length ? ` (${saved.length})` : ""}
        </button>
      </header>

      <div className="sticky top-0 z-20 bg-bg pb-3 pt-3">
        <div className="px-4">
          <label className="flex h-11 items-center gap-2 rounded-full bg-surface-2 px-4">
            <SearchIcon width={18} className="shrink-0 text-muted" />
            <input
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              placeholder="Search recipes or ingredients"
              className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted"
              aria-label="Search recipes"
            />
            {query && (
              <button onClick={() => setQuery("")} className="-mr-1 grid size-7 place-items-center text-muted" aria-label="Clear search">
                <XIcon width={18} />
              </button>
            )}
          </label>
        </div>

        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-4">
          {active && (
            <Chip onClick={() => setFilters(NO_FILTERS)} aria-label="Clear filters">
              <XIcon width={14} /> Clear
            </Chip>
          )}
          {TIME_OPTIONS.map((t) => (
            <Chip
              key={t}
              active={filters.time === t}
              onClick={() => setFilters((f) => ({ ...f, time: f.time === t ? null : t }))}
            >
              Under {t === 60 ? "1 h" : `${t} min`}
            </Chip>
          ))}
          {appliances.map((a) => (
            <Chip key={a} active={filters.appliances.includes(a)} onClick={() => toggleIn("appliances", a)}>
              {a}
            </Chip>
          ))}
          {tags.map((t) => (
            <Chip key={t} active={filters.tags.includes(t)} onClick={() => toggleIn("tags", t)}>
              {t}
            </Chip>
          ))}
        </div>
      </div>

      <p className="px-4 pb-3 pt-1 text-sm text-muted" aria-live="polite">
        {results.length.toLocaleString("en-GB")} {results.length === 1 ? "recipe" : "recipes"}
      </p>

      {results.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <p className="font-semibold">No recipes found</p>
          <p className="mt-1 text-sm text-muted">
            {filters.saved && !saved.length ? "Tap the heart on a recipe to save it." : "Try another word or remove a filter."}
          </p>
          {(query || active) && (
            <button
              onClick={() => {
                setQuery("");
                setFilters(NO_FILTERS);
              }}
              className="mt-5 rounded-full bg-fg px-5 py-2.5 text-sm font-medium text-bg"
            >
              Show all recipes
            </button>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 px-4 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((c, i) => (
            <Card key={c.s} card={c} eager={i < 4} saved={isSaved(c.s)} onToggle={toggle} />
          ))}
        </ul>
      )}
      {limit < results.length && <div ref={sentinel} className="h-10" />}

      <footer className="mt-16 px-6 text-center text-xs leading-relaxed text-muted">
        Unofficial fan project, not affiliated with SharkNinja. Recipes, photos and trademarks belong to their owners — each recipe
        links to its source.
      </footer>
    </main>
  );
}

function Chip({
  active,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      aria-pressed={active}
      className={`flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3.5 text-sm transition ${
        active ? "border-fg bg-fg text-bg" : "border-line bg-bg text-fg"
      } ${className}`}
      {...props}
    />
  );
}

const Card = memo(function Card({
  card,
  eager,
  saved,
  onToggle,
}: {
  card: RecipeCard;
  eager: boolean;
  saved: boolean;
  onToggle: (slug: string) => void;
}) {
  return (
    <li className="relative">
      <Link
        href={`/recipes/${card.s}/`}
        className="block"
        onClick={() => {
          cameFromList.value = true;
          memory.scrollY = window.scrollY;
        }}
      >
        <RecipeImage src={card.i} alt={card.t} width={480} eager={eager} className="aspect-[4/3] w-full rounded-lg" />
        <h2 className="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug">{card.t}</h2>
        <p className="mt-0.5 truncate text-[13px] text-muted">
          {[card.m ? formatMinutes(card.m) : null, card.a[0]].filter(Boolean).join(" · ")}
        </p>
      </Link>
      <button
        onClick={() => onToggle(card.s)}
        className={`absolute right-2 top-2 grid size-8 place-items-center rounded-full shadow-sm ${
          saved ? "bg-fg text-bg" : "bg-white text-black"
        }`}
        aria-label={saved ? "Remove from saved" : "Save recipe"}
        aria-pressed={saved}
      >
        <HeartIcon width={16} filled={saved} />
      </button>
    </li>
  );
});
