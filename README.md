# xsavikx.github.io

The hub page for [xsavikx.github.io](https://xsavikx.github.io) — an index of
[Yurii Serhiichuk](https://github.com/xSAVIKx)'s GitHub Pages project sites. The primary
site is [serhiichuk.dev](https://serhiichuk.dev/); this repo exists to make the project
sites published under the `xsavikx.github.io` origin discoverable, crawlable, and
agent-friendly.

## Important: this repo owns `robots.txt` for the whole origin

**`robots.txt` is only ever honoured when it is served from the root of an origin** —
`https://xsavikx.github.io/robots.txt`. That file is generated and published by this
repo (`scripts/lib/render-seo.mjs` → `dist/robots.txt`), and it governs **every** path
under `xsavikx.github.io`, including every project site hosted at
`xsavikx.github.io/<project>/`.

If a project site's own repository ships a `robots.txt` — for example
`cloud-cache-action/robots.txt`, published as `https://xsavikx.github.io/cloud-cache-action/robots.txt`
— **crawlers ignore it**. A `robots.txt` at a sub-path is not a valid robots.txt as far
as the standard is concerned; only the origin-root copy counts. So:

- Do not expect a per-project `robots.txt` to have any effect on crawling. It will not,
  no matter how correct it looks.
- If a project site needs to be excluded from crawling (or a crawler needs different
  rules for it), that rule belongs in **this** repo's robots.txt generation
  (`scripts/lib/render-seo.mjs`), not in the project's own repo.
- A future maintainer who edits or debugs a project site's `robots.txt` and doesn't see
  it take effect: this is why. Come back here instead.

## What this is

`src/index.html`, `src/404.html`, and `src/styles.css` are hand-written templates.
The build generates the project card grid, the 404 project list, `robots.txt`,
`sitemap.xml`, `sitemap-pages.xml`, `llms.txt`, `llms-full.txt`, `projects.json` and the
release feed `releases.xml` from live calls to the GitHub API (`scripts/lib/discover.mjs`).
The build copies the other files from `src/` and from `identity/` without a change. The
social card `src/og.png` is a committed file: `npm run og` makes it, not the build. The build enumerates the
owner's public, non-fork, non-archived repositories that have GitHub Pages enabled and
turns each one into a card and a set of SEO/LLM-discovery entries.

**When a new project site is published, this repo needs no edit.** The next build
(triggered by push, the daily schedule, or a manual dispatch — see
`.github/workflows/deploy.yml`) will discover it via the GitHub API and add it
automatically. The same is true in reverse: archive or unpublish Pages on a repo and it
drops out of the next build.

## Build and verify

```sh
npm test      # unit tests: node --test "test/**/*.test.mjs"
npm run build # calls the live GitHub API, writes dist/
npm run check # offline quality gate on dist/ (scripts/check-dist.mjs)
npm run og    # makes src/og.svg and src/og.png; needs Chromium or Chrome
npm run verify # live checks against the deployed site (post-deploy only)
```

- `npm run build` writes the deployable site to `dist/` (gitignored). It makes real
  GitHub API calls, so it needs network access and benefits from a `GITHUB_TOKEN` in the
  environment to avoid the GitHub API's low unauthenticated rate limit.
- `npm run verify` (`scripts/verify.mjs`) checks the site as actually deployed —
  live HTTP requests against `https://xsavikx.github.io` and the known project URLs. It
  is deliberately **not** part of the deploy workflow, because those URLs don't exist
  until after a deploy has already happened; run it by hand after a deploy to confirm
  everything is live.

## Zero dependencies, on purpose

This repo has no `node_modules` and no `dependencies` or `devDependencies` at all. Everything is written against Node.js 24+ built-in APIs (`node:test`, `fetch`,
`node:fs/promises`, etc.), as plain ESM `.mjs` files. There is nothing to `npm install`
and nothing to audit for supply-chain risk — that tradeoff is intentional for a small,
low-churn static site, not an oversight.

## Architecture

`docs/ARCHITECTURE.md` covers the module layout, how the project list is
discovered, the sitemap index routing rule, and the constraints worth preserving.

## Deployment

`.github/workflows/deploy.yml` runs on push to `main`, on a daily schedule (so a newly
published project site shows up even without a push to this repo), and on manual
dispatch. It runs `npm test`, `npm run build` and `npm run check` on Node 24, then
publishes `dist/` to GitHub Pages via `actions/deploy-pages`. A failed check stops the
deploy.
