# TUONAI

A one-button spinning-top brawler set on a sunlit wooden desk. Race the CPU for milk, draft a team of toy figurines, and time a charged hit to win the match.

## How to play

- **Milk Rush** — Mash Shift for 10 seconds. Each of your first 100 sips adds 2 base HP.
- **Draft** — Tap Shift to cycle through fighters and open slots. Hold and release Shift to confirm. Put attack fighters in front and guards or healers in the rear for a better fit.
- **Battle** — Tap Shift to dash. Hold it to charge, then release in the gold window for a perfect hit.
- **Touch** — Tap the on-screen buttons to draft. Tap the playfield to dash, or press and hold it to charge.

## Run the browser edition

Open `index.html` in a recent browser. To serve the game locally, run `python -m http.server 8000` from this directory and open `http://localhost:8000/`.

The English single-player edition runs on static hosting. It bundles its gameplay assets and audio and can use flat character portraits when WebGL is unavailable.

## Credits

- AI tools assisted with development and localization, generated 2D art, and synthesized English announcements. The turntable figurines were modeled for this game in Blender.
- The announcer uses the [Piper LJ Speech voice](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD), trained on the public-domain [LJ Speech dataset](https://keithito.com/LJ-Speech-Dataset/).
- The opening laugh uses [Evil laugh](https://opengameart.org/content/evil-laugh) under CC0. The bundled [Three.js license](assets/vendor/THREE-LICENSE.txt), [meshoptimizer license](assets/vendor/MESHOPT-LICENSE.md), and [Lilita One font license](assets/fonts/LilitaOne-OFL.txt) are included.
