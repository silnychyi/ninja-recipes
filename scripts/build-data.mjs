#!/usr/bin/env node
/**
 * Normalises the raw browser export into data/recipes.json (the file the app builds from).
 *
 *   npm run import                       # reads every *.json in data/raw/
 *   npm run import -- path/to/file.json  # or specific files
 *
 * Safe to re-run: it never fetches anything, so you can tweak parsing here and
 * rebuild from the same raw export. Images downloaded by `npm run images`
 * (public/images/recipes/<ID>.webp) are picked up automatically.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW_DIR = path.join(ROOT, "data/raw");
const OUT = path.join(ROOT, "data/recipes.json");
const IMG_DIR = path.join(ROOT, "public/images/recipes");

const inputs = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.existsSync(RAW_DIR)
    ? fs.readdirSync(RAW_DIR).filter((f) => f.endsWith(".json")).map((f) => path.join(RAW_DIR, f))
    : [];

if (!inputs.length) {
  console.error("No raw export found. Put recipes-raw.json in data/raw/ (see scripts/browser-export.js).");
  process.exit(1);
}

// ---------- helpers --------------------------------------------------------------

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", deg: "°", frac12: "½", frac14: "¼", frac34: "¾", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", eacute: "é", egrave: "è", times: "×", reg: "®", trade: "™" };

function clean(s) {
  if (s == null) return "";
  return String(s)
    // the site renders amounts as <span data-metric="100ml" data-imperial="3.5fl. oz"> — prefer metric
    .replace(/<span[^>]*data-metric="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi, "$1")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z0-9]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

function findRecipeLd(ldList) {
  const stack = [...ldList];
  while (stack.length) {
    const node = stack.shift();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      stack.push(...node);
      continue;
    }
    if (arr(node["@type"]).some((t) => String(t).toLowerCase() === "recipe")) return node;
    if (node["@graph"]) stack.push(...arr(node["@graph"]));
    if (node.mainEntity) stack.push(node.mainEntity);
  }
  return null;
}

/** ISO-8601 duration (PT1H30M) → minutes */
function isoMinutes(iso) {
  if (!iso) return undefined;
  if (typeof iso === "number") return iso || undefined;
  const m = String(iso).match(/P(?:(\d+)D)?T?(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+)S)?/i);
  if (!m) return undefined;
  const total = (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0) + Math.round((+m[4] || 0) / 60);
  return total > 0 ? Math.round(total) : undefined;
}

/** "1h 20m", "45m", "24h", "30 min" → minutes */
function textMinutes(s) {
  if (!s) return undefined;
  const h = s.match(/(\d+(?:\.\d+)?)\s*h/i);
  const m = s.match(/(\d+)\s*m(?:in)?/i);
  const total = (h ? parseFloat(h[1]) * 60 : 0) + (m ? +m[1] : 0);
  return total > 0 ? Math.round(total) : undefined;
}

function absolutize(u, base) {
  try {
    return new URL(u, base).href;
  } catch {
    return undefined;
  }
}

function imageOf(ld, raw) {
  for (const img of arr(ld?.image)) {
    const u = typeof img === "string" ? img : img?.url || img?.contentUrl;
    if (u) return absolutize(u, raw.url);
  }
  if (raw.meta?.ogImage) return absolutize(raw.meta.ogImage, raw.url);
  if (raw.dom?.images?.[0]) return absolutize(raw.dom.images[0], raw.url);
  return undefined;
}

/** Lines like "For the sauce:" act as group headings. */
function looksLikeHeading(s) {
  if (/:$/.test(s) && s.length < 60) return true;
  if (/^for the\b/i.test(s) && s.length < 50 && !/\d/.test(s)) return true;
  return false;
}

function groupLines(lines) {
  const groups = [];
  let cur = { items: [] };
  for (const raw of lines) {
    const line = clean(raw);
    if (!line) continue;
    if (looksLikeHeading(line)) {
      if (cur.items.length || cur.title) groups.push(cur);
      cur = { title: line.replace(/:$/, ""), items: [] };
    } else cur.items.push(line);
  }
  if (cur.items.length) groups.push(cur);
  return groups.filter((g) => g.items.length);
}

