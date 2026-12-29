# shyllows-web

Framed abyssal dive experience transitioning into a pure `#000000` interactive 3D object showroom powered by vanilla HTML, CSS, and JavaScript.

## Architecture

- **`index.html`** — Framed `200vh` surface dive aperture with optical corner ticks, pure `#000000` deep abyss canvas (`#abyss-canvas`) with static SVG fallback, Flashlight spotlight overlay, interactive 3D showroom (`#abyss-showroom`), compact 5-artifact selector strip, bottom-docked `#shyllows-wordmark` + utility icons (`Profile`, `Search`, `Menu`, `Bag`), and accessible slide-over drawers.
- **`styles.css`** — Obsidian glass bezel margins (`clamp` responsive padding), `#000000` abyss styling, proximity-reveal glow dock (`opacity: ~0.22` resting, luminous glow on pointer/creature approach, full contrast on `:focus-visible`), Flashlight mode reveal mask, frosted-obsidian drawers, and full reduced-motion support.
- **`products.js`** — Curated 5-artifact catalog (`Abyssal Vessel 01`, `Noctiluca Orb`, `Pelagic Shell`, `Benthic Pods`, `Trench Compass`) with specs, accent palettes, micro icons, and SVG fallback silhouettes.
- **`renderer3d.js`** — Zero-dependency procedural Canvas 2D 3D engine featuring perspective projection, painter's depth sorting, directional/rim shading, ground caustics, drag/touch/arrow-key orbit with inertia, and reduced-motion pause.
- **`app.js`** — Gently damped HTTP 206-safe video scrubbing (`[Shyllows video]` diagnostics), bioluminescent creatures (pulsing jellyfish, gliding comb-jelly ribbons, marine snow particles), live creature/pointer dock proximity tracking, Flashlight mode (`F` shortcut), product switching, and Search/Filter, Menu, Bag, and Profile drawer state.
- **`shyllows-dive.mp4`** — Surface dive video (`1280×720`, H.264, `10.03s`, 2 keyframes).

## Local Preview

Serve over HTTP with byte-range (`206 Partial Content`) support so browsers can scrub the MP4 smoothly:

```bash
npx serve .
```