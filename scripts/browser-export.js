/*
 * Recipe exporter — run in YOUR browser's DevTools console.
 *
 * 1. Open https://www.sharkninja.co.uk/discover/recipes in Chrome/Firefox/Safari.
 * 2. Open DevTools → Console, paste this whole file, press Enter.
 * 3. Keep the tab open (~15–20 min). A file "recipes-raw.json" downloads at the end.
 * 4. Move it to <project>/data/raw/recipes-raw.json and run `npm run import`.
 *
 * It reads the recipe list from the site's public sitemap and fetches each
 * recipe page with low concurrency. Nothing is parsed into the final shape
 * here — raw structured data (JSON-LD) plus a few DOM fallbacks are saved so
 * the import step can be re-run/tuned offline without fetching again.
 *
 * Helpers while it runs (in the same console):
 *   __recipeExport.status()     – progress
 *   __recipeExport.stop()       – pause after current requests
 *   __recipeExport.download()   – download what's collected so far
 * Re-pasting the script in the same tab resumes and skips finished recipes.
 */
(async () => {
  const CONCURRENCY = 3;
  const DELAY_MS = 350; // pause between requests per worker
  const MAX_RETRIES = 4;

  const state = (window.__recipeExport ??= { results: new Map(), failed: new Map() });
  state.stopped = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const text = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();

  // ---- 1. recipe URLs from the sitemap ------------------------------------
  const sitemapIndex = await (await fetch("/sitemap_index.xml")).text();
  const sitemapUrls = [...sitemapIndex.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const urls = new Set();
  for (const sm of sitemapUrls) {
    try {
      const xml = await (await fetch(new URL(sm).pathname)).text();
      for (const m of xml.matchAll(/https:\/\/www\.sharkninja\.co\.uk\/[^<"\s]+\/REC[0-9A-Z]+\.html/g)) {
        urls.add(m[0]);
      }
    } catch (e) {
      console.warn("sitemap failed", sm, e);
    }
  }
  const todo = [...urls].filter((u) => !state.results.has(u));
  console.log(`%cRecipes in sitemap: ${urls.size}, to fetch: ${todo.length}`, "font-weight:bold");

  // ---- 2. page parser ----------------------------------------------------------
  function listTexts(selectors, doc) {
    for (const sel of selectors) {
      const roots = doc.querySelectorAll(sel);
      for (const root of roots) {
        const items = [...root.querySelectorAll("li")].map(text).filter(Boolean);
        if (items.length >= 2) return items;
      }
    }
    return [];
  }

  function parse(html, url) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const ld = [...doc.querySelectorAll('script[type="application/ld+json"]')]
      .map((s) => {
        try {
          return JSON.parse(s.textContent);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    const meta = (name) =>
      doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute("content") || null;

    const main = doc.querySelector("main") || doc.body;
    // drop obvious noise before taking the text snapshot
    main.querySelectorAll("script, style, noscript, svg, header, footer, nav").forEach((n) => n.remove());

    return {
      url,
      title: text(doc.querySelector("title")),
      h1: text(doc.querySelector("h1")),
      meta: {
        description: meta("description"),
        ogTitle: meta("og:title"),
        ogDescription: meta("og:description"),
        ogImage: meta("og:image"),
        canonical: doc.querySelector('link[rel="canonical"]')?.href || null,
      },
      ld,
      breadcrumbs: [
        ...doc.querySelectorAll('[class*="breadcrumb" i] a, nav[aria-label*="breadcrumb" i] a'),
      ].map(text),
      dom: {
        ingredients: listTexts(['[class*="ingredient" i]', '[id*="ingredient" i]'], doc),
        steps: listTexts(
          [
            '[class*="method" i]',
            '[class*="instruction" i]',
            '[class*="direction" i]',
            '[class*="step" i]',
            '[id*="method" i]',
            '[id*="instruction" i]',
          ],
          doc,
        ),
        images: [...main.querySelectorAll("img")]
          .map((i) => i.getAttribute("src") || i.getAttribute("data-src"))
          .filter((s) => s && !s.startsWith("data:"))
          .slice(0, 5),
        mainText: text(main).slice(0, 12000),
      },
    };
  }

  // ---- 3. fetch loop -----------------------------------------------------------
  let done = 0;
  async function fetchOne(url) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await fetch(url, { credentials: "include" });
        const html = await res.text();
        if (res.ok && !/<title>Just a moment/i.test(html)) {
          state.results.set(url, parse(html, url));
          state.failed.delete(url);
          return;
        }
        if (res.status === 404 || res.status === 410) {
          state.failed.set(url, `HTTP ${res.status}`);
          return;
        }
        state.failed.set(url, `HTTP ${res.status}`);
      } catch (e) {
        state.failed.set(url, String(e));
      }
      await sleep(2000 * 2 ** attempt); // back off
    }
  }

  const queue = [...todo];
  const started = Date.now();
  async function worker() {
    while (queue.length && !state.stopped) {
      const url = queue.shift();
      await fetchOne(url);
      done++;
      if (done % 25 === 0 || !queue.length) {
        const rate = done / ((Date.now() - started) / 1000);
        const eta = Math.round(queue.length / rate / 60);
        console.log(`${state.results.size}/${urls.size} saved · ${state.failed.size} failed · ~${eta} min left`);
      }
      await sleep(DELAY_MS);
    }
  }

  state.download = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      source: location.origin,
      failed: Object.fromEntries(state.failed),
      recipes: [...state.results.values()],
    };
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "recipes-raw.json";
    a.click();
    console.log(`Downloaded ${payload.recipes.length} recipes.`);
  };
  state.stop = () => (state.stopped = true);
  state.status = () => ({ saved: state.results.size, failed: state.failed.size, remaining: queue.length });

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  if (state.stopped) {
    console.log("Stopped. Run __recipeExport.download() to save, or paste the script again to resume.");
    return;
  }
  console.log(`%cDone: ${state.results.size} recipes, ${state.failed.size} failed.`, "font-weight:bold");
  if (state.failed.size) console.log("Failed URLs:", [...state.failed.keys()]);
  state.download();
})();
