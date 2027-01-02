# ram-kumar-kalimuthu.github.io

Personal portfolio of Ram Kumar K, served by GitHub Pages at https://ram-kumar-kalimuthu.github.io/. Pages serves the files as they are: edit the HTML or CSS, push to `main`, and Pages republishes within a minute or two. The only build step is for the home page's 3D scenes (see below), and its output, `assets/js/world.js`, is committed.

- `index.html`: the home page, a portfolio under a painted cherry tree. An opening with a ball game on painted terraces, one section per flagship project with its own 3D scene, then study and work, smaller projects and contact.
- `work/fedids-bench/index.html`: the FedIDS-Bench case study, served at `/work/fedids-bench/`.
- `assets/home.css`: the home page's styles.
- `assets/js/`: the home page's scripts, plain modules with no build step. `main.js` ties the page to the painting: seasons, touch, the chart's controls, the words. `stage.js` owns the two canvases that carry the tree, the petals, the chart and the pond. `tree.js`, `plant.js` and `shapes.js` grow the branch, `petals.js`, `swarm.js` and `air.js` move the petals, `paint.js` and `shaders.js` draw them, and `themes.js` holds the five seasons.
- `assets/js/world.js`: the five 3D scenes, built from `src/world/` (do not edit it by hand). It loads after the page is ready.
- `assets/art/`: the painted sheets the canvases draw with (petals, brush strokes, the thread ball).
- `assets/img/`: pictures. `kotoba-*` come from Kotoba Line, run from its repository as of 30 December 2026: the home screen on a learner's first day, and a flashcard with sample progress. `sad-*` come from Startup AI Dashboard, run locally from its repository (the FastAPI backend and the Streamlit frontend on its pinned requirements) with the sample CSV it falls back to, so the numbers in them are sample values, not market data. The `-1280` copies are the ones the page uses, and `ink-*` are the same screens in one ink. `branch-*` are stills of the tree for browsers without WebGL, and `mark-*` are the red pencil marks.
- `assets/fonts/`: Zen Antique Soft, Zen Antique and Zen Kaku Gothic New for the home page, cut down to Latin, kana and the kanji the page uses, and Schibsted Grotesk for the case study. All are under the SIL Open Font License (`OFL-*.txt`).
- `assets/site.css` and `assets/site.js`: the case study's design system and its small enhancements.
- `fedids-sim.js` and `fedids-sim.css`: the interactive FedIDS-Bench round on the case study page. Every `[data-fedids-sim]` element mounts itself.
- `assets/posters/`: stills of the scenes before they were repainted. No page uses them.
- `Ram_Kumar_K_Resume.pdf`: the résumé linked from the top and the foot of the page.

The home page works without its painting. With no JavaScript, no WebGL, or a graphics chip that refuses the scenes, the page falls back to text, flat pictures and a still of the tree (the `flat` and `plain` classes on `<html>`). For readers who ask for reduced motion nothing animates, and the "Stop the petals" button at the foot of the page does the same for everyone else.

## Building the 3D scenes

The scene sources are in `src/world/`. `world.js` is the stage manager: one three.js renderer draws every scene in view at its own place on the page, and passes the ball from scene to scene. `hero.js`, `fedids.js`, `kotoba.js`, `dashboard.js` and `medical.js` are the scenes, `kit.js` has their lights, materials and springs, `paintwork.js` turns a lit scene into a watercolour, and `scatter.js` and `grove.js` add the fallen petals and the small trees. To change one:

```sh
npm install        # once: esbuild and three
npm run build      # writes assets/js/world.js (minified)
npm run watch      # rebuilds on every save while you work
```

Then serve the folder (for example `python3 -m http.server`) and open it; module scripts do not load from `file://`. Commit `assets/js/world.js` with the sources.

## Where the numbers come from

`assets/js/runs.js` holds the balanced accuracy of all 2,475 runs in the FedIDS-Bench paper, read from `results/runs/` in that repository: 99 settings, each on five datasets with five seeds. Every petal in the chart is one of them. The averages shown above the chart compare like with like: only the setting that every rule was tried in, with two bad clients in ten.

The case study's heatmap, backdoor chart and findings quote the same repository: `results/runs/robustness` (macro-average over five datasets and five seeds, 20% malicious clients), `results/report/claims.md` and `results/report/tables/backdoor_asr.csv`. Change a number only by regenerating it there.

The home page's FedIDS-Bench scene is a toy, not the experiment. Its readout quotes the paper's model-poisoning sweep for ten clients (γ = 5; `results/report/tables/sweep_fraction.csv`, with 0 of 10 from the clean robustness runs). Its trimmed mean throws out two updates from each end, like the benchmark's `trim_ratio: 0.2`.

The Kotoba Line scene draws its stacks to scale, one card for every 50 words. The level counts come from the app's `app/data/meta.json` (739, 669, 2,105 and 1,722 words). Its cards and the wall of words below it are entries copied from the app's `vocab.json`. A new kanji in either place needs the fonts in `assets/fonts/` cut again.

The Startup AI Dashboard scene shows the real screens described above.

The Medical Report Simplifier scene is an illustration of the pipeline, not a recording of the model: the model was not run to make it, and no report text appears in it. The prompt quoted below it, and the three errors the audit catches, come from `app.py` in the app's repository. The scene flatters the audit: it catches every error and checks a returned page again, while the app checks only once. In the test beside the prompt, every plain version of five sample reports still had a mistake, and the median reading grade fell from 8.8 to 5.3. That repository's README has the details.

## Adding a case study

Copy `work/fedids-bench/index.html` to `work/<project>/index.html`, keep the header, footer and chapter structure, and link it from the project's entry on the home page.
