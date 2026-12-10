# ram-kumar-kalimuthu.github.io

Personal portfolio of Ram Kumar K, served by GitHub Pages at https://ram-kumar-kalimuthu.github.io/. There is no build step and no framework: edit the HTML, push to `main`, and Pages republishes within a minute or two.

- `index.html`: the home page. Intro, selected work, smaller projects, about and contact.
- `work/fedids-bench/index.html`: the FedIDS-Bench case study, served at `/work/fedids-bench/`.
- `assets/site.css`: the whole design system (colours, type scale, grid, figures). Black, white and silver, with red kept for attacks and errors; the canvas sketches read their colours from its custom properties.
- `assets/site.js`: small enhancements only (header rule on scroll, figure tooltips, copy email, figures that fill in, draw and count as they enter). Every page works without it, and all motion is off for readers who ask for reduced motion.
- `assets/round.js`: the physics sketch at the top of the home page, one federated round on a Canvas 2D cable simulation. Drag a client, tap one to poison it, or switch the aggregation rule. It pauses when off screen and shows one still frame under reduced motion.
- `assets/deck.js`: the stack of Startup AI Dashboard screens on the home page. Each screen is a spring body: drag or tap the top one to fling it to the back, or use the arrow buttons and keys. Without script the screens simply stack.
- `assets/audit.js`: the Medical Report Simplifier sketch on the home page. A report rides a rail through extraction, the local rewrite and the audit prompt; a rewrite that slips in one of the three errors the auditor prompt names is sent back, and verified reports stack up at export. It pauses when off screen and shows one still frame under reduced motion.
- `assets/fonts/`: Schibsted Grotesk, self-hosted, under the SIL Open Font License (`OFL-Schibsted-Grotesk.txt`).
- `assets/img/`: screenshots. `kotoba-*` come from Kotoba Line. `sad-*` come from Startup AI Dashboard, run locally from its repository (the FastAPI backend and the Streamlit frontend on its pinned requirements) with the sample CSV it falls back to, so the numbers in them are sample values, not market data.
- `fedids-sim.js` and `fedids-sim.css`: the interactive FedIDS-Bench round on the case study page. Every `[data-fedids-sim]` element mounts itself.
- `Ram_Kumar_K_Resume.pdf`: the résumé linked from the header and the about section.

## Where the numbers come from

The FedIDS-Bench heatmap, the backdoor chart and the findings quote the paper's run files in the FedIDS-Bench repository: `results/runs/robustness` (macro-average over five datasets and five seeds, 20% malicious clients), `results/report/claims.md` and `results/report/tables/backdoor_asr.csv`. The heatmap colours are computed from those values; change a number only by regenerating it there.

The home page sketch is a two-dimensional toy, not the experiment. Its readout quotes the paper's model-poisoning sweep for ten clients (γ = 5; `results/report/tables/sweep_fraction.csv`, with 0 of 10 from the clean robustness runs). Its trimmed mean cuts two values from each end of each coordinate, like the benchmark's `trim_ratio: 0.2`.

The Medical Report Simplifier sketch is an illustration of the pipeline, not a recording of the model: the model was not run to make it, and no report text appears in it.

## Adding a case study

Copy `work/fedids-bench/index.html` to `work/<project>/index.html`, keep the header, footer and chapter structure, and link it from the project's entry on the home page.
