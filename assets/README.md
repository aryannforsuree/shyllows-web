# Deep-Sea Backdrop Video Assets

Drop real underwater / bioluminescent loop footage into this directory:

- `jellyfish-loop.webm` (preferred — VP9/AV1, muted, seamless loop, dark/black background)
- `jellyfish-loop.mp4` (optional H.264 fallback for Safari/iOS)

## Activating the loop

In `index.html`, set `enabled: true` on `window.SHYLLOWS_CONFIG.backdropLoop`:

```js
window.SHYLLOWS_CONFIG = {
  backdropLoop: {
    enabled: true,
    webm: './assets/jellyfish-loop.webm',
    mp4: './assets/jellyfish-loop.mp4',
  },
};
```

You can also preview any local `.webm` or `.mp4` file immediately from the bottom dock **Menu** drawer (`Load Backdrop Video`) without committing media files first.

The video element sits directly over `#000000` with `mix-blend-mode: screen`, subtle feather masking, and soft brightness/contrast tuning so dark-water bioluminescence blends cleanly behind the framed 3D stage.
