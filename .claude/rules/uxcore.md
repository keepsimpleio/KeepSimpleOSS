---
paths:
  - 'src/uxcore/**'
  - 'src/pages/uxcore/**'
  - 'src/pages/uxcg/**'
  - 'src/pages/uxcat/**'
  - 'src/pages/uxcp/**'
  - 'src/pages/uxcore-api/**'
---

# UX Core in this repo

- UXCoreOSS was folded in on 2026-05-14. Its source lives under `src/uxcore/` with the parallel `@uxcore/*` aliases; keepsimple code keeps the bare `@components/*` set. Do not rewrite imports across the two trees.
- `public/` is flat. `next.config.js` rewrites `/keepsimple_/*` and `/uxcore_/*` to it so old URLs still resolve; keep those rewrites.
- Strapi can answer HTML during `next build`. `build-fetch-patch.js` (loaded through `NODE_OPTIONS` in `yarn build:staging`) absorbs it, and `getStaticPaths` in `uxcore/[slug]` and `uxcg/[slug]` fails open to `paths: []` with ISR fill. Keep both.
- `_app.tsx` gives the UX Core context a safe-default Proxy. UX Core contexts and `GlobalContext` stay parallel until Wolf calls the cleanup.
- Public URLs (`/uxcore`, `/uxcg`, `/uxcat`, `/uxcp`, `/uxcore-api`) are never renamed.
