# TUONAI

A one-button spinning-top brawler set on a sunlit wooden desk. Race the CPU for milk, draft your team, and time a charged hit to win the match.

Choose **English** or **简体中文** in the top-right corner of the opening screen. Each language has its own interface and voice cues.

## How to play

- **Milk Rush** — Mash Shift for 10 seconds. Each of your first 100 sips adds 2 base HP.
- **Draft** — Tap Shift to cycle through fighters and open slots. Hold and release Shift to confirm. Put attack fighters in front and guards or healers in the rear for a better fit.
- **Battle** — Tap Shift to dash. Hold it to charge, then release in the gold window for a perfect hit.
- **Touch** — Tap the on-screen buttons to draft. Tap the playfield to dash, or press and hold it to charge.

## Run the browser edition

Open `index.html` in a recent browser. To serve the game locally, run `python -m http.server 8000` from this directory and open `http://localhost:8000/`.

This bilingual single-player edition runs on static hosting. It bundles its gameplay assets and audio and can use flat character portraits when WebGL is unavailable.

## 简体中文

打开 `index.html`，在首页右上角选择「简体中文」。抢奶时连按 Shift 或连点屏幕。组队时短按 Shift 切换、长按松手确认。战斗时短按突进，长按蓄力，进入金色区间后松手。

## Credits

- AI tools assisted with development and localization, generated 2D art, and synthesized English announcements. The 3D characters were reconstructed in Blender using the game's artwork as reference.
- The announcer uses the [Piper LJ Speech voice](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD), trained on the public-domain [LJ Speech dataset](https://keithito.com/LJ-Speech-Dataset/).
- The opening laugh uses [Evil laugh](https://opengameart.org/content/evil-laugh) under CC0. The bundled [Three.js license](assets/vendor/THREE-LICENSE.txt), [meshoptimizer license](assets/vendor/MESHOPT-LICENSE.md), and [Lilita One font license](assets/fonts/LilitaOne-OFL.txt) are included.
