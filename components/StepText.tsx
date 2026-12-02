import { Fragment } from "react";
import { tokenizeStep } from "@/lib/text";

/** Step text with appliance functions, temperatures and durations in bold. */
export function StepText({ text }: { text: string }) {
  return (
    <>
      {tokenizeStep(text).map((t, i) =>
        t.kind === "text" ? (
          <Fragment key={i}>{t.value}</Fragment>
        ) : (
          <span key={i} className="font-semibold">
            {t.value}
          </span>
        ),
      )}
    </>
  );
}
