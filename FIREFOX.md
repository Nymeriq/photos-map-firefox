# Firefox port notes

Upstream: https://github.com/gtmcknight/photos-map (MIT, © 2026 Taylor McKnight), version 1.1.0, commit `6a497fb`.

## Differences from upstream
| File | Change |
|---|---|
| `static/manifest.json` | MV3 manifest for Firefox: `background.scripts` instead of `service_worker`, `host_permissions`, `browser_specific_settings.gecko` (id, `data_collection_permissions: none`), no `minimum_chrome_version`. |
| `build.mjs` | esbuild target `firefox140`; the `firefox-compat` plugin (replaces upstream's `sharp-heat`, which it includes) patches `maplibre-gl@6.16.0`. Every replacement must match exactly once, or the build fails. |
| docs | README banner, PRIVACY contact link, LICENSE extra copyright line, this file, `AMO.md`. The upstream website (`site/`) and Chrome store text (`STORE.md`) were removed. |

Source under `src/` is unchanged.

## Why the MapLibre patches
Google Photos sends `Content-Security-Policy: require-trusted-types-for 'script'`; Firefox applies it to content scripts, Chrome does not.
1. `new Worker(url)` with a plain string is blocked → the URL is wrapped in a Trusted Types policy (`photos-map-firefox`, the policy only passes the extension's own worker URL through).
2. In Firefox, objects that arrive from the page-side Worker (and from `fetch`) are cross-realm wrappers; MapLibre's `.constructor` checks throw `Permission denied to access property "constructor"` → worker messages are `structuredClone`d, fetch results are copied, two checks are made exception-safe.

## Tested
Firefox 146-era release build, headless, with the engine on a page served with the same Trusted Types CSP: original → both errors reproduced; port → worker starts, no errors, 60 000 points handled (≈34 ms to hand them over; message copying ≈3–6 ms total). Not tested in CI: the full content script against a live, signed-in Google Photos session (requires a Google account).
