# ram-kumar-kalimuthu.github.io

Personal portfolio of Ram Kumar K, served by GitHub Pages at https://ram-kumar-kalimuthu.github.io/. Pages serves the files as they are: edit the HTML or CSS, push to `main`, and Pages republishes within a minute or two. The only build step is for the home page's 3D scenes (see below), and its output, `assets/world.js`, is committed.

- `index.html`: the home page. An intro over a playable loss landscape, one full-screen section per flagship project, each with its own 3D scene, then the path so far (timeline, smaller projects, toolkit) and contact.
- `work/fedids-bench/index.html`: the FedIDS-Bench case study, served at `/work/fedids-bench/`.
- `assets/site.css`: the design system shared by every page (colours, type scale, grid, figures, diagrams).
- `assets/showcase.css`: the home page only: full-screen sections, the 3D stages and their controls, the timeline and the contact screen.
- `assets/site.js`: small enhancements only (header rule on scroll, figure tooltips, copy email, figures that fill in, draw and count as they enter). Every page works without it, and all motion is off for readers who ask for reduced motion.
- `assets/world.js`: the home page's 3D scenes, built from `src/world/` (do not edit it by hand). One three.js renderer serves every scene; its canvas moves into whichever section fills most of the screen. Scenes are built in idle time and only run while visible. Under reduced motion, or with the header's Motion switch off, nothing animates and a tap jumps a scene straight to its end state.
- `assets/posters/`: still frames of each scene, shown only to visitors without JavaScript or WebGL.
- `assets/fonts/`: Schibsted Grotesk, self-hosted, under the SIL Open Font License (`OFL-Schibsted-Grotesk.txt`).
- `assets/img/`: screenshots. `kotoba-*` come from Kotoba Line. `sad-*` come from Startup AI Dashboard, run locally from its repository (the FastAPI backend and the Streamlit frontend on its pinned requirements) with the sample CSV it falls back to, so the numbers in them are sample values, not market data. The `-1280` copies are the textures in the dashboard scene; the full-size ones open from its Full size link.
- `fedids-sim.js` and `fedids-sim.css`: the interactive FedIDS-Bench round on the case study page. Every `[data-fedids-sim]` element mounts itself.
- `Ram_Kumar_K_Resume.pdf`: the résumé linked from the header and the about section.

## Building the 3D scenes

The scene sources are in `src/world/`: `main.js` (the stage manager), `kit.js` (lights, materials, springs), and one file per scene: `hero.js` (the intro's loss landscape and the calm field behind contact), `fedids.js`, `kotoba.js`, `dashboard.js` and `medical.js`. To change one:

```sh
npm install        # once: esbuild and three
npm run build      # writes assets/world.js (minified)
npm run watch      # rebuilds on every save while you work
```

Then serve the folder (for example `python3 -m http.server`) and open it; module scripts do not load from `file://`. Commit `assets/world.js` with the sources.

## Where the numbers come from

The FedIDS-Bench heatmap, the backdoor chart and the findings quote the paper's run files in the FedIDS-Bench repository: `results/runs/robustness` (macro-average over five datasets and five seeds, 20% malicious clients), `results/report/claims.md` and `results/report/tables/backdoor_asr.csv`. The heatmap colours are computed from those values; change a number only by regenerating it there.

The home page's FedIDS-Bench scene is a toy, not the experiment. Its readout quotes the paper's model-poisoning sweep for ten clients (γ = 5; `results/report/tables/sweep_fraction.csv`, with 0 of 10 from the clean robustness runs). Its trimmed mean throws out two updates from each end, like the benchmark's `trim_ratio: 0.2`.

The Kotoba Line scene draws its stacks to scale (one card for every 50 words, from the app's level counts) and its cards are entries copied from the app's `vocab.json`.

The Startup AI Dashboard scene shows the real screens described above.

The Medical Report Simplifier scene is an illustration of the pipeline, not a recording of the model: the model was not run to make it, and no report text appears in it. The three errors the audit catches are the ones the app's auditor prompt names.

## Adding a case study

Copy `work/fedids-bench/index.html` to `work/<project>/index.html`, keep the header, footer and chapter structure, and link it from the project's entry on the home page.
