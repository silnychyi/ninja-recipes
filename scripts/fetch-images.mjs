#!/usr/bin/env node
/**
 * Downloads every recipe image into public/images/recipes/ so the site doesn't
 * depend on remote image URLs:
 *   <ID>.webp     800px wide (recipe page)
 *   <ID>-sm.webp  400px wide (cards)
 *
 *   npm run images     # skips files that already exist; safe to re-run
 *
 * Afterwards data/recipes.json points at the local files.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DATA = path.join(ROOT, "data/recipes.json");
const DIR = path.join(ROOT, "public/images/recipes");
const CONCURRENCY = 6;
const SIZES = [
  ["", 800],
  ["-sm", 400],
];

fs.mkdirSync(DIR, { recursive: true });
const recipes = JSON.parse(fs.readFileSync(DATA, "utf8"));

/** SharkNinja images are served by Cloudinary, which can resize + convert on the fly. */
function variantUrl(src, width) {
  // .../image/upload/<transformations like f_auto/q_auto/>/<path>
  const m = src.match(/^(https:\/\/[^/]+\/image\/upload\/)((?:[a-z]{1,3}_[^/]*\/)*)(.+)$/i);
  if (!m) return src; // not Cloudinary: download as-is
  return `${m[1]}w_${width},c_limit/f_webp/q_auto/${m[3]}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function download(url, file) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "recipe-image-fetcher/1.0" } });
      if (res.status === 404) return false;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 200) throw new Error("empty image");
      fs.writeFileSync(file, buf);
      return true;
    } catch (e) {
      if (attempt === 3) {
        console.warn(`  failed ${url}: ${e.message}`);
        return false;
      }
      await sleep(1000 * 2 ** attempt);
    }
  }
}

const jobs = [];
for (const r of recipes) {
  const src = r.imageRemote || (r.image?.startsWith("http") ? r.image : null);
  if (!src) continue;
  r.imageRemote = src;
  for (const [suffix, width] of SIZES) {
    const file = path.join(DIR, `${r.id}${suffix}.webp`);
    if (!fs.existsSync(file) || fs.statSync(file).size === 0) jobs.push({ url: variantUrl(src, width), file });
  }
}

console.log(`${recipes.length} recipes, ${jobs.length} images to download`);
let done = 0;
let failed = 0;
const started = Date.now();
async function worker() {
  while (jobs.length) {
    const job = jobs.shift();
    if (!(await download(job.url, job.file))) failed++;
    if (++done % 200 === 0) console.log(`  ${done} downloaded (${Math.round((Date.now() - started) / 1000)}s)`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// Local file when we have it; otherwise no image (placeholder) rather than a remote URL.
let local = 0;
for (const r of recipes) {
  if (fs.existsSync(path.join(DIR, `${r.id}.webp`)) && fs.existsSync(path.join(DIR, `${r.id}-sm.webp`))) {
    r.image = `/images/recipes/${r.id}.webp`;
    local++;
  } else delete r.image;
}
fs.writeFileSync(DATA, JSON.stringify(recipes));

const bytes = fs.readdirSync(DIR).reduce((s, f) => s + fs.statSync(path.join(DIR, f)).size, 0);
console.log(`Done. ${local}/${recipes.length} recipes use local images · ${failed} not available (re-run to retry) · ${(bytes / 1024 / 1024).toFixed(0)} MB on disk`);
