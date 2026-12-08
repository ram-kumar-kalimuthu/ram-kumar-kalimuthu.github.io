# ram-kumar-kalimuthu.github.io

Personal portfolio of Ram Kumar K, served by GitHub Pages at https://ram-kumar-kalimuthu.github.io/. There is no build step: push to `main` and Pages republishes within a minute or two.

- `index.html`: all page content and markup. Tailwind CSS comes from its browser CDN build.
- `styles.css`: the page's own styles (chapters, hero layouts, glass card edges, the deep-dive sheet).
- `motion.js`: Lenis smooth scrolling on the GSAP ticker, the pinned opening scene (ScrollTrigger), header theme and progress line, counters, compare pill, drawers and copy email. Without GSAP or with reduced motion the page falls back to a static layout and every control still works.
- `scene.js`: the Three.js shader field behind the page, loaded as an ES module through the import map in `index.html`. Without WebGL2 the chapters keep their solid colours.
- `fedids-sim.js` and `fedids-sim.css`: the FedIDS-Bench simulator as a drop-in module. Its mount markup is in `index.html` under "FedIDS-Bench mount". The telemetry numbers are FedIDS-Bench paper results (macro-average over five datasets and five seeds, 20% malicious clients); the diagram is illustrative.
- `Ram_Kumar_K_Resume.pdf`: the résumé linked from Tech Specs.

Pinned library versions: three 0.187.0, GSAP 3.15.1, Lenis 1.3.30, @tailwindcss/browser 4.3.5.
