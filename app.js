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
  const introCharacterLayer = document.getElementById('intro-character-layer');
  const introVideo = document.getElementById('intro-video');
  const introStageLabel = document.getElementById('intro-stage-label');
  const introProgressFill = document.getElementById('intro-progress-fill');
  const introSkipBtn = document.getElementById('intro-skip-btn');
  const waterDiveCanvas = document.getElementById('water-dive-canvas');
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
  // 2. Character Intro -> Single-Pass Water-Plane Dive -> FRONT Stage
  // ============================================================

  const waterDive =
    waterDiveCanvas && typeof window.ShyllowsWaterDive === 'function'
      ? new window.ShyllowsWaterDive(waterDiveCanvas)
      : null;

  const PRE_DIVE_VIDEO_MS = 1550;
  const PRE_DIVE_FALLBACK_MS = 700;
  const DIVE_DURATION_MS = 1850;
  const SKIP_DIVE_MS = 620;
  const BUFFER_WAIT_CAP_MS = 2600;
  const HARD_CAP_MS = 7200;

  let introHardCapTimer = null;
  let introRafId = null;
  let introPhase = 'idle'; // 'idle' | 'buffering' | 'surface' | 'diving' | 'done'
  let introBootAt = 0;
  let phaseStartedAt = 0;
  let surfaceDuration = PRE_DIVE_VIDEO_MS;
  let surfaceGain = 0;
  let diveDuration = DIVE_DURATION_MS;
  let diveStartValue = 0;
  let diveProgress = 0;
  let introHasPlayed = false;
  let introProgressBase = 0;
  let introCurrentPct = 0;
  let flashlightArmed = false;

  function easeInOutCubic(x) {
    const t = clamp(x, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) * 0.5;
  }

  function easeOutCubic(x) {
    const t = clamp(x, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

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
    window.clearTimeout(introHardCapTimer);
    if (introRafId !== null) {
      window.cancelAnimationFrame(introRafId);
      introRafId = null;
    }
  }

  function resetIntroVars() {
    if (!introOverlay) return;
    introOverlay.style.setProperty('--dive', '0');
    introOverlay.style.setProperty('--dive-backdrop', '1');
    introOverlay.style.setProperty('--dive-bar', '1');
    introOverlay.style.setProperty('--char-y', '0vh');
    introOverlay.style.setProperty('--char-z', '0px');
    introOverlay.style.setProperty('--char-scale', '1');
    introOverlay.style.setProperty('--char-opacity', '0');
  }

  function finishIntroSequence() {
    clearIntroTimers();
    introPhase = 'done';
    openingFinished = true;
    diveProgress = 1;
    body.classList.remove('is-opening');
    if (introVideo) {
      introVideo.pause();
    }
    if (introCharacterLayer) {
      introCharacterLayer.classList.remove('is-tex-driven');
    }
    if (introOverlay) {
      introOverlay.classList.remove('is-diving');
      introOverlay.classList.add('is-done');
    }
    if (waterDive) {
      waterDive.hide();
    }
    if (badge3d) {
      if (typeof badge3d.setEntryOpacity === 'function') badge3d.setEntryOpacity(1.0, true);
      if (typeof badge3d.setSubmerge === 'function') badge3d.setSubmerge(0.0, true);
    }
    // Ensure Flashlight mode is enabled on outer UI/backdrop while the badge remains exempt & lit
    applyFlashlight(true);
  }

  function beginDiveSequence(fast = false) {
    if (introPhase === 'done' || openingFinished) return;

    if (reducedMotion || !introOverlay) {
      finishIntroSequence();
      return;
    }

    if (introPhase === 'diving') {
      if (fast && diveDuration > SKIP_DIVE_MS) {
        diveStartValue = diveProgress;
        phaseStartedAt = performance.now();
        diveDuration = Math.max(240, (1 - diveProgress) * SKIP_DIVE_MS);
        introProgressBase = introCurrentPct;
      }
      return;
    }

    introPhase = 'diving';
    diveStartValue = 0;
    diveProgress = 0;
    phaseStartedAt = performance.now();
    diveDuration = fast ? SKIP_DIVE_MS : DIVE_DURATION_MS;
    introProgressBase = introCurrentPct;
    introOverlay.classList.add('is-diving');
    if (introStageLabel) introStageLabel.textContent = 'Submerging';

    // Preserve current surfaceGain cleanly (no sudden 0->1 snap on early Skip)
    if (surfaceGain <= 0.01 && !introHasPlayed) {
      surfaceGain = 1;
    }

    if (introRafId === null) {
      introRafId = window.requestAnimationFrame(tickIntroSequence);
    }
  }

  function enterSurfacePhase(hasVideo) {
    if (introPhase !== 'buffering' || openingFinished) return;
    introPhase = 'surface';
    introHasPlayed = Boolean(hasVideo);
    introProgressBase = introCurrentPct;
    phaseStartedAt = performance.now();
    surfaceDuration = introHasPlayed ? PRE_DIVE_VIDEO_MS : PRE_DIVE_FALLBACK_MS;
    if (introHasPlayed && introOverlay) {
      introOverlay.classList.add('has-video');
    }
  }

  function markIntroVideoPlaying() {
    if (!introOverlay || openingFinished || introPhase === 'diving' || introPhase === 'done') return;
    if (introHasPlayed) return;
    if (introVideo && introVideo.readyState < 2) return;
    enterSurfacePhase(true);
  }

  function tickIntroSequence() {
    if (introPhase === 'done' || openingFinished) return;

    const now = performance.now();
    const elapsedPhase = now - phaseStartedAt;
    const elapsedTotalSec = (now - introBootAt) * 0.001;

    if (introPhase === 'buffering') {
      // Gently advance progress while video buffers so WebGL init stalls don't skip the character
      introCurrentPct = Math.min(0.14, (elapsedPhase / BUFFER_WAIT_CAP_MS) * 0.14);
      if (introOverlay) {
        const titleFade = elapsedPhase > 360 ? easeOutCubic((elapsedPhase - 360) / 480) : 0;
        introOverlay.style.setProperty('--char-opacity', titleFade.toFixed(4));
      }
      if (elapsedPhase >= BUFFER_WAIT_CAP_MS) {
        enterSurfacePhase(false);
      }
    } else if (introPhase === 'surface') {
      const t = clamp(elapsedPhase / surfaceDuration, 0, 1);
      introCurrentPct = introProgressBase + t * (0.48 - introProgressBase);
      surfaceGain = easeOutCubic(clamp(t / 0.28, 0, 1));

      // Drive WebGL single-pass video layer right during surface so dive starts with zero renderer cut
      const texDriven =
        introHasPlayed && waterDive && waterDive.isReady()
          ? waterDive.renderFrame(0.0, elapsedTotalSec, introVideo, true, surfaceGain)
          : false;

      if (introCharacterLayer) {
        introCharacterLayer.classList.toggle('is-tex-driven', Boolean(texDriven));
      }
      if (introOverlay) {
        introOverlay.style.setProperty('--dive-backdrop', '1');
        introOverlay.style.setProperty('--char-opacity', texDriven ? '0' : surfaceGain.toFixed(4));
      }

      if (t >= 1) {
        beginDiveSequence(false);
      }
    }

    if (introPhase === 'diving') {
      const t = clamp((now - phaseStartedAt) / diveDuration, 0, 1);
      diveProgress = diveStartValue + (1 - diveStartValue) * t;
      const plunge = easeInOutCubic(diveProgress);
      const charExit = easeInOutCubic(clamp(diveProgress / 0.72, 0, 1));

      introCurrentPct = introProgressBase + (1 - introProgressBase) * t;

      // Single-pass WebGL refraction + character exit anchored to #000000
      const texDriven =
        waterDive && waterDive.isReady()
          ? waterDive.renderFrame(diveProgress, elapsedTotalSec, introVideo, introHasPlayed, surfaceGain)
          : false;

      if (introCharacterLayer) {
        introCharacterLayer.classList.toggle('is-tex-driven', Boolean(texDriven));
      }

      if (introOverlay) {
        const bgFade = 1 - easeInOutCubic(clamp((diveProgress - 0.28) / 0.54, 0, 1));
        introOverlay.style.setProperty('--dive', diveProgress.toFixed(4));
        introOverlay.style.setProperty('--dive-backdrop', bgFade.toFixed(4));
        introOverlay.style.setProperty('--dive-bar', (1 - easeInOutCubic(clamp(diveProgress / 0.30, 0, 1))).toFixed(4));
        // True depth-parallax exit along Y and Z with subtle scale drift
        introOverlay.style.setProperty('--char-y', `${(-plunge * 20).toFixed(2)}vh`);
        introOverlay.style.setProperty('--char-z', `${(plunge * 160).toFixed(1)}px`);
        introOverlay.style.setProperty('--char-scale', (1 + plunge * 0.28).toFixed(4));
        introOverlay.style.setProperty(
          '--char-opacity',
          texDriven ? '0' : (surfaceGain * (1 - charExit)).toFixed(4)
        );
      }

      // Pre-positioned Bio-Frame 3D entry: hidden < 0.35, eases from depth into settled FRONT framing 0.35 -> 1.0
      if (badge3d) {
        if (diveProgress < 0.35) {
          if (typeof badge3d.setEntryOpacity === 'function') badge3d.setEntryOpacity(0.0, true);
          if (typeof badge3d.setSubmerge === 'function') badge3d.setSubmerge(1.0, true);
        } else {
          const entryT = clamp((diveProgress - 0.35) / 0.50, 0, 1);
          const depthT = clamp((diveProgress - 0.35) / 0.65, 0, 1);
          if (typeof badge3d.setEntryOpacity === 'function') badge3d.setEntryOpacity(easeOutCubic(entryT));
          if (typeof badge3d.setSubmerge === 'function') badge3d.setSubmerge(1 - easeOutCubic(depthT));
        }
      }

      // Gently engage Flashlight UI masking as ripples clear (badge stays 100% exempt & lit)
      if (!flashlightArmed && diveProgress >= 0.72) {
        flashlightArmed = true;
        applyFlashlight(true);
      }

      if (diveProgress >= 1) {
        if (introProgressFill) introProgressFill.style.transform = 'scaleX(1)';
        finishIntroSequence();
        return;
      }
    }

    if (introProgressFill) {
      introProgressFill.style.transform = `scaleX(${introCurrentPct.toFixed(4)})`;
    }
    introRafId = window.requestAnimationFrame(tickIntroSequence);
  }

  function startIntroSequence() {
    if (reducedMotion || !introOverlay) {
      finishIntroSequence();
      return;
    }

    clearIntroTimers();
    openingFinished = false;
    introPhase = 'buffering';
    introHasPlayed = false;
    introProgressBase = 0;
    introCurrentPct = 0;
    surfaceGain = 0;
    diveStartValue = 0;
    diveProgress = 0;
    diveDuration = DIVE_DURATION_MS;
    flashlightArmed = false;

    const now = performance.now();
    introBootAt = now;
    phaseStartedAt = now;

    body.classList.add('is-opening');
    introOverlay.classList.remove('is-done', 'is-diving', 'has-video');
    if (introCharacterLayer) introCharacterLayer.classList.remove('is-tex-driven');
    if (introStageLabel) introStageLabel.textContent = 'Entering Archive';
    if (introProgressFill) introProgressFill.style.transform = 'scaleX(0)';
    resetIntroVars();
    if (waterDive) waterDive.hide();
    applyFlashlight(false);

    // Pre-position Bio-Frame 3D hidden & pulled back beneath the surface until diveProgress >= 0.35
    if (badge3d && typeof badge3d.prepareSubmergedEntry === 'function') {
      badge3d.prepareSubmergedEntry();
    }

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
              // Autoplay blocked -> brief feathered title then continuous water-plane dive
              enterSurfacePhase(false);
            });
        }
      } catch {
        enterSurfacePhase(false);
      }
    } else {
      enterSurfacePhase(false);
    }

    introRafId = window.requestAnimationFrame(tickIntroSequence);
    // Hard failsafe so intro can never hang on stalled connections
    introHardCapTimer = window.setTimeout(() => beginDiveSequence(false), HARD_CAP_MS);
  }

  if (introVideo) {
    introVideo.addEventListener('playing', markIntroVideoPlaying);
    introVideo.addEventListener('canplay', () => {
      if (!introVideo.paused) markIntroVideoPlaying();
    });
    introVideo.addEventListener('ended', () => {
      if (introPhase === 'surface' || introPhase === 'buffering') {
        beginDiveSequence(false);
      }
    });
    introVideo.addEventListener('error', () => {
      if (introOverlay) introOverlay.classList.remove('has-video');
      if (introPhase === 'buffering') {
        enterSurfacePhase(false);
      }
    });
  }

  if (introSkipBtn) {
    introSkipBtn.addEventListener('click', () => beginDiveSequence(true));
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
      beginDiveSequence(true);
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
