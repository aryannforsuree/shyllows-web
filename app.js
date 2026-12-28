/**
 * Shyllows — Calm Scroll-Triggered Video Scrubber
 *
 * Gently scrubs ./shyllows-dive.mp4 in both directions inside a 200vh wrapper
 * with light damping, jitter-free seek coalescing for low-keyframe MP4s,
 * buffered/readyState guards, structured console diagnostics, a soft 75%–100%
 * ocean fade into #030912, and a crisp unclipped top-left "Shyllows" wordmark.
 */

(() => {
  'use strict';

  const root = document.documentElement;
  const track = document.getElementById('dive-track');
  const video = document.getElementById('dive-video');
  const errorBanner = document.getElementById('video-error');
  const wordmark = document.getElementById('shyllows-wordmark');

  if (!track || !video) return;

  // Ensure autoplay remains strictly paused and muted
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.pause();

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Calm, soothing damping & jitter-free seek pacing (tuned for 2-keyframe H.264)
  const LERP_FACTOR = prefersReducedMotion ? 0.25 : 0.08;
  const EPSILON_PROGRESS = 0.0002;
  const EPSILON_TIME = 0.04; // ~1 frame at 24fps to avoid reverse micro-seek jitter
  const SEEK_COOLDOWN_MS = 34; // ~30fps max seek dispatch while scrolling continuously
  const SEEK_WATCHDOG_MS = 650; // Give reverse GOP seeks room to finish without thrashing
  const EOF_GUARD_SECONDS = 0.04;
  const LOG_THROTTLE_MS = 450;

  let rawProgress = 0;
  let smoothProgress = 0;
  let rafId = null;

  let videoDuration = 0;
  let isMetadataReady = false;
  let isSeekInFlight = false;
  let lastSeekStartedAt = 0;
  let pendingSeekTime = null;
  let lastLogAt = 0;

  const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
  const rangeProgress = (p, start, end) => clamp((p - start) / (end - start), 0, 1);
  const smoothstep = (t) => t * t * (3 - 2 * t);

  function formatBufferedRanges() {
    const ranges = video.buffered;
    if (!ranges || ranges.length === 0) return 'none';
    const parts = [];
    for (let i = 0; i < ranges.length; i += 1) {
      parts.push(`${ranges.start(i).toFixed(2)}s-${ranges.end(i).toFixed(2)}s`);
    }
    return parts.join(', ');
  }

  function logVideoState(eventName, force = false) {
    const now = performance.now();
    if (!force && now - lastLogAt < LOG_THROTTLE_MS) return;
    lastLogAt = now;

    const err = video.error ? { code: video.error.code, message: video.error.message || 'Media error' } : null;
    const payload = {
      event: eventName,
      readyState: video.readyState,
      networkState: video.networkState,
      currentTime: Number(video.currentTime.toFixed(3)),
      duration: Number.isFinite(video.duration) ? Number(video.duration.toFixed(3)) : null,
      paused: video.paused,
      seeking: video.seeking,
      buffered: formatBufferedRanges(),
      error: err,
    };

    if (err) {
      console.error('[Shyllows video]', payload);
    } else {
      console.info('[Shyllows video]', payload);
    }
  }

  function readScrollProgress() {
    const rect = track.getBoundingClientRect();
    const scrollableDistance = track.offsetHeight - window.innerHeight;
    if (scrollableDistance <= 0) return 0;
    return clamp(-rect.top / scrollableDistance, 0, 1);
  }

  function resolveBufferedTime(targetTime) {
    const ranges = video.buffered;
    if (!ranges || ranges.length === 0) {
      return video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ? targetTime : null;
    }

    let closestTime = null;
    let smallestGap = Infinity;

    for (let i = 0; i < ranges.length; i += 1) {
      const start = ranges.start(i);
      const end = ranges.end(i);

      if (targetTime >= start && targetTime <= end) {
        return targetTime;
      }

      const gapToStart = Math.abs(targetTime - start);
      if (gapToStart < smallestGap) {
        smallestGap = gapToStart;
        closestTime = start;
      }

      const gapToEnd = Math.abs(targetTime - end);
      if (gapToEnd < smallestGap) {
        smallestGap = gapToEnd;
        closestTime = Math.max(0, end - EOF_GUARD_SECONDS);
      }
    }

    return closestTime !== null ? closestTime : null;
  }

  function requestVideoSeek(targetTime) {
    if (!isMetadataReady || !Number.isFinite(videoDuration) || videoDuration <= 0) {
      pendingSeekTime = targetTime;
      return;
    }

    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      pendingSeekTime = targetTime;
      return;
    }

    const clampedTarget = clamp(targetTime, 0, Math.max(0, videoDuration - EOF_GUARD_SECONDS));
    const safeTime = resolveBufferedTime(clampedTarget);

    if (safeTime === null) {
      pendingSeekTime = clampedTarget;
      return;
    }

    const now = performance.now();

    // Respect in-flight seeks and gentle cooldown to eliminate reverse-scroll jitter
    if (video.seeking || isSeekInFlight) {
      if (now - lastSeekStartedAt < SEEK_WATCHDOG_MS) {
        pendingSeekTime = clampedTarget;
        return;
      }
      isSeekInFlight = false;
    } else if (now - lastSeekStartedAt < SEEK_COOLDOWN_MS) {
      pendingSeekTime = clampedTarget;
      return;
    }

    if (Math.abs(video.currentTime - safeTime) <= EPSILON_TIME) {
      pendingSeekTime = null;
      return;
    }

    isSeekInFlight = true;
    lastSeekStartedAt = now;
    pendingSeekTime = null;

    try {
      if (!video.paused) video.pause();
      video.currentTime = safeTime;
    } catch (error) {
      isSeekInFlight = false;
      pendingSeekTime = clampedTarget;
      console.error('[Shyllows video] seek failed', error);
    }
  }

  function renderVisuals(p) {
    root.style.setProperty('--progress', p.toFixed(4));

    // 1. Opening scroll cue fades gently out over 0%–18%
    const cueFade = smoothstep(rangeProgress(p, 0, 0.18));
    root.style.setProperty('--cue-opacity', (1 - cueFade).toFixed(4));
    root.style.setProperty('--cue-shift', `${(cueFade * 10).toFixed(2)}px`);

    // 2. No dark overlay on 0%–75%; gentle ocean fade into #030912 on 75%–100%
    const fadeProgress = smoothstep(rangeProgress(p, 0.75, 1.0));
    root.style.setProperty('--fade-opacity', fadeProgress.toFixed(4));

    // 3. Soft violet-cyan ambient glow settling calmly near the bottom
    const glowProgress = smoothstep(rangeProgress(p, 0.72, 1.0)) * 0.55;
    root.style.setProperty('--glow-opacity', glowProgress.toFixed(4));

    // 4. Crisp unclipped top-left wordmark (gently visible at start, settles smoothly 70%–100%)
    const brandSettle = smoothstep(rangeProgress(p, 0.70, 1.0));
    const brandOpacity = 0.82 + brandSettle * 0.18;
    const brandTracking = 0.10 - brandSettle * 0.05; // 0.10em -> 0.05em
    const brandGlow = 0.2 + brandSettle * 0.8;

    root.style.setProperty('--brand-opacity', brandOpacity.toFixed(4));
    root.style.setProperty('--brand-tracking', `${brandTracking.toFixed(4)}em`);
    root.style.setProperty('--brand-glow', brandGlow.toFixed(4));
  }

  function tick() {
    const delta = rawProgress - smoothProgress;

    if (Math.abs(delta) <= EPSILON_PROGRESS) {
      smoothProgress = rawProgress;
      rafId = null;
    } else {
      smoothProgress += delta * LERP_FACTOR;
      rafId = window.requestAnimationFrame(tick);
    }

    renderVisuals(smoothProgress);

    if (isMetadataReady && videoDuration > 0) {
      const targetTime = smoothProgress * Math.max(0, videoDuration - EOF_GUARD_SECONDS);
      requestVideoSeek(targetTime);
    }

    // Keep ticking briefly if a cooldown-deferred seek still needs to commit after scroll stops
    if (rafId === null && pendingSeekTime !== null && isMetadataReady && !video.seeking) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function scheduleFrame() {
    if (rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function handleScroll() {
    rawProgress = readScrollProgress();
    scheduleFrame();
  }

  function handleMetadataLoaded() {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      videoDuration = video.duration;
      isMetadataReady = true;
    }
    video.pause();
    logVideoState('loadedmetadata', true);

    rawProgress = readScrollProgress();
    smoothProgress = rawProgress;
    renderVisuals(smoothProgress);

    const initialTime = smoothProgress * Math.max(0, videoDuration - EOF_GUARD_SECONDS);
    requestVideoSeek(initialTime);
  }

  function handleFrameReady(event) {
    video.pause();
    logVideoState(event ? event.type : 'ready', true);

    if (pendingSeekTime !== null) {
      requestVideoSeek(pendingSeekTime);
    } else if (isMetadataReady && videoDuration > 0) {
      const targetTime = smoothProgress * Math.max(0, videoDuration - EOF_GUARD_SECONDS);
      requestVideoSeek(targetTime);
    }
  }

  function handleSeeked() {
    isSeekInFlight = false;
    logVideoState('seeked');

    if (pendingSeekTime !== null) {
      const next = pendingSeekTime;
      pendingSeekTime = null;
      requestVideoSeek(next);
    }
  }

  function handleError() {
    const code = video.error ? video.error.code : 'unknown';
    const message = video.error && video.error.message ? video.error.message : 'Unable to load ./shyllows-dive.mp4';
    logVideoState('error', true);
    if (errorBanner) {
      errorBanner.textContent = `Video failed to load (code ${code}): ${message}`;
      errorBanner.hidden = false;
    }
  }

  function scrollToSurface(event) {
    if (event) event.preventDefault();
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }

  // Video diagnostics & lifecycle listeners
  video.addEventListener('loadedmetadata', handleMetadataLoaded);
  video.addEventListener('loadeddata', handleFrameReady);
  video.addEventListener('canplay', handleFrameReady);
  video.addEventListener('waiting', () => logVideoState('waiting', true));
  video.addEventListener('stalled', () => logVideoState('stalled', true));
  video.addEventListener('error', handleError);
  video.addEventListener('progress', () => {
    if (pendingSeekTime !== null && !video.seeking && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      requestVideoSeek(pendingSeekTime);
    }
  });
  video.addEventListener('seeked', handleSeeked);
  video.addEventListener('play', () => video.pause());

  // Scroll & resize listeners
  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('resize', () => {
    rawProgress = readScrollProgress();
    scheduleFrame();
  }, { passive: true });

  if (wordmark) {
    wordmark.addEventListener('click', scrollToSurface);
  }

  // Sync initial visual state & log starting readiness immediately
  rawProgress = readScrollProgress();
  smoothProgress = rawProgress;
  renderVisuals(smoothProgress);
  logVideoState('init', true);

  if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
    handleMetadataLoaded();
  }
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    handleFrameReady();
  }
})();
