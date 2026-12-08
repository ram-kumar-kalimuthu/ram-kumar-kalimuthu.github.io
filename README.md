# ram-kumar-kalimuthu.github.io

Personal portfolio of Ram Kumar K, served by GitHub Pages at https://ram-kumar-kalimuthu.github.io/. There is no build step and no framework: edit the HTML, push to `main`, and Pages republishes within a minute or two.

- `index.html`: the home page. Intro, selected work, smaller projects, about and contact.
- `work/fedids-bench/index.html`: the FedIDS-Bench case study, served at `/work/fedids-bench/`.
- `assets/site.css`: the whole design system (colours, type scale, grid, figures, diagrams).
- `assets/site.js`: small enhancements only (header rule on scroll, figure tooltips, copy email, fade-in for figures). Every page works without it.
- `assets/fonts/`: Schibsted Grotesk, self-hosted, under the SIL Open Font License (`OFL-Schibsted-Grotesk.txt`).
- `assets/img/`: screenshots captured from Kotoba Line.
- `fedids-sim.js` and `fedids-sim.css`: the interactive FedIDS-Bench round on the case study page. Every `[data-fedids-sim]` element mounts itself.
- `Ram_Kumar_K_Resume.pdf`: the résumé linked from the header and the about section.

## Where the numbers come from

The FedIDS-Bench heatmap, the backdoor chart and the findings quote the paper's run files in the FedIDS-Bench repository: `results/runs/robustness` (macro-average over five datasets and five seeds, 20% malicious clients), `results/report/claims.md` and `results/report/tables/backdoor_asr.csv`. The heatmap colours are computed from those values; change a number only by regenerating it there.

## Adding a case study

Copy `work/fedids-bench/index.html` to `work/<project>/index.html`, keep the header, footer and chapter structure, and link it from the project's entry on the home page.
