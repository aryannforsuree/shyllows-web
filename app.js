/**
 * Shyllows — Framed Abyssal 3D Showroom Controller
 *
 * Orchestrates:
 * 1. Framed surface video scrubbing (HTTP 206 safe, calm damping, diagnostics).
 * 2. Pure #000000 bioluminescent abyss canvas (jellyfish, ribbons, particles)
 *    with static SVG fallback.
 * 3. Bottom dock proximity-reveal glow driven by both creatures and pointer.
 * 4. Flashlight-mode spotlight reveal across the deep canvas (pointer + F key).
 * 5. Central interactive 3D product stage + compact multi-product selector strip.
 * 6. Search/filter, Menu, Bag, and Profile drawers + reduced-motion support.
 */

(() => {
  'use strict';

  const root = document.documentElement;
  const body = document.body;
  const products = Array.isArray(window.SHYLLOWS_PRODUCTS) ? window.SHYLLOWS_PRODUCTS : [];

  // DOM references
  const diveTrack = document.getElementById('dive-track');
  const video = document.getElementById('dive-video');
  const videoError = document.getElementById('video-error');
  const videoErrorText = document.getElementById('video-error-text');
  const skipShowroomBtn = document.getElementById('skip-to-showroom-btn');
  const surfaceDepth = document.getElementById('surface-depth');
  const showroomSection = document.getElementById('abyss-showroom');

  const abyssCanvas = document.getElementById('abyss-canvas');
  const abyssFallback = document.getElementById('abyss-svg-fallback');

  const flashlightToggle = document.getElementById('flashlight-toggle');
  const menuFlashlightToggle = document.getElementById('menu-flashlight-toggle');
  const menuMotionToggle = document.getElementById('menu-motion-toggle');

  const stageWrap = document.getElementById('product-stage-wrap');
  const stageCanvas = document.getElementById('product-stage-canvas');
  const stageFallback = document.getElementById('stage-fallback');
  const stageFallbackArt = document.getElementById('stage-fallback-art');
  const orbitLeftBtn = document.getElementById('orbit-left-btn');
  const orbitResetBtn = document.getElementById('orbit-reset-btn');
  const orbitRightBtn = document.getElementById('orbit-right-btn');

  const productIndexEl = document.getElementById('product-index');
  const productCategoryEl = document.getElementById('product-category');
  const productTitleEl = document.getElementById('product-title');
  const productPriceEl = document.getElementById('product-price');
  const productDescEl = document.getElementById('product-description');
  const productMaterialEl = document.getElementById('product-material');
  const productRatingEl = document.getElementById('product-rating');
  const addToBagBtn = document.getElementById('add-to-bag-btn');
  const openCatalogBtn = document.getElementById('open-catalog-btn');
  const actionFeedback = document.getElementById('action-feedback');
  const productStrip = document.getElementById('product-strip');
  const selectorCount = document.getElementById('selector-count');

  const dockItems = Array.from(document.querySelectorAll('.dock-item'));
  const wordmark = document.getElementById('shyllows-wordmark');
  const bagBadge = document.getElementById('bag-count-badge');

  const drawerBackdrop = document.getElementById('drawer-backdrop');
  const drawers = {
    search: document.getElementById('search-drawer'),
    menu: document.getElementById('menu-drawer'),
    bag: document.getElementById('bag-drawer'),
    profile: document.getElementById('profile-drawer'),
  };
  const drawerTriggers = {
    search: document.getElementById('dock-search-btn'),
    menu: document.getElementById('dock-menu-btn'),
    bag: document.getElementById('dock-bag-btn'),
    profile: document.getElementById('dock-profile-btn'),
  };

  const searchInput = document.getElementById('search-input');
  const filterChips = document.getElementById('filter-chips');
  const searchResults = document.getElementById('search-results');
  const searchEmpty = document.getElementById('search-empty');
  const searchEmptyNote = document.getElementById('search-empty-note');
  const resetFiltersBtn = document.getElementById('reset-filters-btn');

  const bagItemsEl = document.getElementById('bag-items');
  const bagEmptyEl = document.getElementById('bag-empty');
  const bagSummaryEl = document.getElementById('bag-summary');
  const bagSubtotalEl = document.getElementById('bag-subtotal');
  const bagCheckoutBtn = document.getElementById('bag-checkout-btn');
  const bagNoteEl = document.getElementById('bag-note');

  // State
  const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionMedia.matches;
  let flashlightActive = false;
  let activeDrawer = null;
  let lastTriggerEl = null;
  let activeProduct = products[0] || null;
  let activeCategory = 'All';
  let searchQuery = '';
  const bag = new Map(); // productId -> quantity

  let pointerX = -9999;
  let pointerY = -9999;
  let hasPointer = false;
  let feedbackTimer = null;

  // Math utilities
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const rangeProgress = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const formatPrice = (n) => `$${Number(n).toLocaleString('en-US')}`;

  function hexToRgbTuple(hex) {
    const clean = (hex || '#38bdf8').replace('#', '');
    const num = parseInt(clean, 16);
    return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
  }

  // ============================================================
  // 1. Reduced Motion & Flashlight Toggles
  // ============================================================

  function applyReducedMotion(next) {
    reducedMotion = Boolean(next);
    body.classList.toggle('reduced-motion', reducedMotion);
    if (menuMotionToggle) {
      menuMotionToggle.setAttribute('aria-pressed', String(reducedMotion));
    }
    if (stage3d) {
      stage3d.setReducedMotion(reducedMotion);
    }
  }

  function applyFlashlight(next) {
    flashlightActive = Boolean(next);
    body.classList.toggle('flashlight-active', flashlightActive);
    if (flashlightToggle) {
      flashlightToggle.setAttribute('aria-pressed', String(flashlightActive));
    }
    if (menuFlashlightToggle) {
      menuFlashlightToggle.setAttribute('aria-pressed', String(flashlightActive));
    }
    if (stage3d) {
      stage3d.setFlashlightBoost(flashlightActive);
    }
    if (flashlightActive && !hasPointer) {
      root.style.setProperty('--fx', `${Math.round(window.innerWidth * 0.5)}px`);
      root.style.setProperty('--fy', `${Math.round(window.innerHeight * 0.45)}px`);
    }
  }

  if (motionMedia.addEventListener) {
    motionMedia.addEventListener('change', (e) => applyReducedMotion(e.matches));
  }

  if (flashlightToggle) {
    flashlightToggle.addEventListener('click', () => applyFlashlight(!flashlightActive));
  }
  if (menuFlashlightToggle) {
    menuFlashlightToggle.addEventListener('click', () => applyFlashlight(!flashlightActive));
  }
  if (menuMotionToggle) {
    menuMotionToggle.addEventListener('click', () => applyReducedMotion(!reducedMotion));
  }

  // Track pointer for flashlight beam & dock proximity glow
  window.addEventListener(
    'pointermove',
    (e) => {
      hasPointer = true;
      pointerX = e.clientX;
      pointerY = e.clientY;
      root.style.setProperty('--fx', `${e.clientX.toFixed(1)}px`);
      root.style.setProperty('--fy', `${e.clientY.toFixed(1)}px`);
    },
    { passive: true }
  );

  window.addEventListener('pointerleave', () => {
    pointerX = -9999;
    pointerY = -9999;
  });

  // ============================================================
  // 2. Framed Dive Video Scrubber (HTTP 206 safe + diagnostics)
  // ============================================================

  let rawDive = 0;
  let smoothDive = 0;
  let diveRafId = null;
  let videoDuration = 0;
  let isMetadataReady = false;
  let isSeekInFlight = false;
  let lastSeekStartedAt = 0;
  let pendingSeekTime = null;
  let lastLogAt = 0;

  const EPSILON_PROGRESS = 0.0002;
  const EPSILON_TIME = 0.04;
  const SEEK_COOLDOWN_MS = 34;
  const SEEK_WATCHDOG_MS = 650;
  const EOF_GUARD_SECONDS = 0.04;

  function formatBuffered() {
    if (!video || !video.buffered || video.buffered.length === 0) return 'none';
    const out = [];
    for (let i = 0; i < video.buffered.length; i += 1) {
      out.push(`${video.buffered.start(i).toFixed(2)}s-${video.buffered.end(i).toFixed(2)}s`);
    }
    return out.join(', ');
  }

  function logVideoState(eventName, force = false) {
    if (!video) return;
    const now = performance.now();
    if (!force && now - lastLogAt < 450) return;
    lastLogAt = now;

    const err = video.error ? { code: video.error.code, message: video.error.message || 'Media error' } : null;
    const info = {
      event: eventName,
      readyState: video.readyState,
      networkState: video.networkState,
      currentTime: Number(video.currentTime.toFixed(3)),
      duration: Number.isFinite(video.duration) ? Number(video.duration.toFixed(3)) : null,
      paused: video.paused,
      seeking: video.seeking,
      buffered: formatBuffered(),
      error: err,
    };
    if (err) console.error('[Shyllows video]', info);
    else console.info('[Shyllows video]', info);
  }

  function readDiveProgress() {
    if (!diveTrack) return 1;
    const rect = diveTrack.getBoundingClientRect();
    const scrollable = Math.max(1, diveTrack.offsetHeight - window.innerHeight);
    return clamp(-rect.top / scrollable, 0, 1);
  }

  function resolveBufferedTime(target) {
    const ranges = video.buffered;
    if (!ranges || ranges.length === 0) {
      return video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ? target : null;
    }
    let best = null;
    let bestGap = Infinity;
    for (let i = 0; i < ranges.length; i += 1) {
      const s = ranges.start(i);
      const e = ranges.end(i);
      if (target >= s && target <= e) return target;
      const gStart = Math.abs(target - s);
      if (gStart < bestGap) {
        bestGap = gStart;
        best = s;
      }
      const gEnd = Math.abs(target - e);
      if (gEnd < bestGap) {
        bestGap = gEnd;
        best = Math.max(0, e - EOF_GUARD_SECONDS);
      }
    }
    return best;
  }

  function requestSeek(targetTime) {
    if (!video || !isMetadataReady || !Number.isFinite(videoDuration) || videoDuration <= 0) {
      pendingSeekTime = targetTime;
      return;
    }
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      pendingSeekTime = targetTime;
      return;
    }
    const clamped = clamp(targetTime, 0, Math.max(0, videoDuration - EOF_GUARD_SECONDS));
    const safe = resolveBufferedTime(clamped);
    if (safe === null) {
      pendingSeekTime = clamped;
      return;
    }
    const now = performance.now();
    if (video.seeking || isSeekInFlight) {
      if (now - lastSeekStartedAt < SEEK_WATCHDOG_MS) {
        pendingSeekTime = clamped;
        return;
      }
      isSeekInFlight = false;
    } else if (now - lastSeekStartedAt < SEEK_COOLDOWN_MS) {
      pendingSeekTime = clamped;
      return;
    }
    if (Math.abs(video.currentTime - safe) <= EPSILON_TIME) {
      pendingSeekTime = null;
      return;
    }
    isSeekInFlight = true;
    lastSeekStartedAt = now;
    pendingSeekTime = null;
    try {
      if (!video.paused) video.pause();
      video.currentTime = safe;
    } catch (err) {
      isSeekInFlight = false;
      pendingSeekTime = clamped;
      console.error('[Shyllows video] seek error', err);
    }
  }

  function renderDive(p) {
    root.style.setProperty('--dive-progress', p.toFixed(4));

    // Surface cue gently dissolves on 0%–20%
    const cueOut = smoothstep(rangeProgress(p, 0, 0.2));
    root.style.setProperty('--cue-opacity', (1 - cueOut).toFixed(4));

    // Clear 0%–75% dive video; dissolve bezel cleanly into pure #000000 on 75%–100%
    const dissolve = smoothstep(rangeProgress(p, 0.75, 1.0));
    root.style.setProperty('--dissolve-opacity', dissolve.toFixed(4));
    root.style.setProperty('--frame-opacity', (1 - smoothstep(rangeProgress(p, 0.84, 1.0))).toFixed(4));

    // Deep abyss bioluminescent canvas wakes gently past 55% dive
    const abyssIn = smoothstep(rangeProgress(p, 0.55, 0.98));
    root.style.setProperty('--abyss-opacity', abyssIn.toFixed(4));

    if (surfaceDepth) {
      surfaceDepth.textContent = `${String(Math.round(p * 100)).padStart(2, '0')}%`;
    }
  }

  function diveTick() {
    const delta = rawDive - smoothDive;
    const lerp = reducedMotion ? 1.0 : 0.085;
    if (Math.abs(delta) <= EPSILON_PROGRESS) {
      smoothDive = rawDive;
      diveRafId = null;
    } else {
      smoothDive += delta * lerp;
      diveRafId = window.requestAnimationFrame(diveTick);
    }

    renderDive(smoothDive);

    if (isMetadataReady && videoDuration > 0) {
      requestSeek(smoothDive * Math.max(0, videoDuration - EOF_GUARD_SECONDS));
    }

    if (diveRafId === null && pendingSeekTime !== null && isMetadataReady && !video.seeking) {
      diveRafId = window.requestAnimationFrame(diveTick);
    }
  }

  function scheduleDive() {
    if (diveRafId === null) {
      diveRafId = window.requestAnimationFrame(diveTick);
    }
  }

  if (video) {
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.pause();

    video.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        videoDuration = video.duration;
        isMetadataReady = true;
      }
      video.pause();
      logVideoState('loadedmetadata', true);
      rawDive = readDiveProgress();
      smoothDive = rawDive;
      renderDive(smoothDive);
      requestSeek(smoothDive * Math.max(0, videoDuration - EOF_GUARD_SECONDS));
    });

    const onReady = (ev) => {
      video.pause();
      logVideoState(ev.type, true);
      if (pendingSeekTime !== null) requestSeek(pendingSeekTime);
    };
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('canplay', onReady);
    video.addEventListener('waiting', () => logVideoState('waiting', true));
    video.addEventListener('stalled', () => logVideoState('stalled', true));
    video.addEventListener('seeked', () => {
      isSeekInFlight = false;
      logVideoState('seeked');
      if (pendingSeekTime !== null) {
        const next = pendingSeekTime;
        pendingSeekTime = null;
        requestSeek(next);
      }
    });
    video.addEventListener('play', () => video.pause());
    video.addEventListener('error', () => {
      logVideoState('error', true);
      if (videoError) {
        const code = video.error ? video.error.code : 'unknown';
        if (videoErrorText) {
          videoErrorText.textContent = `Surface video unavailable (code ${code}). Continue directly into the 3D showroom.`;
        }
        videoError.hidden = false;
      }
    });
    logVideoState('init', true);
  }

  if (skipShowroomBtn && showroomSection) {
    skipShowroomBtn.addEventListener('click', () => {
      showroomSection.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    });
  }

  window.addEventListener(
    'scroll',
    () => {
      rawDive = readDiveProgress();
      scheduleDive();
    },
    { passive: true }
  );

  // ============================================================
  // 3. Bioluminescent Abyss Canvas & Dock Proximity-Reveal Glow
  // ============================================================

  let abyssCtx = null;
  let abyssW = window.innerWidth;
  let abyssH = window.innerHeight;
  let creatures = [];
  let particles = [];
  let abyssTime = 0;

  function initAbyssEntities() {
    abyssW = window.innerWidth;
    abyssH = window.innerHeight;

    // Translucent jellyfish / medusa + gliding comb-jelly ribbons
    creatures = [
      { type: 'jelly', x: abyssW * 0.18, y: abyssH * 0.34, vx: 0.24, vy: -0.08, r: 26, phase: 0.2, rgb: '56, 189, 248' },
      { type: 'jelly', x: abyssW * 0.78, y: abyssH * 0.28, vx: -0.18, vy: 0.06, r: 21, phase: 1.9, rgb: '167, 139, 250' },
      { type: 'jelly', x: abyssW * 0.56, y: abyssH * 0.84, vx: -0.28, vy: -0.04, r: 19, phase: 3.4, rgb: '94, 234, 212' },
      { type: 'ribbon', x: abyssW * 0.28, y: abyssH * 0.88, vx: 0.32, vy: -0.03, r: 44, phase: 0.8, rgb: '103, 232, 249' },
      { type: 'ribbon', x: abyssW * 0.88, y: abyssH * 0.76, vx: -0.22, vy: -0.05, r: 36, phase: 2.7, rgb: '192, 132, 252' },
    ];

    particles = [];
    const count = Math.min(72, Math.max(36, Math.round((abyssW * abyssH) / 22000)));
    const palette = ['103, 232, 249', '167, 139, 250', '153, 246, 228', '224, 242, 254'];
    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: Math.random() * abyssW,
        y: Math.random() * abyssH,
        vx: (Math.random() - 0.5) * 0.16,
        vy: -0.08 - Math.random() * 0.2,
        size: 0.8 + Math.random() * 1.9,
        alpha: 0.12 + Math.random() * 0.42,
        twinkle: Math.random() * Math.PI * 2,
        rgb: palette[i % palette.length],
      });
    }
  }

  function resizeAbyss() {
    if (!abyssCanvas || !abyssCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    abyssW = window.innerWidth;
    abyssH = window.innerHeight;
    abyssCanvas.width = Math.round(abyssW * dpr);
    abyssCanvas.height = Math.round(abyssH * dpr);
    abyssCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateDockProximity() {
    if (dockItems.length === 0) return;

    for (let i = 0; i < dockItems.length; i += 1) {
      const el = dockItems[i];
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;

      let best = 0;
      let rgb = '103, 232, 249';

      // Pointer proximity reveal
      if (hasPointer) {
        const pd = Math.hypot(pointerX - cx, pointerY - cy);
        const pGlow = clamp(1 - pd / 200, 0, 1);
        if (pGlow > best) {
          best = pGlow;
          rgb = '103, 232, 249';
        }
      }

      // Bioluminescent creature proximity reveal
      for (let c = 0; c < creatures.length; c += 1) {
        const cr = creatures[c];
        const cd = Math.hypot(cr.x - cx, cr.y - cy);
        const cGlow = clamp(1 - cd / 210, 0, 1) * 0.9;
        if (cGlow > best) {
          best = cGlow;
          rgb = cr.rgb;
        }
      }

      el.style.setProperty('--prox', (best * best * (3 - 2 * best)).toFixed(3));
      el.style.setProperty('--prox-rgb', rgb);
    }
  }

  function drawAbyss() {
    if (!abyssCtx) return;
    const ctx = abyssCtx;
    ctx.clearRect(0, 0, abyssW, abyssH);

    // Subtle drifting marine snow / glow particles
    for (let i = 0; i < particles.length; i += 1) {
      const pt = particles[i];
      if (!reducedMotion) {
        pt.x += pt.vx;
        pt.y += pt.vy;
        if (pt.y < -10) pt.y = abyssH + 10;
        if (pt.x < -10) pt.x = abyssW + 10;
        if (pt.x > abyssW + 10) pt.x = -10;
      }

      let boost = 0;
      if (flashlightActive && hasPointer) {
        const d = Math.hypot(pt.x - pointerX, pt.y - pointerY);
        boost = clamp(1 - d / 240, 0, 1) * 0.6;
      }

      const twinkle = reducedMotion ? 1 : 0.72 + Math.sin(abyssTime * 1.4 + pt.twinkle) * 0.28;
      const alpha = clamp(pt.alpha * twinkle + boost, 0.05, 0.92);

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size + boost * 1.1, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${pt.rgb}, ${alpha.toFixed(3)})`;
      ctx.fill();
    }

    // Subtle bioluminescent creatures
    for (let i = 0; i < creatures.length; i += 1) {
      const cr = creatures[i];
      if (!reducedMotion) {
        cr.x += cr.vx + Math.sin(abyssTime * 0.4 + cr.phase) * 0.14;
        cr.y += cr.vy + Math.cos(abyssTime * 0.55 + cr.phase) * 0.16;

        // Soft screen wrap
        if (cr.x < -80) cr.x = abyssW + 80;
        if (cr.x > abyssW + 80) cr.x = -80;
        if (cr.y < -80) cr.y = abyssH + 80;
        if (cr.y > abyssH + 80) cr.y = -80;
      }

      let lightBoost = 0;
      if (flashlightActive && hasPointer) {
        const d = Math.hypot(cr.x - pointerX, cr.y - pointerY);
        lightBoost = clamp(1 - d / 260, 0, 1) * 0.55;
      }

      const pulse = reducedMotion ? 1 : 0.88 + Math.sin(abyssTime * 1.5 + cr.phase) * 0.12;
      const glowRadius = cr.r * 3.1 * pulse;

      // Soft ambient halo
      const halo = ctx.createRadialGradient(cr.x, cr.y, 2, cr.x, cr.y, glowRadius);
      halo.addColorStop(0, `rgba(${cr.rgb}, ${(0.18 + lightBoost * 0.35).toFixed(3)})`);
      halo.addColorStop(0.5, `rgba(${cr.rgb}, ${(0.05 + lightBoost * 0.12).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cr.x, cr.y);

      if (cr.type === 'jelly') {
        const bw = cr.r * pulse;
        const bh = cr.r * 0.72 * (2 - pulse);

        // Translucent bell
        ctx.beginPath();
        ctx.moveTo(-bw, 0);
        ctx.bezierCurveTo(-bw, -bh * 1.45, bw, -bh * 1.45, bw, 0);
        ctx.quadraticCurveTo(0, bh * 0.28, -bw, 0);
        ctx.fillStyle = `rgba(${cr.rgb}, ${(0.10 + lightBoost * 0.24).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${cr.rgb}, ${(0.36 + lightBoost * 0.44).toFixed(3)})`;
        ctx.lineWidth = 1.05;
        ctx.stroke();

        // Trailing filament tentacles
        for (let t = -2; t <= 2; t += 1) {
          const tx = t * (bw * 0.28);
          const sway = reducedMotion ? 0 : Math.sin(abyssTime * 1.8 + cr.phase + t) * 8;
          ctx.beginPath();
          ctx.moveTo(tx, bh * 0.08);
          ctx.quadraticCurveTo(tx + sway, cr.r * 1.15, tx - sway * 0.6, cr.r * 2.15);
          ctx.strokeStyle = `rgba(${cr.rgb}, ${(0.18 + lightBoost * 0.26).toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
      } else {
        // Gliding comb-jelly ribbon silhouette
        const len = cr.r * 1.35;
        const wave = reducedMotion ? 0 : Math.sin(abyssTime * 1.9 + cr.phase) * 9;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.bezierCurveTo(-len * 0.3, -12 + wave, len * 0.3, 12 - wave, len, 0);
        ctx.strokeStyle = `rgba(${cr.rgb}, ${(0.34 + lightBoost * 0.4).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        for (let d = -3; d <= 3; d += 1) {
          const dx = (d / 3) * (len * 0.8);
          const dy = Math.sin(d * 0.9 + (reducedMotion ? 0 : abyssTime * 2.2)) * 4;
          ctx.beginPath();
          ctx.arc(dx, dy, 1.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${cr.rgb}, ${(0.45 + lightBoost * 0.4).toFixed(3)})`;
          ctx.fill();
        }
      }

      ctx.restore();
    }

    if (!reducedMotion) {
      abyssTime += 0.016;
    }
    updateDockProximity();
    window.requestAnimationFrame(drawAbyss);
  }

  try {
    if (abyssCanvas) {
      abyssCtx = abyssCanvas.getContext('2d');
    }
  } catch {
    abyssCtx = null;
  }

  if (abyssCtx) {
    initAbyssEntities();
    resizeAbyss();
    window.addEventListener('resize', resizeAbyss, { passive: true });
    window.requestAnimationFrame(drawAbyss);
  } else if (abyssFallback) {
    abyssFallback.hidden = false;
  }

  // ============================================================
  // 4. Interactive 3D Product Stage & Multi-Product Selector
  // ============================================================

  let stage3d = null;
  let stageUsingFallback = false;

  function showStageFallback(reason) {
    stageUsingFallback = true;
    console.warn('[Shyllows 3D] Falling back to static SVG:', reason);
    if (stageCanvas) stageCanvas.hidden = true;
    if (stageFallback) stageFallback.hidden = false;
    if (stageFallbackArt && activeProduct) {
      stageFallbackArt.innerHTML = activeProduct.fallbackSvg || '';
    }
  }

  if (stageCanvas && typeof window.ShyllowsStage3D === 'function') {
    stage3d = new window.ShyllowsStage3D(stageCanvas, {
      reducedMotion,
      onFallback: showStageFallback,
    });
  } else {
    showStageFallback('3D stage module unavailable');
  }

  function selectProduct(productId, shouldScrollToShowroom = false) {
    const found = products.find((p) => p.id === productId);
    if (!found) return;
    activeProduct = found;

    root.style.setProperty('--accent', found.accent);
    root.style.setProperty('--accent-secondary', found.accentSecondary);
    root.style.setProperty('--accent-rgb', hexToRgbTuple(found.accent));

    if (productIndexEl) productIndexEl.textContent = found.index;
    if (productCategoryEl) productCategoryEl.textContent = found.category;
    if (productTitleEl) productTitleEl.textContent = found.name;
    if (productPriceEl) productPriceEl.textContent = formatPrice(found.price);
    if (productDescEl) productDescEl.textContent = found.description;
    if (productMaterialEl) productMaterialEl.textContent = found.material;
    if (productRatingEl) productRatingEl.textContent = found.rating;

    if (stage3d && !stageUsingFallback) {
      stage3d.setProduct(found);
    } else if (stageFallbackArt) {
      stageFallbackArt.innerHTML = found.fallbackSvg || '';
    }

    // Update selector strip active state
    if (productStrip) {
      productStrip.querySelectorAll('.product-chip').forEach((chip) => {
        chip.setAttribute('aria-selected', String(chip.dataset.productId === found.id));
      });
    }

    if (shouldScrollToShowroom && showroomSection) {
      showroomSection.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }

  function renderProductStrip() {
    if (!productStrip) return;
    productStrip.innerHTML = '';
    if (selectorCount) {
      selectorCount.textContent = `${String(products.length).padStart(2, '0')} objects`;
    }

    products.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'product-chip';
      btn.role = 'tab';
      btn.dataset.productId = p.id;
      btn.setAttribute('aria-selected', String(activeProduct && p.id === activeProduct.id));
      btn.style.setProperty('--chip-rgb', hexToRgbTuple(p.accent));
      btn.innerHTML = `
        <span class="chip-icon" aria-hidden="true">${p.iconSvg}</span>
        <span class="chip-meta">
          <span class="chip-name">${p.name}</span>
          <span class="chip-sub">${p.index} · ${formatPrice(p.price)}</span>
        </span>
      `;
      btn.addEventListener('click', () => selectProduct(p.id, false));
      productStrip.appendChild(btn);
    });
  }

  // Keyboard & button orbit controls
  if (stageWrap) {
    stageWrap.addEventListener('keydown', (e) => {
      if (!stage3d || stageUsingFallback) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stage3d.nudgeOrbit(-0.28, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stage3d.nudgeOrbit(0.28, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        stage3d.nudgeOrbit(0, -0.18);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        stage3d.nudgeOrbit(0, 0.18);
      } else if (e.key === 'r' || e.key === 'R') {
        stage3d.resetView();
      }
    });
  }

  if (orbitLeftBtn) orbitLeftBtn.addEventListener('click', () => stage3d && stage3d.nudgeOrbit(-0.45, 0));
  if (orbitRightBtn) orbitRightBtn.addEventListener('click', () => stage3d && stage3d.nudgeOrbit(0.45, 0));
  if (orbitResetBtn) orbitResetBtn.addEventListener('click', () => stage3d && stage3d.resetView());

  // ============================================================
  // 5. Drawers (Search/Filter, Menu, Bag, Profile)
  // ============================================================

  function closeDrawers() {
    Object.entries(drawers).forEach(([key, el]) => {
      if (el) el.hidden = true;
      const trig = drawerTriggers[key];
      if (trig) trig.setAttribute('aria-expanded', 'false');
    });
    if (drawerBackdrop) drawerBackdrop.hidden = true;
    activeDrawer = null;
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
      lastTriggerEl = null;
    }
  }

  function openDrawer(name, triggerEl) {
    if (activeDrawer === name) {
      closeDrawers();
      return;
    }
    closeDrawers();
    const target = drawers[name];
    if (!target) return;

    activeDrawer = name;
    lastTriggerEl = triggerEl || drawerTriggers[name] || null;
    target.hidden = false;
    if (drawerBackdrop) drawerBackdrop.hidden = false;

    const trig = drawerTriggers[name];
    if (trig) trig.setAttribute('aria-expanded', 'true');

    if (name === 'search' && searchInput) {
      renderSearchResults();
      window.setTimeout(() => searchInput.focus(), 40);
    } else if (name === 'bag') {
      renderBag();
    } else {
      const closeBtn = target.querySelector('[data-close-drawer]');
      if (closeBtn) closeBtn.focus();
    }
  }

  Object.entries(drawerTriggers).forEach(([name, btn]) => {
    if (btn) btn.addEventListener('click', () => openDrawer(name, btn));
  });

  if (openCatalogBtn) {
    openCatalogBtn.addEventListener('click', () => openDrawer('search', openCatalogBtn));
  }

  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', closeDrawers);
  });

  if (drawerBackdrop) {
    drawerBackdrop.addEventListener('click', closeDrawers);
  }

  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sel = btn.getAttribute('data-jump');
      const target = sel ? document.querySelector(sel) : null;
      closeDrawers();
      if (target) {
        target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
      }
    });
  });

  if (wordmark) {
    wordmark.addEventListener('click', (e) => {
      e.preventDefault();
      closeDrawers();
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    });
  }

  // Global keyboard shortcuts (Escape closes drawer, F toggles Flashlight when not typing)
  window.addEventListener('keydown', (e) => {
    const inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (e.key === 'Escape' && activeDrawer) {
      e.preventDefault();
      closeDrawers();
    } else if ((e.key === 'f' || e.key === 'F') && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      applyFlashlight(!flashlightActive);
    }
  });

  // Search & category filter drawer logic
  const categories = ['All', ...Array.from(new Set(products.map((p) => p.category)))];

  function renderFilterChips() {
    if (!filterChips) return;
    filterChips.innerHTML = '';
    categories.forEach((cat) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'filter-chip';
      chip.textContent = cat;
      chip.setAttribute('aria-pressed', String(activeCategory === cat));
      chip.addEventListener('click', () => {
        activeCategory = cat;
        renderFilterChips();
        renderSearchResults();
      });
      filterChips.appendChild(chip);
    });
  }

  function renderSearchResults() {
    if (!searchResults || !searchEmpty) return;
    const q = searchQuery.trim().toLowerCase();
    const matches = products.filter((p) => {
      const catOk = activeCategory === 'All' || p.category === activeCategory;
      if (!catOk) return false;
      if (!q) return true;
      const hay = `${p.name} ${p.category} ${p.material} ${p.rating} ${p.description}`.toLowerCase();
      return hay.includes(q);
    });

    searchResults.innerHTML = '';
    if (matches.length === 0) {
      searchEmpty.hidden = false;
      if (searchEmptyNote) {
        searchEmptyNote.textContent = q
          ? `No objects match "${searchQuery.trim()}" in ${activeCategory}.`
          : `No objects found in ${activeCategory}.`;
      }
      return;
    }

    searchEmpty.hidden = true;
    matches.forEach((p) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'search-result-item';
      item.innerHTML = `
        <span class="chip-icon" style="--chip-rgb: ${hexToRgbTuple(p.accent)}" aria-hidden="true">${p.iconSvg}</span>
        <span class="search-result-info">
          <div class="search-result-name">${p.name}</div>
          <div class="search-result-meta">${p.category} · ${p.material}</div>
        </span>
        <span class="search-result-price">${formatPrice(p.price)}</span>
      `;
      item.addEventListener('click', () => {
        selectProduct(p.id, true);
        closeDrawers();
      });
      searchResults.appendChild(item);
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value || '';
      renderSearchResults();
    });
  }

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', () => {
      activeCategory = 'All';
      searchQuery = '';
      if (searchInput) searchInput.value = '';
      renderFilterChips();
      renderSearchResults();
    });
  }

  // Bag state logic
  function updateBagBadge() {
    let totalQty = 0;
    bag.forEach((qty) => {
      totalQty += qty;
    });
    if (bagBadge) {
      bagBadge.textContent = String(totalQty);
      bagBadge.hidden = totalQty === 0;
    }
  }

  function renderBag() {
    if (!bagItemsEl || !bagEmptyEl || !bagSummaryEl || !bagSubtotalEl) return;
    bagItemsEl.innerHTML = '';

    let subtotal = 0;
    let count = 0;
    bag.forEach((qty, id) => {
      const p = products.find((item) => item.id === id);
      if (!p || qty <= 0) return;
      count += qty;
      subtotal += p.price * qty;

      const row = document.createElement('div');
      row.className = 'bag-item';
      row.innerHTML = `
        <span class="chip-icon" style="--chip-rgb: ${hexToRgbTuple(p.accent)}" aria-hidden="true">${p.iconSvg}</span>
        <div class="bag-item-info">
          <div class="bag-item-name">${p.name}</div>
          <div class="bag-item-price">${formatPrice(p.price)} each</div>
        </div>
        <div class="bag-qty-controls">
          <button type="button" class="bag-qty-btn" data-bag-dec="${p.id}" aria-label="Decrease quantity of ${p.name}">−</button>
          <span class="bag-qty-val">${qty}</span>
          <button type="button" class="bag-qty-btn" data-bag-inc="${p.id}" aria-label="Increase quantity of ${p.name}">+</button>
        </div>
      `;
      bagItemsEl.appendChild(row);
    });

    bagEmptyEl.hidden = count > 0;
    bagSummaryEl.hidden = count === 0;
    bagSubtotalEl.textContent = formatPrice(subtotal);

    bagItemsEl.querySelectorAll('[data-bag-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-bag-dec');
        const next = (bag.get(id) || 0) - 1;
        if (next <= 0) bag.delete(id);
        else bag.set(id, next);
        updateBagBadge();
        renderBag();
      });
    });

    bagItemsEl.querySelectorAll('[data-bag-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-bag-inc');
        bag.set(id, (bag.get(id) || 0) + 1);
        updateBagBadge();
        renderBag();
      });
    });
  }

  if (addToBagBtn) {
    addToBagBtn.addEventListener('click', () => {
      if (!activeProduct) return;
      bag.set(activeProduct.id, (bag.get(activeProduct.id) || 0) + 1);
      updateBagBadge();
      if (actionFeedback) {
        actionFeedback.textContent = `Added ${activeProduct.name} to vessel bag.`;
        window.clearTimeout(feedbackTimer);
        feedbackTimer = window.setTimeout(() => {
          actionFeedback.textContent = '';
        }, 2600);
      }
    });
  }

  if (bagCheckoutBtn && bagNoteEl) {
    bagCheckoutBtn.addEventListener('click', () => {
      bagNoteEl.textContent = 'Preview mode — allocation saved locally in this session.';
    });
  }

  // Initial boot
  applyReducedMotion(reducedMotion);
  renderProductStrip();
  renderFilterChips();
  renderSearchResults();
  if (activeProduct) selectProduct(activeProduct.id, false);
  updateBagBadge();
  rawDive = readDiveProgress();
  smoothDive = rawDive;
  renderDive(smoothDive);
})();
