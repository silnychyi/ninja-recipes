"use client";

import { useEffect, useRef, useState } from "react";
import type { Recipe } from "@/lib/types";
import { splitIngredient, tokenizeStep } from "@/lib/text";
import { CheckIcon, ChevronLeft, ChevronRight, ClockIcon, ListIcon, XIcon } from "./icons";
import type { FlatStep } from "./RecipeView";
import { Check } from "./RecipeView";
import { StepText } from "./StepText";

export function CookMode({
  recipe,
  steps,
  step,
  setStep,
  checked,
  toggleIngredient,
  onClose,
  onFinish,
}: {
  recipe: Recipe;
  steps: FlatStep[];
  step: number;
  setStep: (n: number) => void;
  checked: Set<string>;
  toggleIngredient: (key: string) => void;
  onClose: () => void;
  onFinish: () => void;
}) {
  const [showIngredients, setShowIngredients] = useState(false);
  const [finished, setFinished] = useState(false);
  const current = steps[step];
  const isLast = step === steps.length - 1;

  const next = () => (isLast ? setFinished(true) : setStep(step + 1));
  const prev = () => (finished ? setFinished(false) : step > 0 && setStep(step - 1));

  // Lock page scroll, keep the screen awake, support keyboard.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let lock: WakeLockSentinel | null = null;
    const requestLock = () =>
      navigator.wakeLock
        ?.request("screen")
        .then((l) => (lock = l))
        .catch(() => {});
    requestLock();
    const onVisible = () => document.visibilityState === "visible" && requestLock();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, []);

  const nextRef = useRef(next);
  const prevRef = useRef(prev);
  useEffect(() => {
    nextRef.current = next;
    prevRef.current = prev;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") nextRef.current();
      if (e.key === "ArrowLeft") prevRef.current();
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Swipe left/right to change step.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY });
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touch.current) return;
    const dx = e.changedTouches[0].clientX - touch.current.x;
    const dy = e.changedTouches[0].clientY - touch.current.y;
    touch.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) nextRef.current();
      else prevRef.current();
    }
  };

  const tokens = current ? tokenizeStep(current.text) : [];
  const fns = [...new Set(tokens.filter((t) => t.kind === "fn").map((t) => t.value))].filter(
    (f) => !/^(START\/STOP|START|STOP|HI|LO|ON|OFF)$/.test(f),
  );
  const temps = [...new Set(tokens.filter((t) => t.kind === "temp").map((t) => t.value))];
  const times = tokens.filter((t) => t.kind === "time");
  const section = [...steps.slice(0, step + 1)].reverse().find((s) => s.section)?.section;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-bg"
      role="dialog"
      aria-modal="true"
      aria-label={`Cooking ${recipe.title}`}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* Top bar */}
      <div className="pt-safe">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pt-1">
          <button onClick={onClose} className="grid size-10 place-items-center rounded-full bg-surface-2" aria-label="Close cooking mode">
            <XIcon />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-sm font-semibold">{finished ? "Done" : `Step ${step + 1} of ${steps.length}`}</p>
            <p className="truncate text-xs text-muted">{recipe.title}</p>
          </div>
          <button
            onClick={() => setShowIngredients(true)}
            className="grid size-10 place-items-center rounded-full bg-surface-2"
            aria-label="Show ingredients"
          >
            <ListIcon />
          </button>
        </div>
        <div className="mx-auto mt-3 flex max-w-2xl gap-1 px-4" aria-hidden>
          {steps.map((s) => (
            <button
              key={s.n}
              tabIndex={-1}
              onClick={() => {
                setFinished(false);
                setStep(s.n);
              }}
              className={`h-1 flex-1 rounded-full ${finished || s.n <= step ? "bg-fg" : "bg-line"}`}
            />
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-2xl flex-col px-6 py-8">
          {finished ? (
            <div className="m-auto text-center">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-fg text-bg">
                <CheckIcon width={28} strokeWidth={2.5} />
              </div>
              <h2 className="mt-4 text-2xl font-bold">Enjoy your meal</h2>
              <p className="mt-1 text-muted">All {steps.length} steps done.</p>
            </div>
          ) : (
            <div key={step} className="animate-[fadeIn_.25s_ease-out]">
              {section && <p className="mb-2 text-sm font-semibold text-muted">{section}</p>}
              <p className="text-[22px] leading-relaxed sm:text-2xl">
                <StepText text={current.text} />
              </p>

              {(fns.length > 0 || temps.length > 0 || times.length > 0) && (
                <div className="mt-6 flex flex-wrap gap-2">
                  {fns.map((f) => (
                    <span key={f} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-sm font-medium">
                      {f}
                    </span>
                  ))}
                  {temps.map((t) => (
                    <span key={t} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-sm font-medium">
                      {t}
                    </span>
                  ))}
                  {times.map((t, i) =>
                    t.kind === "time" ? (
                      <span key={i} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-sm font-medium">
                        <ClockIcon width={15} /> {t.value}
                      </span>
                    ) : null,
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom controls */}
      <div className="border-t border-line bg-bg">
        <div className="mx-auto max-w-2xl px-4 pt-3 pb-safe">
          <div className="flex gap-3">
            <button
              onClick={prev}
              disabled={step === 0 && !finished}
              className="grid h-13 w-14 shrink-0 place-items-center rounded-xl bg-surface-2 disabled:text-muted/40"
              aria-label="Previous step"
            >
              <ChevronLeft width={24} />
            </button>
            {finished ? (
              <button
                onClick={onFinish}
                className="h-13 flex-1 rounded-xl bg-fg text-[16px] font-semibold text-bg active:opacity-80"
              >
                Back to recipe
              </button>
            ) : (
              <button
                onClick={next}
                className="flex h-13 flex-1 items-center justify-center gap-1 rounded-xl bg-fg text-[16px] font-semibold text-bg active:opacity-80"
              >
                {isLast ? "Finish" : "Next step"} <ChevronRight width={18} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Ingredients sheet */}
      {showIngredients && (
        <div className="fixed inset-0 z-10 flex flex-col justify-end bg-black/40" onClick={() => setShowIngredients(false)}>
          <div
            className="max-h-[80dvh] animate-[slideUp_.25s_ease-out] overflow-y-auto rounded-t-[20px] bg-bg px-5 pt-3 pb-safe"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-bold">Ingredients</h2>
              <button onClick={() => setShowIngredients(false)} className="grid size-9 place-items-center rounded-full bg-surface-2" aria-label="Close">
                <XIcon width={18} />
              </button>
            </div>
            {recipe.ingredients.map((g, gi) => (
              <div key={gi} className="mb-3">
                {g.title && <h3 className="mt-2 text-sm font-semibold">{g.title}</h3>}
                <ul className="divide-y divide-line">
                  {g.items.map((item, ii) => {
                    const key = `${gi}:${ii}`;
                    const on = checked.has(key);
                    const [qty, rest] = splitIngredient(item);
                    return (
                      <li key={key}>
                        <button onClick={() => toggleIngredient(key)} className="flex w-full items-start gap-3 py-3 text-left">
                          <Check on={on} />
                          <span className={on ? "text-muted line-through" : ""}>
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
          </div>
        </div>
      )}
    </div>
  );
}
