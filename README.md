# Ego Death Style

A photo editor for grainy black and white pictures with yellow chalk drawn on top. It is a tribute to Hayley Williams' *Ego Death at a Bachelorette Party*.

**Try it: [ego.azyz.dev](https://ego.azyz.dev)**

- Chalk doodles drawn by code, so no two are the same
- Freehand chalk, chalk lettering, and an eraser to tuck chalk behind someone
- Black and white, contrast, grain, fade, vignette and warmth
- Made for phones first, with mouse, trackpad and keyboard support on a computer
- Photos never leave your device

## Run it

Plain HTML, CSS and JavaScript, with no dependencies and no build step.

    python3 -m http.server 8787 --directory public

Then open http://localhost:8787. Any static host can serve the `public` folder.

## How it works

| File | What it does |
|---|---|
| `public/js/chalk.js` | The chalk: pressure, bristles, running dry, paper speckle |
| `public/js/shapes.js` | The doodles and the alphabet. Add an entry to `SHAPES` and it shows up in the editor |
| `public/js/look.js` | The photo treatment, in WebGL 2 |
| `public/js/app.js` | The editor |
| `public/js/icons.js` | The interface icons |

## Not included

The version at ego.azyz.dev also has doodles taken from the album artwork. They are not mine to license, so they are not in this repository, and the editor hides their tab without them.

## Credits

Thank you to Hayley Williams for being awesome, to her label Post Atlantic, and to Luum Studio, who designed the album. This is an unofficial fan project. It is not affiliated with or endorsed by any of them.

Made by Azyz: [Threads](https://www.threads.net/@azyz.dev), [Instagram](https://www.instagram.com/azyz.dev), [GitHub](https://github.com/Azyzraissi). The code is under the [MIT License](LICENSE).
