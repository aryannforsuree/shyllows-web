/**
 * Shyllows — Minimal Framed 3D Badge Stage Controller
 *
 * Drives the WebGL sculpted silver ID badge holder, direct lighting reveal,
 * Front / Edge / Back orbit transitions, deep-sea video loop backdrop slot
 * (ready for ./assets/jellyfish-loop.webm + live local file preview),
 * proximity-glow bottom dock, and minimal Index/Menu/Bag/Profile drawers.
 */

(() => {
  'use strict';

  const root = document.documentElement;
  const body = document.body;

  // Real hardware catalog (only the sculpted ID badge holder, zero fake placeholders)
  const EDITIONS = [
    {
      id: 'bio-frame-chrome',
      finish: 'chrome',
      name: 'Bio-Frame 01 · Liquid Silver',
      meta: 'Electroformed silver · Ice-blue edge LED',
      action: 'front',
    },
    {
      id: 'bio-frame-obsidian',
      finish: 'obsidian',
      name: 'Bio-Frame 01 · Dark Pewter',
      meta: 'Smoked gunmetal chrome · Ice-blue edge LED',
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
  const backdropVideo = document.getElementById('backdrop-video');
  const stageFrame = document.getElementById('stage-frame');
  const badgeCanvas = document.getElementById('badge-stage-canvas');
  const stageFallback = document.getElementById('stage-fallback');
  const stageFallbackNote = document.getElementById('stage-fallback-note');

  const viewButtons = Array.from(document.querySelectorAll('.view-btn'));
  const drawerViewButtons = Array.from(document.querySelectorAll('[data-drawer-view]'));
  const finishButtons = Array.from(document.querySelectorAll('[data-finish]'));
  const pulseBtn = document.getElementById('pulse-btn');
  const menuPulseBtn = document.getElementById('menu-pulse-btn');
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
  let beamActive = false;
  let activeView = 'front';
  let activeFinish = 'chrome';
  let activeDrawer = null;
  let lastTriggerEl = null;
  let localVideoUrl = null;
  let pointerX = -9999;
  let pointerY = -9999;
  let hasPointer = false;
  let pulseDockGlow = 0;

  const bag = new Map(); // editionId -> quantity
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
      onFallback: showWebGLFallback,
      onViewChange: syncViewButtons,
    });
  } else {
    showWebGLFallback('Renderer script missing');
  }

  // Camera switcher controls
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

  // Metal finish switcher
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

  // Keyboard orbit support on focused stage
  if (stageFrame) {
    stageFrame.addEventListener('keydown', (e) => {
      if (!badge3d) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        badge3d.nudgeOrbit(-0.34, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        badge3d.nudgeOrbit(0.34, 0);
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
  // 2. Lighting Progression Cue, Beam Mode & Reduced Motion
  // ============================================================

  function triggerPulse() {
    if (badge3d) badge3d.replayLightingCue();
    pulseDockGlow = 1.0;
  }

  function applyBeam(next) {
    beamActive = Boolean(next);
    body.classList.toggle('beam-active', beamActive);
    if (beamToggle) beamToggle.setAttribute('aria-pressed', String(beamActive));
    if (menuBeamToggle) menuBeamToggle.setAttribute('aria-pressed', String(beamActive));
    if (badge3d) badge3d.setFlashlight(beamActive);
  }

  function applyReducedMotion(next) {
    reducedMotion = Boolean(next);
    body.classList.toggle('reduced-motion', reducedMotion);
    if (menuMotionToggle) menuMotionToggle.setAttribute('aria-pressed', String(reducedMotion));
    if (badge3d) badge3d.setReducedMotion(reducedMotion);
    if (backdropVideo) {
      if (reducedMotion && !backdropVideo.paused) backdropVideo.pause();
      else if (!reducedMotion && backdropVideo.classList.contains('is-playing')) {
        backdropVideo.play().catch(() => {});
      }
    }
  }

  if (pulseBtn) pulseBtn.addEventListener('click', triggerPulse);
  if (menuPulseBtn) {
    menuPulseBtn.addEventListener('click', () => {
      triggerPulse();
      closeDrawers();
    });
  }
  if (beamToggle) beamToggle.addEventListener('click', () => applyBeam(!beamActive));
  if (menuBeamToggle) menuBeamToggle.addEventListener('click', () => applyBeam(!beamActive));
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

  // Only load configured loop URLs when enabled: true (avoids 404s before assets exist)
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
  // 4. Minimal Bottom Dock Proximity-Reveal Glow
  // ============================================================

  window.addEventListener(
    'pointermove',
    (e) => {
      hasPointer = true;
      pointerX = e.clientX;
      pointerY = e.clientY;
      root.style.setProperty('--bx', `${e.clientX.toFixed(1)}px`);
      root.style.setProperty('--by', `${e.clientY.toFixed(1)}px`);
    },
    { passive: true }
  );

  window.addEventListener('pointerleave', () => {
    pointerX = -9999;
    pointerY = -9999;
  });

  function updateDockProximity() {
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

    window.requestAnimationFrame(updateDockProximity);
  }

  window.requestAnimationFrame(updateDockProximity);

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

  window.addEventListener('keydown', (e) => {
    const inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (e.key === 'Escape' && activeDrawer) {
      e.preventDefault();
      closeDrawers();
    } else if ((e.key === 'f' || e.key === 'F') && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      applyBeam(!beamActive);
    }
  });

  // Search index rendering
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

  // Bag rendering (local reservation state)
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
  syncViewButtons('front');
  renderSearch('');
  updateBagBadge();
})();
