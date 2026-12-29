# shyllows-web

Minimal Odama-style `#000000` WebGL 3D stage showcasing the **Shyllows Bio-Frame 01** sculpted silver metal ID badge holder.

## Architecture

- **`index.html`** — Direct single-viewport (`100dvh`, no scroll-up page) rounded obsidian frame over pure `#000000`, `Front / Edge / Back` camera switcher, `Pulse` lighting cue replay, `Beam [F]` inspection key light, ready `#backdrop-video` slot (`./assets/jellyfish-loop.webm` + `.mp4`), minimal proximity-glow bottom dock (`#shyllows-wordmark`, `Profile`, `Index`, `Menu`, `Bag`), and frosted-obsidian slide-over drawers.
- **`renderer3d.js`** — Zero-dependency WebGL smooth-union (`smin`) SDF raymarcher (`ShyllowsBadge3D`) compatible with WebGL 2.0 and WebGL 1.0:
  - Sculpted molten-silver chrome perimeter with sweeping top-left & top-right horns
  - Arched top lanyard bail with oblong slot + chrome swivel lobster clasp
  - Rear Voronoi/root-like silver webbing cage cradling the matte-black battery capsule (with recessed slide switch) and red/black micro wires
  - Electric-blue edge-lit LED inner channel with volumetric bounce lighting
  - Frosted polycarbonate rear cavity + procedurally baked crisp Shyllows front access pass texture
  - High-contrast liquid chrome environment map, atmospheric haze, horn-tip emissive wingtip streaks, entry lighting progression, drag/scroll/keyboard orbit, and WebGL fallback handling
- **`styles.css`** — Pure `#000000` minimal framing with razor-thin bezel, `mix-blend-mode: screen` video backdrop blending, proximity-glow dock (`opacity: ~0.24` resting, luminous glow on pointer approach, full contrast on `:focus-visible`), and reduced-motion support.
- **`app.js`** — Connects camera presets, `Liquid Silver` / `Dark Pewter` finish toggles, `Pulse` lighting cue, `Beam` mode (`F` shortcut), drop-in/local underwater video loop loading, dock proximity glow, and accessible drawers (`Index`, `Menu`, `Bag`, `Profile`).
- **`assets/README.md`** — Instructions for dropping real underwater/bioluminescent video loops (`./assets/jellyfish-loop.webm` / `.mp4`) into `./assets/`.

## Local Preview

Serve over HTTP (supports byte-range requests for video loops):

```bash
npx serve .
```