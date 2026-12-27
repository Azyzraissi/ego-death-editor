# Ego Death Style

Photo editor in the style of Hayley Williams' "Ego Death at a Bachelorette Party" artwork. The owner tests on an iPhone, often while away from a computer, so mobile Safari comes first.

## Publishing
- Push to `main` = live on https://ego.azyz.dev within about a minute through Cloudflare Builds, connected to this repository (Worker `ego-death-editor`, config in `wrangler.jsonc`, static files from `public/`). To confirm, compare https://ego.azyz.dev/version.json with the pushed commit.
- If a push does not start a build, check that Cloudflare's GitHub app still has access to this repository (github.com/settings/installations).
- The start screen shows the release number ("Version 1.3", in `public/index.html`). Each release the owner asks for goes up by 0.1: change it there and add a section to `CHANGELOG.md`. The build also writes `public/version.json` with the commit, only for checking a deploy.
- **Beta:** the `beta` branch holds the next version. Pushing it updates only its own Cloudflare preview, which `main` shows at ego.azyz.dev/beta/ through `worker.js`; the released version never changes, confirm that after each push. The beta must stay on ego.azyz.dev: the owner uses the Home Screen app, and iOS opens any other address in a pop-up browser. It keeps its last edit in its own database (`DB` in `app.js`). The start screens link to each other ("Try the 1.3 beta", "Back to 1.2"): those are the only full site addresses allowed in the page. To release: merge `beta` into `main`, remove both links, the word "beta", `worker.js` and its lines in `wrangler.jsonc`.
- The editor lives on `ego.azyz.dev`. The bare `azyz.dev` is the owner's portfolio, a separate Worker (`azyz-dev`, repo `Azyzraissi/azyz.dev`): never add that route here. Keep every path relative and never hard-code the domain in the editor.
- The start screen carries the tribute, thanks, a Credits section and the owner's socials (`@azyz.dev`). Full credits with sources are in `CREDITS.md`; keep the two in step.
- This repository is public. The original album covers are never committed: they were only references for cutting out the doodles. The doodles and the app icon belong to the album's creators and are outside the MIT license, as `LICENSE` and `CREDITS.md` say.

## Code
- `public/js/chalk.js`: chalk engine. `stroke()` = coverage (pressure, bristle lanes, running dry) cut by paper speckle, coloured amber to lemon. `weather()` wears down cut-outs.
- `public/js/shapes.js`: procedural doodles in `SHAPES`, each `make(r)` returns strokes in a 0..1 box. Never change an existing `make`: saved edits redraw from their seed. To show a new doodle, also add it to one collection in `COLLECTIONS` (and to `new` while it is new); album cut-outs are listed there too. Also the one-line alphabet.
- `public/js/look.js`: WebGL 2 photo treatment. `PRESETS` (filters), `RAMPS` (their colours at five brightnesses), `GRAINS`, `BORDERS`; `BASE` holds the defaults that let older saved edits open. A filter brings its own grain unless `lk.own` says the grain was chosen by hand. Grain is one layer for all three colours, laid out per picture width. Measured at 1080 px on the concert prints: Film about 9/255 at mid grey, Heavy about 19, neighbouring-pixel correlation about .3, nearly none in deep black. Bigger clumps look bulky. The border is drawn here too, so preview and export match.
- `public/js/app.js`: editor. Positions are in frame units (1 = picture width), so preview and export match. Item types: `proc`, `cut`, `text`, `stroke`, `erase`. Photos and exports keep their own pixels up to `MAX_AREA`; `exportJpeg()` renders the look in tiles to save memory on iPhone.
- `public/js/icons.js`: the one icon set. The rail is icon-only with `aria-label`s. In the card, tabs and the redraw buttons have words (`tb()`), because the owner wants regenerating to be obvious and accessible. Collections, scenes, filters, grains and borders show their names, because the owner asked for simple picking; keep other words out.

## Editor layout (modelled on Procreate, as the owner asked)
- `#rail`: floating tool rail, left or right (remembered), holding tools, tall sliders for the current tool or selected doodle, undo and redo. Anchored at the top so icons never move.
- `#card`: options for the current tool, docked beside the rail at the bottom on phones. The photo glides to fit the free space (`wantPad`/`easePad`).
- `view` = {z, x, y, a}: two fingers zoom, pan and turn. It is only how the picture is looked at: `exportJpeg()` must never use it. Screen to picture goes through `toFrame`, `toScreen` and `turnBack`.
- Two-finger tap undoes, three-finger tap redoes. Two fingers with a doodle selected transform the doodle instead of the view.
- Controls are neutral liquid glass (after glisse.kelvinzhang.com, restyled controls only): grey tint, thin lit rim (`--edge`), capsules, system font, white for Save. `pill()` slides one glass pill to the `aria-pressed` button; `.held` is the pressed state (light under the finger, lens thumb on sliders). Safari cannot bend a live backdrop, so do not rely on refraction. The owner asked for no yellow and no chalk on buttons; chalk belongs to the artwork.
- From 760 px (`wide`) the layout is docked: top bar with zoom, tool strip, photo, inspector with labelled sliders. `knobs()` feeds both the phone's tall sliders and the inspector.
- Mouse and trackpad: pinch or wheel zooms at the pointer (`zoomAt`), trackpad scroll pans, Alt+scroll turns, Space or middle button drags. Never resize a doodle from the wheel. Shortcuts are in the `keydown` handler.
- While the view moves (`moving`) painting uses cheap smoothing; the photo is re-rendered sharp 160 ms after it stops.
- `tools/extract_doodles.py`: cuts the real doodles from `Refrences/` into `public/doodles/` (needs pillow, numpy, scipy). Add a row to `D`, use `SKIP` to drop neighbours. The covers have to be put back in `Refrences/` (ignored by git) to run it.

## What was measured in the references
- Covers: blacks near 25/255, whites near 232, about +2 blue, grain about 8-10/255 at 1000 px and strongest in midtones.
- Ink: amber (215,173,21) through (243,203,36) to lemon (252,219,43). Tone changes stroke by stroke and speckle by speckle; edges are fuzzy; lemon re-inking sits on amber.
- Strokes are about 1.2-2.5% of the picture width, speckle about 1/1600 of it.

## Checks before pushing
- `for f in public/js/*.js; do node --check --input-type=module < $f; done`
- Open at 375x812 and try: pick a photo, add, drag, pinch, draw, rub out, save. Then at 1440x900 with a mouse.
- Saving needs two taps on purpose: iOS only opens the share sheet from a fresh tap, after the picture is ready.
