# Submitting to addons.mozilla.org (AMO)

## Build the reviewable package
```
npm ci --ignore-scripts
npm run check          # type check + 32 tests
node build.mjs         # → dist/
cd dist && zip -qr -X ../photo-map-for-google-photos-firefox-1.1.0.xpi . && cd ..
git archive --format=zip -o photo-map-source-1.1.0.zip HEAD   # source for the reviewers
```
Lint: `npx addons-linter dist` (0 errors; warnings explained below).

## Notes for the reviewer (paste into "Notes to Reviewer")
- Open-source port of "Map for Google Photos" (MIT) by Taylor McKnight, https://github.com/gtmcknight/photos-map . Port: https://github.com/Nymeriq/photos-map-firefox . Differences are listed in FIREFOX.md.
- Build: Node 22+, `npm ci --ignore-scripts && node build.mjs` produces `dist/` exactly as submitted (esbuild, minified; `engine.js` bundles maplibre-gl 6.16.0, `maplibre-gl-worker.mjs` is copied unmodified from the npm package).
- Lint warnings `UNSAFE_VAR_ASSIGNMENT` (import): they are in `maplibre-gl-worker.mjs` (lines 5 and 7), unmodified upstream MapLibre worker code. It uses `import()` on a `blob:` URL it creates itself, only for MapLibre's optional custom-cluster-property expressions; this extension never supplies any, and no remote code is loaded. Separately, `content.js` loads the extension's own `engine.js` with `import(chrome.runtime.getURL("engine.js"))` (always a URL inside the extension). Warnings do not block submission.
- The worker script is fetched from the extension (`moz-extension://`) and started through a Trusted Types policy, required because Google Photos enforces `require-trusted-types-for 'script'`.
- No remote code. Network: only `tiles.openfreemap.org` (map tiles/fonts, no cookies, see PRIVACY.md) and Google Photos' own endpoints through the user's signed-in session. No analytics/telemetry. `data_collection_permissions`: none (photo metadata stays in `storage.local`).
- Permissions: `storage`/`unlimitedStorage` (cache of photo locations on the user's computer), host `https://photos.google.com/*` (content script).
- Testing needs a Google account with geotagged photos; open photos.google.com and click "Map" in the left menu.

## Listing text
- Name: Photo Map for Google Photos  (do not put "Firefox" or "Mozilla" in the name: AMO rejects trademarks in add-on names)
- Summary: A map of where your Google Photos pictures were taken. Locations stay on your computer.
- Description: see README.md. Include the credit line: "Firefox port of 'Map for Google Photos' by Taylor McKnight (MIT) — https://github.com/gtmcknight/photos-map . Not affiliated with Google."
- Category: Photos, Music & Videos. Licence: MIT. Privacy policy: PRIVACY.md (raw GitHub URL or paste text). Support site: the repo's issues page.
- Screenshot: `docs/map.jpg` (from upstream, used with attribution; replace with your own screenshot if you prefer).
