# Low Moon
You are the moon. Drag it and the sea rises beneath it; bring a small boat, and at least one fallen star, to each lighthouse.

- This folder is the whole app, ready for any static https host. For GitHub Pages: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
- `node tools/build.mjs` refreshes `sw.js` (run it after any change, so phones pick up the new version) and also writes `dist/` and `low-moon.zip`, which are not committed.
- No dependencies, no build needed to play: `python3 -m http.server` in this folder, then open it.

## Adding a level
Append an entry to a landscape in `js/levels.js` (the format is described at the top of that file), then:

    node tools/solve.mjs 2-3          # prove it can be finished, with and without all stars; records the hint
    node tools/playtest.mjs 2-3       # simulated novice / regular / sharp players: time taken and wrecks
    node tools/verify.mjs             # replay every recorded proof (run after ANY change to js/sim.js)
    node tools/build.mjs              # refresh sw.js, dist/ and low-moon.zip
    node tools/e2e.cjs                # browser checks: touch, saving, offline, screen sizes (needs Playwright)

`js/sim.js` physics · `js/render.js` art · `js/audio.js` sound · `js/main.js` touch, menus, saving.
Lettering: Grenze and Grenze Gotisch, SIL Open Font License (`fonts/OFL.txt`). Everything else is drawn or synthesised in code.
