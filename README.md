# Low Moon
You are the moon. Wherever you go, the sea beneath you and a small boat follow: up is up, right is right. Bring the boat to the lighthouse. The star in each level is optional.

- This folder is the whole app, ready for any static https host. For GitHub Pages: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
- `node tools/build.mjs` refreshes `sw.js` (run it after any change, so phones pick up the new version) and also writes `dist/` and `low-moon.zip`, which are not committed.
- No dependencies, no build needed to play: `python3 -m http.server` in this folder, then open it.

## Adding a level
Append an entry to a landscape in `js/levels.js` (the format is described at the top of that file), then:

    node tools/solve.mjs 2-3          # prove it can be finished, with and without the star; records the hint
    node tools/playtest.mjs 2-3       # players with no plan, a sloppy thumb, or one lazy swipe (--needs: is ice / the red moon really needed?)
    node tools/verify.mjs             # replay every recorded proof (run after ANY change to js/sim.js)
    node tools/build.mjs              # refresh sw.js, dist/ and low-moon.zip
    node tools/e2e.cjs                # browser checks: touch, saving, offline, screen sizes (needs Playwright)

A good level: `first-timer` fails and `sloppy` succeeds, so it needs an idea rather than precision. The first landscape is the exception: everyone should succeed.

`js/sim.js` physics · `js/render.js` art · `js/audio.js` sound · `js/main.js` touch, menus, saving.
Lettering: Grenze and Grenze Gotisch, SIL Open Font License (`fonts/OFL.txt`). Everything else is drawn or synthesised in code.
