"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Recipe } from "@/lib/types";
import { formatMinutes, splitIngredient } from "@/lib/text";
import { ApplianceIcon } from "./ApplianceIcon";
import { CookMode } from "./CookMode";
import { CheckIcon, ChevronLeft, ExternalIcon, HeartIcon, ShareIcon } from "./icons";
import { cameFromList } from "./nav";
import { RecipeImage } from "./RecipeImage";
import { useSaved } from "./saved";

export type FlatStep = { text: string; section?: string; n: number };

export function RecipeView({ recipe }: { recipe: Recipe }) {
  const router = useRouter();
  const { isSaved, toggle } = useSaved();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
  const [cooking, setCooking] = useState(false);
  const [cookStep, setCookStep] = useState(0);

  const steps: FlatStep[] = useMemo(() => {
    let n = 0;
    return recipe.method.flatMap((g) => g.steps.map((text, i) => ({ text, section: i === 0 ? g.title : undefined, n: n++ })));
  }, [recipe]);
  const ingredientCount = recipe.ingredients.reduce((s, g) => s + g.items.length, 0);

  const toggleIngredient = (key: string) =>
    setChecked((c) => {
      const next = new Set(c);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const goBack = () => (cameFromList.value ? router.back() : router.push("/"));
  const share = async () => {
    const data = { title: recipe.title, url: window.location.href };
    if (navigator.share) await navigator.share(data).catch(() => {});
    else await navigator.clipboard?.writeText(data.url);
  };
  const saved = isSaved(recipe.slug);

  const meta = [
    recipe.totalTime ? formatMinutes(recipe.totalTime) : null,
    recipe.servings ? (/^\d/.test(recipe.servings) && !/serv|portion|make/i.test(recipe.servings) ? `Makes ${recipe.servings}` : recipe.servings) : null,
    recipe.difficulty ?? null,
  ].filter(Boolean) as string[];

  return (
    <main className="mx-auto min-h-dvh max-w-2xl pb-32">
      <div className="relative">
        <RecipeImage src={recipe.image} alt={recipe.title} width={1000} eager className="aspect-[4/3] w-full" />
        <div className="absolute inset-x-0 top-0 flex justify-between p-3 pt-safe">
          <RoundButton onClick={goBack} label="Back">
            <ChevronLeft width={22} />
          </RoundButton>
          <div className="flex gap-2">
            <RoundButton onClick={share} label="Share">
              <ShareIcon width={19} />
            </RoundButton>
            <RoundButton onClick={() => toggle(recipe.slug)} label={saved ? "Remove from saved" : "Save recipe"} active={saved}>
              <HeartIcon width={20} filled={saved} />
            </RoundButton>
          </div>
        </div>
      </div>

      <div className="px-5 pt-5">
        <h1 className="text-[24px] font-bold leading-tight tracking-tight">{recipe.title}</h1>
        {recipe.appliances.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {recipe.appliances.map((a) => (
              <span key={a} className="flex h-8 items-center gap-1.5 rounded-full bg-surface-2 pl-2 pr-3 text-[13px] font-medium">
                <ApplianceIcon name={a} size={18} /> {a}
              </span>
            ))}
          </div>
        )}
        {meta.length > 0 && <p className="mt-2.5 text-sm text-muted">{meta.join(" · ")}</p>}
        {recipe.description && <p className="mt-3 text-[15px] leading-relaxed text-muted">{recipe.description}</p>}
      </div>

      <section className="px-5 pt-6">
        <h2 className="border-b border-line pb-2 text-lg font-bold">
          Ingredients <span className="font-normal text-muted">({ingredientCount})</span>
        </h2>
        {recipe.ingredients.length === 0 && <Empty text="No ingredient list for this recipe." />}
        {recipe.ingredients.map((g, gi) => (
          <div key={gi} className="mt-2">
            {g.title && <h3 className="pb-1 pt-3 text-sm font-semibold">{g.title}</h3>}
            <ul className="divide-y divide-line">
              {g.items.map((item, ii) => {
                const key = `${gi}:${ii}`;
                const on = checked.has(key);
                const [qty, rest] = splitIngredient(item);
                return (
                  <li key={key}>
                    <button
                      onClick={() => toggleIngredient(key)}
                      className="flex w-full items-start gap-3 py-3 text-left"
                      aria-pressed={on}
                    >
                      <Check on={on} />
                      <span className={`text-[16px] leading-snug ${on ? "text-muted line-through" : ""}`}>
                        {qty && <span className="font-semibold">{qty} </span>}
                        {rest}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {recipe.nutrition && <Nutrition data={recipe.nutrition} />}
      </section>

      <div className="mt-10 px-5 text-center">
        <a
          href={recipe.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-muted underline underline-offset-4"
        >
          View original recipe <ExternalIcon width={14} />
        </a>
      </div>

      {/* Bottom bar */}
      {!cooking && steps.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pt-3">
          <div className="mx-auto max-w-2xl px-4 pb-safe">
            {steps.length > 0 && (
              <button
                onClick={() => {
                  const next = steps.findIndex((s) => !doneSteps.has(s.n));
                  setCookStep(next === -1 ? 0 : next);
                  setCooking(true);
                }}
                className="h-13 w-full rounded-xl bg-fg text-[16px] font-semibold text-bg active:opacity-80"
              >
                {doneSteps.size > 0 && doneSteps.size < steps.length
                  ? `Continue cooking · step ${doneSteps.size + 1} of ${steps.length}`
                  : `Start cooking · ${steps.length} ${steps.length === 1 ? "step" : "steps"}`}
              </button>
            )}
          </div>
        </div>
      )}

      {cooking && (
        <CookMode
          recipe={recipe}
          steps={steps}
          step={cookStep}
          setStep={(n) => {
            setCookStep(n);
            // mirror progress back into the method list
            setDoneSteps(new Set(steps.filter((s) => s.n < n).map((s) => s.n)));
          }}
          checked={checked}
          toggleIngredient={toggleIngredient}
          onClose={() => setCooking(false)}
          onFinish={() => {
            setDoneSteps(new Set(steps.map((s) => s.n)));
            setCooking(false);
          }}
        />
      )}
    </main>
  );
}

export function Check({ on }: { on: boolean }) {
  return (
    <span
      className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border ${
        on ? "border-fg bg-fg text-bg" : "border-fg/40"
      }`}
    >
      {on && <CheckIcon width={12} strokeWidth={3} />}
    </span>
  );
}

function RoundButton({
  onClick,
  label,
  active,
  children,
}: {
  onClick: () => void;
  label: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`grid size-10 place-items-center rounded-full shadow-sm ${active ? "bg-fg text-bg" : "bg-white text-black"}`}
    >
      {children}
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-10 text-center text-sm text-muted">{text}</p>;
}

function Nutrition({ data }: { data: Record<string, string> }) {
  const entries = Object.entries(data).filter(([k]) => !/servingSize/i.test(k));
  if (!entries.length) return null;
  return (
    <div className="mt-8">
      <h3 className="mb-2 text-sm font-semibold">Nutrition</h3>
      <dl className="divide-y divide-line text-sm">
        {entries.map(([k, v]) => (
          <div key={k} className="flex justify-between py-2">
            <dt className="capitalize text-muted">{k.replace(/([A-Z])/g, " $1").toLowerCase()}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
