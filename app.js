/**
 * Shyllows — Minimal Framed 3D Badge Stage Controller
 *
 * Orchestrates:
 *   - Brief opening slide/wipe reveal (fixed 100vh, no vertical scroll)
 *   - Cursor-driven Flashlight mode (activates automatically after opening wipe;
 *     soft radial beam reveals the stage while dimming surrounding UI until hovered)
 *   - Backlight: On / Off toggle on the exact same sculpted badge holder & orbit
 *   - Natural horizontal orbit (right rotates right) & Front/Edge/Back presets
 *   - Deep-sea video loop backdrop slot (./assets/jellyfish-loop.webm + local preview)
 *   - Minimal white-accent proximity-glow bottom dock & drawers
 */

(() => {
  'use strict';

  const root = document.documentElement;
  const body = document.body;

  const EDITIONS = [
    {
      id: 'bio-frame-chrome',
      finish: 'chrome',
      name: 'Bio-Frame 01 · Liquid Silver',
      meta: 'Electroformed silver · Toggleable blue edge LED',
      action: 'front',
    },
    {
      id: 'bio-frame-obsidian',
      finish: 'obsidian',
      name: 'Bio-Frame 01 · Dark Pewter',
      meta: 'Smoked gunmetal chrome · Toggleable blue edge LED',
      action: 'front',
    },
    {
      id: 'bio-frame-rear',
      finish: 'chrome',
      name: 'Bio-Frame 01 · Rear Web Cage',
      meta: 'Back Voronoi silver frame · Battery capsule & wires',
      action: 'back',
    },
  ];

  // DOM references
  const introOverlay = document.getElementById('intro-overlay');
  const introVideo = document.getElementById('intro-video');
  const introProgressFill = document.getElementById('intro-progress-fill');
  const introSkipBtn = document.getElementById('intro-skip-btn');
  const backdropVideo = document.getElementById('backdrop-video');
  const stageFrame = document.getElementById('stage-frame');
  const badgeCanvas = document.getElementById('badge-stage-canvas');
  const stageFallback = document.getElementById('stage-fallback');
  const stageFallbackNote = document.getElementById('stage-fallback-note');

  const viewButtons = Array.from(document.querySelectorAll('.view-btn'));
  const drawerViewButtons = Array.from(document.querySelectorAll('[data-drawer-view]'));
  const finishButtons = Array.from(document.querySelectorAll('[data-finish]'));
  const backlightToggle = document.getElementById('backlight-toggle');
  const backlightLabel = document.getElementById('backlight-label');
  const menuBacklightToggle = document.getElementById('menu-backlight-toggle');
  const menuBacklightTitle = document.getElementById('menu-backlight-title');
  const pulseBtn = document.getElementById('pulse-btn');
  const menuPulseBtn = document.getElementById('menu-pulse-btn');
  const menuIntroBtn = document.getElementById('menu-intro-btn');
  const beamToggle = document.getElementById('beam-toggle');
  const menuBeamToggle = document.getElementById('menu-beam-toggle');
  const menuMotionToggle = document.getElementById('menu-motion-toggle');

  const backdropStatus = document.getElementById('backdrop-status');
  const loadBackdropBtn = document.getElementById('load-backdrop-btn');
  const clearBackdropBtn = document.getElementById('clear-backdrop-btn');
  const backdropFileInput = document.getElementById('backdrop-file-input');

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
  const searchResults = document.getElementById('search-results');
  const searchEmpty = document.getElementById('search-empty');

  const bagItemsEl = document.getElementById('bag-items');
  const bagEmptyEl = document.getElementById('bag-empty');
  const bagSummaryEl = document.getElementById('bag-summary');
  const bagTotalCountEl = document.getElementById('bag-total-count');
  const bagAddFlagshipBtn = document.getElementById('bag-add-flagship-btn');
  const bagReserveBtn = document.getElementById('bag-reserve-btn');
  const bagNoteEl = document.getElementById('bag-note');

  // State
  const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionMedia.matches;
  let flashlightActive = false;
  let backlightOn = true;
  let activeView = 'front';
  let activeFinish = 'chrome';
  let activeDrawer = null;
  let lastTriggerEl = null;
  let localVideoUrl = null;
  let openingFinished = false;

  // Smooth damped pointer tracking for Flashlight beam & proximity dock
  let targetBeamX = window.innerWidth * 0.5;
  let targetBeamY = window.innerHeight * 0.48;
  let beamX = targetBeamX;
  let beamY = targetBeamY;
  let pointerX = -9999;
  let pointerY = -9999;
  let hasPointer = false;
  let pulseDockGlow = 0;

  const bag = new Map();
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

  // ============================================================
  // 1. WebGL Sculpted 3D Badge Holder Initialization
  // ============================================================

  let badge3d = null;

  function showWebGLFallback(reason) {
    console.warn('[Shyllows 3D]', reason);
    if (badgeCanvas) badgeCanvas.hidden = true;
    if (stageFallback) stageFallback.hidden = false;
    if (stageFallbackNote && reason) {
      stageFallbackNote.textContent = `WebGL unavailable (${reason}).`;
    }
  }

  function syncViewButtons(view) {
    activeView = view;
    viewButtons.forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.view === view));
    });
    drawerViewButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.drawerView === view);
    });
  }

  if (badgeCanvas && typeof window.ShyllowsBadge3D === 'function') {
    badge3d = new window.ShyllowsBadge3D(badgeCanvas, {
      reducedMotion,
      finish: activeFinish,
      backlightOn,
      flashlight: flashlightActive,
      onFallback: showWebGLFallback,
      onViewChange: syncViewButtons,
    });
  } else {
    showWebGLFallback('Renderer script missing');
  }

  viewButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      if (badge3d) badge3d.setView(view);
      syncViewButtons(view);
    });
  });

  drawerViewButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.drawerView;
      if (badge3d) badge3d.setView(view);
      syncViewButtons(view);
      closeDrawers();
    });
  });

  function setFinish(finish) {
    activeFinish = finish === 'obsidian' ? 'obsidian' : 'chrome';
    finishButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.finish === activeFinish));
    });
    if (badge3d) badge3d.setFinish(activeFinish);
  }

  finishButtons.forEach((btn) => {
    btn.addEventListener('click', () => setFinish(btn.dataset.finish));
  });

  // Keyboard orbit controls (horizontal direction matches natural drag-right -> rotate-right)
  if (stageFrame) {
    stageFrame.addEventListener('keydown', (e) => {
      if (!badge3d) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        badge3d.nudgeOrbit(0.34, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        badge3d.nudgeOrbit(-0.34, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        badge3d.nudgeOrbit(0, -0.2);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        badge3d.nudgeOrbit(0, 0.2);
      } else if (e.key === 'r' || e.key === 'R') {
        badge3d.setView('front');
      } else if (e.key === 'b' || e.key === 'B') {
        badge3d.setView(activeView === 'back' ? 'front' : 'back');
      }
    });
  }

  // ============================================================
  // 2. Character / Intro Reveal -> Locked Stage & Flashlight Mode
  // ============================================================

  let introExitTimer = null;
  let introDoneTimer = null;
  let introRafId = null;
  let introStartedAt = 0;
  let introActiveDuration = 2400;
  let introExiting = false;
  let introHasPlayed = false;
  let introFallbackMode = false;
  let introProgressBase = 0;
  let introCurrentPct = 0;

  function applyFlashlight(next) {
    flashlightActive = Boolean(next);
    body.classList.toggle('flashlight-active', flashlightActive);
    if (beamToggle) beamToggle.setAttribute('aria-pressed', String(flashlightActive));
    if (menuBeamToggle) menuBeamToggle.setAttribute('aria-pressed', String(flashlightActive));
    if (badge3d) badge3d.setFlashlight(flashlightActive);
  }

  function applyBacklight(next) {
    backlightOn = Boolean(next);
    const labelText = backlightOn ? 'Backlight: On' : 'Backlight: Off';
    if (backlightToggle) backlightToggle.setAttribute('aria-pressed', String(backlightOn));
    if (backlightLabel) backlightLabel.textContent = labelText;
    if (menuBacklightToggle) menuBacklightToggle.setAttribute('aria-pressed', String(backlightOn));
    if (menuBacklightTitle) menuBacklightTitle.textContent = labelText;
    if (badge3d) badge3d.setBacklight(backlightOn);
  }

  function clearIntroTimers() {
    window.clearTimeout(introExitTimer);
    window.clearTimeout(introDoneTimer);
    if (introRafId !== null) {
      window.cancelAnimationFrame(introRafId);
      introRafId = null;
    }
  }

  function finishIntroSequence() {
    clearIntroTimers();
    openingFinished = true;
    introExiting = false;
    body.classList.remove('is-opening');
    if (introVideo) {
      introVideo.pause();
    }
    if (introOverlay) {
      introOverlay.classList.remove('is-exiting');
      introOverlay.classList.add('is-done');
    }
    // Turn on Flashlight mode on backdrop/UI while the 3D Bio-Frame badge remains exempt & lit
    applyFlashlight(true);
  }

  function exitIntroSequence() {
    if (openingFinished || introExiting) return;
    introExiting = true;
    clearIntroTimers();
    if (introProgressFill) {
      introProgressFill.style.transform = 'scaleX(1)';
    }
    // Trigger the badge lighting progression synchronized right as the curtain slides up
    if (badge3d) badge3d.replayLightingCue();
    if (introOverlay) {
      introOverlay.classList.add('is-exiting');
    }
    introDoneTimer = window.setTimeout(finishIntroSequence, 880);
  }

  function markIntroVideoPlaying() {
    if (!introOverlay || openingFinished || introExiting || introHasPlayed) return;
    if (introVideo && introVideo.readyState < 2) return;
    introHasPlayed = true;
    introFallbackMode = false;
    introOverlay.classList.add('has-video');
    introProgressBase = introCurrentPct;
    introStartedAt = performance.now();
    introActiveDuration = 2800;
    window.clearTimeout(introExitTimer);
    introExitTimer = window.setTimeout(exitIntroSequence, 3600);
  }

  function tickIntroProgress() {
    if (openingFinished || introExiting) return;
    const elapsed = performance.now() - introStartedAt;

    if (introHasPlayed) {
      const span = Math.max(0.01, 1 - introProgressBase);
      introCurrentPct = introProgressBase + clamp(elapsed / introActiveDuration, 0, 1) * span;
    } else if (introFallbackMode) {
      const span = Math.max(0.01, 1 - introProgressBase);
      introCurrentPct = introProgressBase + clamp(elapsed / introActiveDuration, 0, 1) * span;
    } else {
      // Gently advance while video buffers so WebGL init stalls don't skip the intro video
      introCurrentPct = Math.min(0.24, (elapsed / 2600) * 0.24);
      if (elapsed >= 2600) {
        introFallbackMode = true;
        introProgressBase = introCurrentPct;
        introStartedAt = performance.now();
        introActiveDuration = 950;
      }
    }

    if (introProgressFill) {
      introProgressFill.style.transform = `scaleX(${introCurrentPct.toFixed(4)})`;
    }
    if (introCurrentPct >= 1) {
      exitIntroSequence();
      return;
    }
    introRafId = window.requestAnimationFrame(tickIntroProgress);
  }

  function startIntroSequence() {
    if (reducedMotion || !introOverlay) {
      finishIntroSequence();
      return;
    }

    clearIntroTimers();
    openingFinished = false;
    introExiting = false;
    introHasPlayed = false;
    introFallbackMode = false;
    introProgressBase = 0;
    introCurrentPct = 0;
    body.classList.add('is-opening');
    introOverlay.classList.remove('is-done', 'is-exiting', 'has-video');
    if (introProgressFill) introProgressFill.style.transform = 'scaleX(0)';
    applyFlashlight(false);

    introStartedAt = performance.now();
    introActiveDuration = 1400;

    if (introVideo) {
      try {
        introVideo.pause();
        introVideo.muted = true;
        introVideo.defaultMuted = true;
        introVideo.playsInline = true;
        introVideo.playbackRate = 2.6;
        if (introVideo.readyState >= 1) {
          introVideo.currentTime = 0;
        }
        const playPromise = introVideo.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              markIntroVideoPlaying();
            })
            .catch(() => {
              // Autoplay blocked -> cleanly complete typographic aperture reveal
              introFallbackMode = true;
              introProgressBase = introCurrentPct;
              introStartedAt = performance.now();
              introActiveDuration = 1400;
            });
        }
      } catch {
        introFallbackMode = true;
        introProgressBase = introCurrentPct;
        introStartedAt = performance.now();
        introActiveDuration = 1400;
      }
    } else {
      introFallbackMode = true;
    }

    introRafId = window.requestAnimationFrame(tickIntroProgress);
    // Hard safety cap so intro never lingers on stalled connections
    introExitTimer = window.setTimeout(exitIntroSequence, 4200);
  }

  if (introVideo) {
    introVideo.addEventListener('playing', markIntroVideoPlaying);
    introVideo.addEventListener('canplay', () => {
      if (!introVideo.paused) markIntroVideoPlaying();
    });
    introVideo.addEventListener('ended', exitIntroSequence);
    introVideo.addEventListener('error', () => {
      if (introOverlay) introOverlay.classList.remove('has-video');
      if (!introHasPlayed) {
        introFallbackMode = true;
        introProgressBase = introCurrentPct;
        introStartedAt = performance.now();
        introActiveDuration = 1200;
      }
    });
  }

  if (introSkipBtn) {
    introSkipBtn.addEventListener('click', exitIntroSequence);
  }

  function triggerPulse() {
    if (badge3d) badge3d.replayLightingCue();
    pulseDockGlow = 1.0;
  }

  function applyReducedMotion(next) {
    reducedMotion = Boolean(next);
    body.classList.toggle('reduced-motion', reducedMotion);
    if (menuMotionToggle) menuMotionToggle.setAttribute('aria-pressed', String(reducedMotion));
    if (badge3d) badge3d.setReducedMotion(reducedMotion);
    if (reducedMotion) finishIntroSequence();
    if (backdropVideo) {
      if (reducedMotion && !backdropVideo.paused) backdropVideo.pause();
      else if (!reducedMotion && backdropVideo.classList.contains('is-playing')) {
        backdropVideo.play().catch(() => {});
      }
    }
  }

  if (backlightToggle) backlightToggle.addEventListener('click', () => applyBacklight(!backlightOn));
  if (menuBacklightToggle) menuBacklightToggle.addEventListener('click', () => applyBacklight(!backlightOn));
  if (pulseBtn) pulseBtn.addEventListener('click', triggerPulse);
  if (menuPulseBtn) {
    menuPulseBtn.addEventListener('click', () => {
      triggerPulse();
      closeDrawers();
    });
  }
  if (menuIntroBtn) {
    menuIntroBtn.addEventListener('click', () => {
      closeDrawers();
      startIntroSequence();
    });
  }
  if (beamToggle) beamToggle.addEventListener('click', () => applyFlashlight(!flashlightActive));
  if (menuBeamToggle) menuBeamToggle.addEventListener('click', () => applyFlashlight(!flashlightActive));
  if (menuMotionToggle) menuMotionToggle.addEventListener('click', () => applyReducedMotion(!reducedMotion));
  if (motionMedia.addEventListener) {
    motionMedia.addEventListener('change', (e) => applyReducedMotion(e.matches));
  }

  // ============================================================
  // 3. Real Deep-Sea Video Backdrop Slot (./assets/jellyfish-loop.webm)
  // ============================================================

  function attachBackdropVideo(sources, label) {
    if (!backdropVideo) return;
    backdropVideo.innerHTML = '';
    backdropVideo.classList.remove('is-playing');
    backdropVideo.pause();

    sources.forEach(({ src, type }) => {
      if (!src) return;
      const el = document.createElement('source');
      el.src = src;
      if (type) el.type = type;
      backdropVideo.appendChild(el);
    });

    backdropVideo.muted = true;
    backdropVideo.loop = true;
    backdropVideo.playsInline = true;
    backdropVideo.load();

    const onCanPlay = () => {
      backdropVideo.classList.add('is-playing');
      if (!reducedMotion) {
        backdropVideo.play().catch(() => {});
      }
      if (backdropStatus) backdropStatus.textContent = `Loop active: ${label}`;
      if (clearBackdropBtn) clearBackdropBtn.hidden = false;
    };

    const onError = () => {
      backdropVideo.classList.remove('is-playing');
      if (backdropStatus) {
        backdropStatus.textContent = 'Video unavailable — displaying pure #000000 deep-sea backdrop.';
      }
    };

    backdropVideo.addEventListener('canplay', onCanPlay, { once: true });
    backdropVideo.addEventListener('error', onError, { once: true });
  }

  function clearBackdropVideo() {
    if (!backdropVideo) return;
    backdropVideo.pause();
    backdropVideo.classList.remove('is-playing');
    backdropVideo.innerHTML = '';
    backdropVideo.removeAttribute('src');
    backdropVideo.load();
    if (localVideoUrl) {
      URL.revokeObjectURL(localVideoUrl);
      localVideoUrl = null;
    }
    if (backdropStatus) {
      backdropStatus.innerHTML = 'Pure #000000 ready for <code>./assets/jellyfish-loop.webm</code>.';
    }
    if (clearBackdropBtn) clearBackdropBtn.hidden = true;
  }

  const loopCfg = window.SHYLLOWS_CONFIG && window.SHYLLOWS_CONFIG.backdropLoop;
  if (loopCfg && loopCfg.enabled) {
    attachBackdropVideo(
      [
        { src: loopCfg.webm, type: 'video/webm' },
        { src: loopCfg.mp4, type: 'video/mp4' },
      ],
      loopCfg.webm || loopCfg.mp4
    );
  }

  if (loadBackdropBtn && backdropFileInput) {
    loadBackdropBtn.addEventListener('click', () => backdropFileInput.click());
    backdropFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
      localVideoUrl = URL.createObjectURL(file);
      attachBackdropVideo([{ src: localVideoUrl, type: file.type || '' }], file.name);
      backdropFileInput.value = '';
    });
  }

  if (clearBackdropBtn) {
    clearBackdropBtn.addEventListener('click', clearBackdropVideo);
  }

  // ============================================================
  // 4. Smooth Flashlight Beam & Bottom Dock Proximity Glow
  // ============================================================

  window.addEventListener(
    'pointermove',
    (e) => {
      hasPointer = true;
      pointerX = e.clientX;
      pointerY = e.clientY;
      targetBeamX = e.clientX;
      targetBeamY = e.clientY;
    },
    { passive: true }
  );

  window.addEventListener('pointerleave', () => {
    pointerX = -9999;
    pointerY = -9999;
    targetBeamX = window.innerWidth * 0.5;
    targetBeamY = window.innerHeight * 0.48;
  });

  window.addEventListener(
    'resize',
    () => {
      if (!hasPointer) {
        targetBeamX = window.innerWidth * 0.5;
        targetBeamY = window.innerHeight * 0.48;
      }
    },
    { passive: true }
  );

  function updateBeamAndProximity() {
    // Softly damp the radial flashlight spotlight
    const lerp = reducedMotion ? 1.0 : 0.14;
    beamX += (targetBeamX - beamX) * lerp;
    beamY += (targetBeamY - beamY) * lerp;
    root.style.setProperty('--bx', `${beamX.toFixed(1)}px`);
    root.style.setProperty('--by', `${beamY.toFixed(1)}px`);

    if (pulseDockGlow > 0.005) {
      pulseDockGlow *= reducedMotion ? 0.5 : 0.96;
    } else {
      pulseDockGlow = 0;
    }

    for (let i = 0; i < dockItems.length; i += 1) {
      const el = dockItems[i];
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;

      let pGlow = 0;
      if (hasPointer) {
        const d = Math.hypot(pointerX - cx, pointerY - cy);
        pGlow = clamp(1 - d / 210, 0, 1);
      }

      const combined = Math.max(pGlow, pulseDockGlow * 0.72);
      const eased = combined * combined * (3 - 2 * combined);
      el.style.setProperty('--prox', eased.toFixed(3));
    }

    window.requestAnimationFrame(updateBeamAndProximity);
  }

  window.requestAnimationFrame(updateBeamAndProximity);

  // ============================================================
  // 5. Accessible Minimal Drawers (Index, Menu, Bag, Profile)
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
    if (drawerTriggers[name]) drawerTriggers[name].setAttribute('aria-expanded', 'true');

    if (name === 'search' && searchInput) {
      renderSearch('');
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

  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', closeDrawers);
  });

  if (drawerBackdrop) drawerBackdrop.addEventListener('click', closeDrawers);

  if (wordmark) {
    wordmark.addEventListener('click', (e) => {
      e.preventDefault();
      closeDrawers();
      if (badge3d) badge3d.setView('front');
      triggerPulse();
    });
  }

  // Global keyboard shortcuts: Escape skips intro / closes drawer, F toggles Flashlight, L toggles Backlight
  window.addEventListener('keydown', (e) => {
    const inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (e.key === 'Escape' && !openingFinished) {
      e.preventDefault();
      exitIntroSequence();
    } else if (e.key === 'Escape' && activeDrawer) {
      e.preventDefault();
      closeDrawers();
    } else if ((e.key === 'f' || e.key === 'F') && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      applyFlashlight(!flashlightActive);
    } else if ((e.key === 'l' || e.key === 'L') && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      applyBacklight(!backlightOn);
    }
  });

  function renderSearch(query) {
    if (!searchResults || !searchEmpty) return;
    const q = (query || '').trim().toLowerCase();
    const list = EDITIONS.filter((item) => {
      if (!q) return true;
      return `${item.name} ${item.meta} ${item.finish}`.toLowerCase().includes(q);
    });

    searchResults.innerHTML = '';
    searchEmpty.hidden = list.length > 0;
    list.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-card';
      btn.innerHTML = `
        <div>
          <div class="result-name">${item.name}</div>
          <div class="result-meta">${item.meta}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        setFinish(item.finish);
        if (badge3d) badge3d.setView(item.action);
        syncViewButtons(item.action);
        closeDrawers();
      });
      searchResults.appendChild(btn);
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => renderSearch(e.target.value));
  }

  function updateBagBadge() {
    let qtyTotal = 0;
    bag.forEach((q) => {
      qtyTotal += q;
    });
    if (bagBadge) {
      bagBadge.textContent = String(qtyTotal);
      bagBadge.hidden = qtyTotal === 0;
    }
  }

  function renderBag() {
    if (!bagItemsEl || !bagEmptyEl || !bagSummaryEl || !bagTotalCountEl) return;
    bagItemsEl.innerHTML = '';
    let count = 0;

    bag.forEach((qty, id) => {
      const entry = EDITIONS.find((e) => e.id === id);
      if (!entry || qty <= 0) return;
      count += qty;

      const row = document.createElement('div');
      row.className = 'bag-item';
      row.innerHTML = `
        <div>
          <div class="result-name">${entry.name}</div>
          <div class="result-meta">Sculpted ID Case · Edition 01</div>
        </div>
        <div class="bag-qty-controls">
          <button type="button" class="bag-qty-btn" data-dec="${entry.id}" aria-label="Decrease quantity">−</button>
          <span class="bag-qty-val">${qty}</span>
          <button type="button" class="bag-qty-btn" data-inc="${entry.id}" aria-label="Increase quantity">+</button>
        </div>
      `;
      bagItemsEl.appendChild(row);
    });

    bagEmptyEl.hidden = count > 0;
    bagSummaryEl.hidden = count === 0;
    bagTotalCountEl.textContent = String(count);

    bagItemsEl.querySelectorAll('[data-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-dec');
        const next = (bag.get(id) || 0) - 1;
        if (next <= 0) bag.delete(id);
        else bag.set(id, next);
        updateBagBadge();
        renderBag();
      });
    });

    bagItemsEl.querySelectorAll('[data-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-inc');
        bag.set(id, (bag.get(id) || 0) + 1);
        updateBagBadge();
        renderBag();
      });
    });
  }

  if (bagAddFlagshipBtn) {
    bagAddFlagshipBtn.addEventListener('click', () => {
      const id = activeFinish === 'obsidian' ? 'bio-frame-obsidian' : 'bio-frame-chrome';
      bag.set(id, (bag.get(id) || 0) + 1);
      updateBagBadge();
      renderBag();
    });
  }

  if (bagReserveBtn && bagNoteEl) {
    bagReserveBtn.addEventListener('click', () => {
      bagNoteEl.textContent = 'Reservation saved locally in this browser session.';
    });
  }

  // Boot
  applyReducedMotion(reducedMotion);
  applyBacklight(backlightOn);
  syncViewButtons('front');
  renderSearch('');
  updateBagBadge();
  if (!reducedMotion) {
    startIntroSequence();
  }
})();
