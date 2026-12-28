# shyllows-web

Calm, scroll-triggered cinematic hero experience powered by `./shyllows-dive.mp4`.

## Files

- `index.html` — `200vh` scroll wrapper, full-viewport sticky stage, unobstructed `<video>` (`muted`, `playsinline`, `preload="auto"`), subtle `75%–100%` `#030912` fade, and unclipped top-left `Shyllows` wordmark anchored outside `#dive-stage`.
- `styles.css` — Minimal `#030912` styling with `object-fit: cover` and `transform: scale(1.03)` (`transform-origin: top left`), whisper-light corner vignette (`0%–75%` clear), gentle bottom fade (`75%–100%`), subtle cyan-violet ambient glow, and responsive/reduced-motion support.
- `app.js` — Gently damped (`LERP 0.08`) bidirectional `requestAnimationFrame` video scrubbing with `readyState`/buffered guards, `34ms` seek cooldown and `650ms` watchdog to prevent reverse-scroll jitter, and `[Shyllows video]` console diagnostics (`readyState`, `networkState`, `currentTime`, `duration`, `paused`, `buffered`, `error`).
- `shyllows-dive.mp4` — Source animation (`1280×720`, H.264, `10.03s`, 2 keyframes).

## Local Preview

Serve over HTTP with byte-range (`206 Partial Content`) support so browsers can scrub the MP4 smoothly:

```bash
npx serve .
```

## Notes

- Re-encoding `shyllows-dive.mp4` with a shorter keyframe interval (e.g., `ffmpeg -i shyllows-dive.mp4 -g 6 -movflags +faststart ...`) will make bidirectional scrubbing even more responsive.