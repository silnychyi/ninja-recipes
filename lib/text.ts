export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatMinutes(min?: number) {
  if (!min) return "";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h >= 24) {
    const d = Math.round(h / 24);
    return `${d} day${d > 1 ? "s" : ""}`;
  }
  return m ? `${h} h ${m} min` : `${h} h`;
}

/**
 * Image URL for a given display width.
 * Local images (/images/recipes/<ID>.webp) have a 400px "-sm" variant and need the base path;
 * remote Cloudinary URLs are resized on the fly.
 */
export function sizedImage(src: string | undefined, width: number) {
  if (!src) return undefined;
  if (src.startsWith("/")) {
    const file = width <= 480 ? src.replace(/\.webp$/, "-sm.webp") : src;
    return `${process.env.NEXT_PUBLIC_BASE_PATH || ""}${file}`;
  }
  const m = src.match(/^(https:\/\/[^/]+\/image\/upload\/)((?:[a-z]{1,3}_[^/]*\/)*)(.+)$/i);
  if (m) return `${m[1]}w_${width},c_limit/f_auto/q_auto/${m[3]}`;
  return src;
}

// ---------------------------------------------------------------------------
// Step enrichment: highlight appliance functions, temperatures and durations,
// and expose timers.

export type StepToken =
  | { kind: "text"; value: string }
  | { kind: "fn"; value: string }
  | { kind: "temp"; value: string }
  | { kind: "time"; value: string; seconds: number };

const FN_STOP = new Set(["UK", "US", "EU", "OK", "BBQ", "XL", "XXL", "UHT", "PB", "DIY", "TV", "NB", "AM", "PM", "OR", "IF"]);

// One combined regex; order of alternatives matters.
const TOKEN_RE = new RegExp(
  [
    // temperature: 180°C, 180 °C, 350°F, 180C (only when followed by boundary)
    String.raw`(?<temp>\d{2,3}\s?°\s?[CF]\b|\d{2,3}°)`,
    // duration: 10 minutes, 2–3 mins, 1 hour, 30 seconds, 1.5 hrs
    String.raw`(?<time>(?<n1>\d+(?:\.\d+)?)(?:\s?(?:-|–|to)\s?(?<n2>\d+(?:\.\d+)?))?\s?(?<unit>hours?|hrs?|minutes?|mins?|seconds?|secs?)\b)`,
    // UPPERCASE function names: AIR FRY, SEAR/SAUTÉ, START/STOP, RE-SPIN, MAX CRISP
    String.raw`(?<fn>(?<![\p{L}\d])\p{Lu}[\p{Lu}&/\-]+(?:\s(?:&\s)?\p{Lu}[\p{Lu}&/\-]+)*(?![\p{L}\d]))`,
  ].join("|"),
  "gu",
);

export function tokenizeStep(text: string): StepToken[] {
  const out: StepToken[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    const g = m.groups!;
    let token: StepToken | null = null;
    if (g.temp) token = { kind: "temp", value: g.temp.replace(/\s/g, "") };
    else if (g.time) {
      const unit = g.unit.toLowerCase();
      const mult = unit.startsWith("h") ? 3600 : unit.startsWith("m") ? 60 : 1;
      token = { kind: "time", value: g.time, seconds: Math.round(parseFloat(g.n1) * mult) };
    } else if (g.fn && g.fn.length >= 2 && !FN_STOP.has(g.fn)) {
      token = { kind: "fn", value: g.fn };
    }
    if (!token) continue;
    if (m.index! > last) out.push({ kind: "text", value: text.slice(last, m.index) });
    out.push(token);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", value: text.slice(last) });
  return out;
}

/** Leading quantity of an ingredient line, e.g. "2 x 400g tins" / "½ tsp". */
export function splitIngredient(line: string): [string, string] {
  const m = line.match(
    /^((?:[\d¼½¾⅓⅔⅛]+(?:[.,/]\d+)?\s?(?:-|–|to|x|×)?\s?)+(?:(?:g|kg|ml|l|cl|tbsp|tsp|cups?|oz|lb|cm)\b\.?)?)\s*/i,
  );
  if (!m || !m[1].trim()) return ["", line];
  return [m[1].trim(), line.slice(m[0].length)];
}
