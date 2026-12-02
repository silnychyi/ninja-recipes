"use client";

import Link from "next/link";
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RecipeCard } from "@/lib/types";
import { formatMinutes, normalize } from "@/lib/text";
import { ApplianceIcon } from "./ApplianceIcon";
import { HeartIcon, PlusIcon, SearchIcon, SlidersIcon, XIcon } from "./icons";
import { useMyAppliances } from "./myAppliances";
import { RecipeImage } from "./RecipeImage";
import { cameFromList } from "./nav";
import { useSaved } from "./saved";

const PAGE = 24;
const TIME_OPTIONS = [15, 30, 60];

// `appliances` narrows to specific appliances; `all` ignores the user's saved "my appliances".
type Filters = { saved: boolean; time: number | null; appliances: string[]; tags: string[]; all: boolean };
const NO_FILTERS: Filters = { saved: false, time: null, appliances: [], tags: [], all: false };
type Appliance = { name: string; count: number };

// Survives client-side navigation (recipe → back), so search, filters and scroll are kept.
const memory = { initialized: false, query: "", filters: NO_FILTERS, limit: PAGE, scrollY: 0 };

export function RecipeBrowser({
  cards,
  appliances,
  meals,
  diets,
}: {
  cards: RecipeCard[];
  appliances: Appliance[];
  meals: string[];
  diets: string[];
}) {
  const [query, setQuery] = useState(memory.query);
  const [filters, setFilters] = useState<Filters>(memory.filters);
  const [limit, setLimit] = useState(memory.limit);
  const [sheet, setSheet] = useState(false);
  const closeSheet = useCallback(() => setSheet(false), []);
  const { saved, toggle, isSaved } = useSaved();
  const { mine: mineRaw, toggle: toggleMine } = useMyAppliances();
  const mine = useMemo(() => appliances.map((a) => a.name).filter((n) => mineRaw.includes(n)), [appliances, mineRaw]);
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
      all: p.get("all") === "1",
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
    if (filters.all) p.set("all", "1");
    const s = p.toString();
    const url = `${window.location.pathname}${s ? `?${s}` : ""}`;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", url);
  }, [q, filters]);

  const indexed = useMemo(
    () => cards.map((c) => ({ c, title: normalize(c.t), meta: normalize([...c.a, ...c.g].join(" ")) })),
    [cards],
  );

  // Saved "my appliances" apply unless the user picked specific ones, opened Saved, or chose "Show all".
  const useMine = mine.length > 0 && !filters.all && !filters.saved && filters.appliances.length === 0;

  const results = useMemo(() => {
    const tokens = normalize(q).split(" ").filter(Boolean);
    const out: { c: RecipeCard; score: number }[] = [];
    for (const { c, title, meta } of indexed) {
      if (filters.saved && !saved.includes(c.s)) continue;
      if (filters.time && !(c.m && c.m <= filters.time)) continue;
      if (filters.appliances.length && !filters.appliances.some((a) => c.a.includes(a))) continue;
      if (useMine && !mine.some((a) => c.a.includes(a))) continue;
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
  }, [indexed, q, filters, saved, useMine, mine]);

  // Reset paging whenever the result set changes.
  const resultKey = `${q}|${JSON.stringify(filters)}|${useMine && mine.join()}`;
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
  const extraCount = (filters.time ? 1 : 0) + filters.tags.length;
  // Quick appliance chips: the ones the user owns, plus any picked from a shared link.
  const rowAppliances = [...mine, ...filters.appliances.filter((a) => !mine.includes(a))];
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
            height={40}
            className="h-[40px] w-auto"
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

        <div className="no-scrollbar mt-3 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain px-4">
          <Chip onClick={() => setSheet(true)} className="pl-3">
            <SlidersIcon width={16} /> Filters
            {extraCount > 0 && (
              <span className="ml-0.5 grid size-5 place-items-center rounded-full bg-fg text-[11px] font-semibold text-bg">
                {extraCount}
              </span>
            )}
          </Chip>
          {rowAppliances.length === 0 && (
            <Chip onClick={() => setSheet(true)} className="border-dashed pl-3">
              <PlusIcon width={16} /> My Ninja appliances
            </Chip>
          )}
          {rowAppliances.map((a) => (
            <Chip key={a} active={filters.appliances.includes(a)} onClick={() => toggleIn("appliances", a)} className="pl-2.5">
              <ApplianceIcon name={a} size={20} /> {a}
            </Chip>
          ))}
          {filters.time && (
            <Chip active onClick={() => setFilters((f) => ({ ...f, time: null }))} aria-label="Remove time filter">
              {timeLabel(filters.time)} <XIcon width={14} />
            </Chip>
          )}
          {filters.tags.map((t) => (
            <Chip key={t} active onClick={() => toggleIn("tags", t)} aria-label={`Remove ${t} filter`}>
              {t} <XIcon width={14} />
            </Chip>
          ))}
        </div>
      </div>

      <p className="px-4 pb-3 pt-1 text-sm text-muted" aria-live="polite">
        {results.length.toLocaleString("en-GB")} {results.length === 1 ? "recipe" : "recipes"}
        {useMine && " for your appliances"}
      </p>

      {results.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <p className="font-semibold">No recipes found</p>
          <p className="mt-1 text-sm text-muted">
            {filters.saved && !saved.length ? "Tap the heart on a recipe to save it." : "Try another word or remove a filter."}
          </p>
          {useMine ? (
            <button
              onClick={() => setFilters((f) => ({ ...f, all: true }))}
              className="mt-5 rounded-full bg-fg px-5 py-2.5 text-sm font-medium text-bg"
            >
              Search all appliances
            </button>
          ) : (query || active) && (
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

      {sheet && (
        <FilterSheet
          appliances={appliances}
          meals={meals}
          diets={diets}
          mine={mine}
          toggleMine={toggleMine}
          filters={filters}
          setFilters={setFilters}
          count={results.length}
          onClose={closeSheet}
        />
      )}
    </main>
  );
}

const timeLabel = (t: number) => `Under ${t === 60 ? "1 h" : `${t} min`}`;

function FilterSheet({
  appliances,
  meals,
  diets,
  mine,
  toggleMine,
  filters,
  setFilters,
  count,
  onClose,
}: {
  appliances: Appliance[];
  meals: string[];
  diets: string[];
  mine: string[];
  toggleMine: (name: string) => void;
  filters: Filters;
  setFilters: React.Dispatch<React.SetStateAction<Filters>>;
  count: number;
  onClose: () => void;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const toggleTag = (t: string) =>
    setFilters((f) => ({ ...f, tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] }));

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filters"
        className="mx-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl animate-[slideUp_.25s_ease-out] flex-col rounded-t-[20px] bg-bg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-lg font-bold">Filters</h2>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-full bg-surface-2" aria-label="Close">
            <XIcon width={18} />
          </button>
        </div>

        <div className="no-scrollbar overflow-y-auto px-4">
          <FilterGroup title="My Ninja appliances">
            <div className="grid grid-cols-2 gap-2">
              {appliances.map(({ name, count: n }) => {
                const on = mine.includes(name);
                return (
                  <button
                    key={name}
                    onClick={() => toggleMine(name)}
                    aria-pressed={on}
                    title={`${n} ${n === 1 ? "recipe" : "recipes"}`}
                    className={`flex h-12 items-center gap-2.5 rounded-xl border px-3 text-left transition ${
                      on ? "border-fg bg-fg text-bg" : "border-line"
                    }`}
                  >
                    <ApplianceIcon name={name} size={24} className="shrink-0" />
                    <span className="line-clamp-2 text-[14px] font-medium leading-tight">{name}</span>
                  </button>
                );
              })}
            </div>
          </FilterGroup>

          <FilterGroup title="Cooking time">
            <div className="flex flex-wrap gap-2">
              {TIME_OPTIONS.map((t) => (
                <Chip key={t} active={filters.time === t} onClick={() => setFilters((f) => ({ ...f, time: f.time === t ? null : t }))}>
                  {timeLabel(t)}
                </Chip>
              ))}
            </div>
          </FilterGroup>

          {meals.length > 0 && (
            <FilterGroup title="Meal">
              <div className="flex flex-wrap gap-2">
                {meals.map((t) => (
                  <Chip key={t} active={filters.tags.includes(t)} onClick={() => toggleTag(t)}>
                    {t}
                  </Chip>
                ))}
              </div>
            </FilterGroup>
          )}

          {diets.length > 0 && (
            <FilterGroup title="Diet">
              <div className="flex flex-wrap gap-2">
                {diets.map((t) => (
                  <Chip key={t} active={filters.tags.includes(t)} onClick={() => toggleTag(t)}>
                    {t}
                  </Chip>
                ))}
              </div>
            </FilterGroup>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-line px-4 pt-3 pb-safe">
          <button
            onClick={() => setFilters((f) => ({ ...NO_FILTERS, saved: f.saved }))}
            className="h-12 px-2 text-sm font-medium underline underline-offset-4"
          >
            Clear
          </button>
          <button onClick={onClose} className="h-12 flex-1 rounded-xl bg-fg text-[15px] font-semibold text-bg active:opacity-80">
            Show {count.toLocaleString("en-GB")} {count === 1 ? "recipe" : "recipes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="py-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      {children}
    </section>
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
      className={`flex h-9 shrink-0 snap-start items-center gap-1 whitespace-nowrap rounded-full border px-3.5 text-sm transition ${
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
