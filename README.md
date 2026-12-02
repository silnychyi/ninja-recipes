# Ninja Recipes

A fast, mobile-first recipe browser: instant search (titles, ingredients, tags), filters by appliance / time / category, saved recipes, and a step-by-step cooking mode. Static Next.js export, hosted on GitHub Pages.

## 1. Get the recipe data

The source site sits behind a browser check, so the data is collected **in your own browser**:

1. Open <https://www.sharkninja.co.uk/discover/recipes>.
2. DevTools → Console → paste the contents of [`scripts/browser-export.js`](scripts/browser-export.js) → Enter.
3. Leave the tab open (~15–20 min). `recipes-raw.json` downloads when finished.
   - `__recipeExport.status()` shows progress; pasting the script again resumes.
4. Move it to `data/raw/recipes-raw.json`, then:

```bash
npm run import   # → data/recipes.json (+ prints stats: missing steps/images, appliances, tags)
npm run images   # downloads every photo to public/images/recipes/ (800px + 400px WebP, ~75 MB)
```

After `npm run images` the site serves its own photos and no longer depends on remote image URLs. Both commands are safe to re-run; `images` only fetches what's missing.

`npm run import` never fetches anything, so you can tweak [`scripts/build-data.mjs`](scripts/build-data.mjs) (e.g. the appliance rules) and re-run it.
Until you import, the app builds with 6 sample recipes (`npm run import:sample` restores them).

## 2. Develop

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # static site in ./out
```

## 3. Deploy to GitHub Pages

1. Push to a GitHub repo (branch `main`). Commit `data/recipes.json` and `public/images/`; `data/raw/` is git-ignored.
2. Repo → **Settings → Pages → Source: GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` builds and publishes on each push. The base path (`/<repo-name>`) is set automatically.

## How it's built

- `data/recipes.json` → read at build time; every recipe becomes a static page at `/recipes/<slug>/`.
- The home page ships a compact card index (title, image, time, tags, ingredient words), and search/filtering runs in the browser, so no server is needed.
- In cooking mode, appliance functions (`AIR FRY`), temperatures (`200°C`) and durations (`12 minutes`) are picked out of each step and shown in bold.
- Saved recipes are stored in `localStorage`.
- Installable as an app (Share → Add to Home Screen on iPhone); pages and photos you've opened keep working offline.

Unofficial fan project, not affiliated with SharkNinja. Recipes, photos and trademarks belong to their original publisher; each recipe links back to its source.