/** "Step 1 Heat the… Step 2 When…" (or "Step 1Heat…") → separate steps. */
function splitSteps(text) {
  const c = clean(text);
  if (!c) return [];
  if (/\bStep \d{1,2}\s*(?=[A-Z0-9‘'"(])/.test(c)) {
    return c
      .split(/\s*\bStep \d{1,2}\s*(?=[A-Z0-9‘'"(])/)
      .map((p) => p.trim())
      .filter(Boolean);
  }
  // "1. Do this 2. Do that"
  const parts = c.split(/\s(?=\d{1,2}[.)]\s)/).map((p) => p.replace(/^\d{1,2}[.)]\s*/, "").trim());
  return parts.filter(Boolean);
}

/** recipeInstructions: string | string[] | HowToStep[] | HowToSection[]; falls back to page text. */
function methodOf(ld, raw) {
  const groups = [];
  const loose = [];
  for (const node of arr(ld?.recipeInstructions)) {
    if (typeof node === "string") {
      const pieces = node.includes("<li") ? node.split(/<\/li>/i) : node.split(/\n+/);
      pieces.forEach((p) => loose.push(...splitSteps(p)));
    } else if (arr(node?.["@type"]).includes("HowToSection")) {
      const steps = arr(node.itemListElement).flatMap((s) => splitSteps(typeof s === "string" ? s : s.text || s.name));
      if (steps.length) groups.push({ title: clean(node.name) || undefined, steps });
    } else if (node) {
      loose.push(...splitSteps(node.text || node.description || ""));
    }
  }
  if (loose.length) groups.unshift(...groupSteps(loose));
  if (!groups.length) {
    const text = raw.dom?.mainText || "";
    const m = text.match(/Instructions\s*(Step 1[\s\S]*?)(?:Added to cart|CUSTOMERS ALSO VIEWED|Enter your email|$)/);
    if (m) groups.push(...groupSteps(splitSteps(m[1])));
    else if (raw.dom?.steps?.length) groups.push(...groupSteps(raw.dom.steps.map(clean)));
  }
  return groups;
}

function groupSteps(lines) {
  return groupLines(lines).map((g) => ({ title: g.title, steps: g.items }));
}

/** A recipe written as one long paragraph → short steps of 1–2 sentences each. */
function chunkLongStep(text) {
  const sentences = text.match(/[^.!?]+(?:[.!?]+(?=\s+[A-Z‘'"(]|\s*$)|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  const steps = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + " " + s).length > 200) {
      steps.push(cur);
      cur = s;
    } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) steps.push(cur);
  return steps;
}

// Canonical appliance names, matched against product names / page labels.
const APPLIANCES = [
  ["Air Fryer", /air[\s-]?fry|air[\s-]?fryer|dual zone|\bAF\d{3}/i],
  ["Multi-Cooker", /multi[\s-]?cooker|speedi|smart ?lid|pressure cooker|\bOP\d{3}|\bSFP\d|\bON\d{3}/i],
  ["Grill & BBQ", /air grill|health grill|woodfire|smoker|\bbbq\b|\bgrill\b|\bOG\d{3}|\bAG\d{3}/i],
  ["Ice Cream Maker", /creami|ice cream|soft serve|swirl|\bNC\d{3}/i],
  ["Blender", /blender|nutri|auto-?iq|blast|\bCB\d{3}|\bBN\d{3}(?!.*processor)/i],
  ["Food Processor", /food processor|kitchen system|chopper|precision processor/i],
  ["Oven", /\boven\b|double stack|flexdrawer|pizza maker/i],
  ["Slushi", /slushi|slush|frozen drink/i],
  ["Coffee", /coffee|espresso|barista|luxecaf/i],
  ["Toaster", /toaster/i],
  ["Juicer", /juic/i],
  ["Cookware", /cookware|zerostick|knife|knives/i],
];

// Fallback: infer appliance from the functions named in the steps.
const STEP_HINTS = [
  // [name, case-sensitive button/part names, case-insensitive product words]
  ["Ice Cream Maker", /CREAMi|\bSORBET\b|LITE ICE CREAM|RE-SPIN|\bMIX-IN\b|\bGELATO\b|\bMILKSHAKE\b/, /outer bowl|creami/i],
  ["Slushi", /SLUSH|FRAPP[ÉE]|FROZEN (?:JUICE|DRINK|COCKTAIL)/, /slushi/i],
  ["Multi-Cooker", /\bPRESSURE\b|SEAR\/SAUT|SLOW COOK|STEAM ?(?:&|AIR)/, /pressure lid|smart ?lid|speedi|multi[\s-]?cooker|inner pot|\bfoodi\b(?! (?:max )?(?:health )?grill)|pressure cooker|slow cook|\b(?:press|select) saut[eé]|saut[eé] (?:mode|function|setting)|pot in the unit|cooking pot|crisping lid|ninja foodie/i],
  ["Air Fryer", /AIR FRY|AIR CRISP|MAX CRISP|DUAL ZONE/, /crisper plate|zone 1|air[\s-]?fr(?:y|ie)|air crisp/i],
  ["Grill & BBQ", /\bSMOKER?\b|AIR GRILL|\bGRILL\b/, /woodfire|grill grate|grill plate|flat plate|health grill|sizzle|select grill/i],
  ["Blender", /\bBLEND\b|\bJUG\b|\bPITCHER\b/, /blender|auto-?iq|nutri ninja|nutri cup|soup maker|\d(?:\.\d)?\s?l jug/i],
  ["Food Processor", /\bBOWL\b[^.]*\b(?:PULSE|MIX|CHOP|PUREE|DOUGH)\b/, /food processor|kitchen system|precision processor|chopping blade|dough blade/i],
  ["Juicer", /\bJUICER\b/, /juicer|feed chute/i],
  ["Cookware", /ZEROSTICK/, /possible ?p(?:an|ot)|zerostick|ninja (?:frying |sauté |saute )?pan/i],
];

const DIETS = [
  ["Vegan", /\bvegan\b/i],
  ["Vegetarian", /\bvegetarian\b/i],
  ["Gluten-Free", /gluten[\s-]free/i],
  ["Dairy-Free", /dairy[\s-]free/i],
  ["High Protein", /protein/i],
];

const DIFFICULTY = { easy: "Easy", facile: "Easy", fácil: "Easy", einfach: "Easy", medium: "Medium", moyen: "Medium", media: "Medium", mittel: "Medium", hard: "Hard", difficile: "Hard", difícil: "Hard", schwer: "Hard" };

/** Details shown in the page body: food type, time, difficulty, servings, appliance… */
function pageDetails(raw) {
  const text = raw.dom?.mainText || "";
  const out = {};

  const crumb = text.match(/Home Discover Recipes By (?:Food Type|Cuisine) (.+?)(?= £| \{| Price|$)/);
  if (crumb) out.category = crumb[1].replace(/\s+Recipes$/i, "").trim();

  const h1 = clean(raw.h1);
  const k = h1 ? text.indexOf(`${h1} Item No.`) : -1;
  if (k > 0) {
    const before = text.slice(0, k);
    const b = before.lastIndexOf("} ");
    if (b >= 0) out.label = before.slice(b + 2).trim();
  }

  const seg = (text.match(/Jump to Recipe(.*?)(?:Need help choosing| Ingredients)/) || [])[1] || "";
  const product = seg.match(/Prepared with (?:Sale )?(.+?) Model:/);
  if (product) out.product = product[1].replace(/^[\d%]+\s+/, "").trim();
  const total = seg.match(/Total Time ((?:\d+(?:\.\d+)?\s?h\s?)?(?:\d+\s?m(?:in)?)?)/);
  if (total) out.totalTime = textMinutes(total[1]);
  const prep = seg.match(/Prep Time ((?:\d+\s?h\s?)?(?:\d+\s?m(?:in)?)?)/);
  if (prep) out.prepTime = textMinutes(prep[1]);
  const diff = seg.match(/\b(Easy|Medium|Hard|Facile|Fácil|Moyen|Media|Difficile|Difícil|Einfach|Mittel|Schwer)\s+(\d{1,2})\s*$/i);
  if (diff) {
    out.difficulty = DIFFICULTY[diff[1].toLowerCase()];
    out.servings = +diff[2];
  }
  return out;
}

function splitList(v) {
  return arr(v)
    .flatMap((x) => String(x).split(/[,|;]/))
    .map(clean)
    .filter((s) => s && s.length < 40);
}

const titleCase = (s) => s.replace(/\b([a-z])/g, (c) => c.toUpperCase());

// Once `npm run images` has run, only local photos are used (no remote image URLs).
const imagesDownloaded = fs.existsSync(IMG_DIR) && fs.readdirSync(IMG_DIR).some((f) => f.endsWith(".webp"));
function pickImage(id, remote) {
  if (!imagesDownloaded) return remote;
  const ok = ["", "-sm"].every((s) => fs.existsSync(path.join(IMG_DIR, `${id}${s}.webp`)));
  return ok ? `/images/recipes/${id}.webp` : undefined;
}

// ---------- main -----------------------------------------------------------------

const raws = [];
for (const file of inputs) {
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  raws.push(...(Array.isArray(json) ? json : json.recipes || []));
}

const byId = new Map();
const tagCounts = new Map();

for (const raw of raws) {
  const m = raw.url.match(/\/([^/]+)\/(REC[0-9A-Z]+)\.html/);
  if (!m) continue;
  const [, urlSlug, id] = m;
  const ld = findRecipeLd(raw.ld || []);
  const page = pageDetails(raw);

  const title =
    clean(ld?.name) ||
    clean(raw.h1) ||
    clean(raw.meta?.ogTitle || raw.title).replace(/\s*[|–-]\s*(Shark\s*Ninja|Ninja Test Kitchen).*$/i, "");
  if (!title) continue;

  const ingredientLines = arr(ld?.recipeIngredient).length ? arr(ld.recipeIngredient) : raw.dom?.ingredients || [];
  const ingredients = groupLines(ingredientLines);
  const method = methodOf(ld, raw);
  if (method.length === 1 && method[0].steps.length === 1 && method[0].steps[0].length > 250) {
    method[0].steps = chunkLongStep(method[0].steps[0]);
  }
  const stepText = method.flatMap((g) => g.steps).join(" ");

  const keywords = splitList(ld?.keywords);
  const categories = [...splitList(ld?.recipeCategory), ...(page.category ? [page.category] : [])];
  const cuisines = splitList(ld?.recipeCuisine);
  const tools = arr(ld?.tool).map((t) => clean(typeof t === "string" ? t : t?.name));

  const structured = [page.product, page.label, ...keywords, ...tools, ...(raw.breadcrumbs || [])].filter(Boolean).join(" | ");
  let appliances = APPLIANCES.filter(([, re]) => re.test(structured)).map(([name]) => name);
  if (!appliances.length) appliances = STEP_HINTS.filter(([, cs, ci]) => cs.test(stepText) || ci.test(stepText)).map(([name]) => name).slice(0, 2);

  const diets = DIETS.filter(([, re]) => re.test(page.label || "")).map(([name]) => name);
  const tags = [...new Set([...categories, ...cuisines].map((t) => titleCase(t.toLowerCase())).concat(diets))].filter(
    (t) => !APPLIANCES.some(([, re]) => re.test(t)),
  );
  tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));

  const yieldVal = arr(ld?.recipeYield).map(clean).filter(Boolean).sort((a, b) => b.length - a.length)[0];
  const servings = page.servings
    ? `Serves ${page.servings}`
    : yieldVal && /^\d+$/.test(yieldVal)
      ? `Serves ${yieldVal}`
      : yieldVal || undefined;

  let description = clean(ld?.description || raw.meta?.ogDescription || raw.meta?.description);
  if (/^Buy\b.*\bat SharkNinja/i.test(description) || /free delivery/i.test(description)) description = "";

  const nutrition = {};
  if (ld?.nutrition && typeof ld.nutrition === "object") {
    for (const [k, v] of Object.entries(ld.nutrition)) {
      if (k.startsWith("@") || v == null || v === "") continue;
      nutrition[k.replace(/Content$/, "")] = clean(v);
    }
  }

  const prepTime = isoMinutes(ld?.prepTime) || page.prepTime;
  const cookTime = isoMinutes(ld?.cookTime);
  let remoteImage = imageOf(ld, raw);
  if (remoteImage && /chef-headshots|fallback/i.test(remoteImage)) remoteImage = undefined; // generic placeholder, not a dish photo

  byId.set(id, {
    id,
    slug: urlSlug.toLowerCase(),
    title,
    description: description || undefined,
    image: pickImage(id, remoteImage),
    imageRemote: remoteImage,
    url: raw.url,
    prepTime,
    cookTime,
    totalTime: isoMinutes(ld?.totalTime) || page.totalTime || (prepTime || 0) + (cookTime || 0) || undefined,
    servings,
    difficulty: page.difficulty,
    appliances,
    tags,
    keywords: keywords.slice(0, 12),
    ingredients,
    method,
    nutrition: Object.keys(nutrition).length ? nutrition : undefined,
  });
}

// unique slugs
const seen = new Map();
const recipes = [...byId.values()].sort((a, b) => a.title.localeCompare(b.title));
for (const r of recipes) {
  const n = seen.get(r.slug) || 0;
  seen.set(r.slug, n + 1);
  if (n > 0) r.slug = `${r.slug}-${r.id.toLowerCase()}`;
}

fs.writeFileSync(OUT, JSON.stringify(recipes));

const count = (f) => recipes.filter(f).length;
const size = (fs.statSync(OUT).size / 1024 / 1024).toFixed(1);
console.log(`\nWrote ${recipes.length} recipes → data/recipes.json (${size} MB)`);
console.log({
  noSteps: count((r) => !r.method.length),
  singleStep: count((r) => r.method.flatMap((g) => g.steps).length === 1),
  noIngredients: count((r) => !r.ingredients.length),
  noTime: count((r) => !r.totalTime),
  noAppliance: count((r) => !r.appliances.length),
  localImages: count((r) => r.image?.startsWith("/")),
  remoteImages: count((r) => r.image?.startsWith("http")),
  noImage: count((r) => !r.image),
});
const applianceCounts = {};
recipes.forEach((r) => r.appliances.forEach((a) => (applianceCounts[a] = (applianceCounts[a] || 0) + 1)));
console.log("Appliances:", applianceCounts);
console.log(
  "Top tags:",
  [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t, n]) => `${t} (${n})`).join(", "),
);
