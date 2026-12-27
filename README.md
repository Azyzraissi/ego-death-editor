# Ego Death Style

A photo editor for grainy black and white pictures with yellow chalk drawn on top. It is a tribute to Hayley Williams' *Ego Death at a Bachelorette Party*.

**Try it: [ego.azyz.dev](https://ego.azyz.dev)**

- Chalk doodles drawn by code, so no two are the same, and 47 taken from the album's artwork
- Freehand chalk, chalk lettering, and an eraser to tuck chalk behind someone
- Ten filters, five kinds of film grain, print borders, and light, contrast, fade, vignette and warmth
- Made for phones first, with mouse, trackpad and keyboard support on a computer
- Photos keep their full size and never leave your device

## Run it

Plain HTML, CSS and JavaScript, with no dependencies and no build step.

    python3 -m http.server 8787 --directory public

Then open http://localhost:8787. Any static host can serve the `public` folder.

## How it works

| File | What it does |
|---|---|
| `public/js/chalk.js` | The chalk: pressure, bristles, running dry, paper speckle |
| `public/js/shapes.js` | The doodles and the alphabet. Add an entry to `SHAPES` and its name to a collection in `COLLECTIONS` |
| `public/js/look.js` | The photo treatment, in WebGL 2 |
| `public/js/app.js` | The editor |
| `public/js/icons.js` | The interface icons |

## Hosting

Every push to `main` goes live on ego.azyz.dev through a Cloudflare Worker that serves the `public` folder (`wrangler.jsonc`).

## Credits and license

Thank you to Hayley Williams for being awesome. The people behind the album are listed in [CREDITS.md](CREDITS.md). This is an unofficial fan project.

The code is under the [MIT License](LICENSE). The doodles in `public/doodles/` and the app icon come from the album's artwork: they belong to their creators and are not covered by it.

Made by Azyz: [Threads](https://www.threads.net/@azyz.dev), [Instagram](https://www.instagram.com/azyz.dev), [GitHub](https://github.com/Azyzraissi).
