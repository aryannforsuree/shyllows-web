/**
 * Shyllows Procedural 3D Stage Renderer (Pure Canvas 2D — Zero CDN Dependencies)
 *
 * Renders 5 distinct sculptural abyssal artifacts with real 3D projection,
 * painter's depth sorting, directional & rim lighting, bioluminescent cores,
 * orbit/drag inertia, keyboard rotation, and clean SVG fallback signaling.
 */

window.ShyllowsStage3D = class ShyllowsStage3D {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = null;
    this.onFallback = options.onFallback || (() => {});
    this.isReducedMotion = Boolean(options.reducedMotion);

    this.width = 640;
    this.height = 400;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.yaw = 0.55;
    this.pitch = -0.22;
    this.targetYaw = 0.55;
    this.targetPitch = -0.22;
    this.velYaw = 0;
    this.velPitch = 0;
    this.isDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    this.product = null;
    this.time = 0;
    this.rafId = null;
    this.isVisible = true;
    this.flashlightBoost = 0;

    try {
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) {
        this.onFallback('Canvas 2D context unavailable');
        return;
      }
    } catch (err) {
      this.onFallback(err && err.message ? err.message : 'Canvas init error');
      return;
    }

    this.bindEvents();
    this.resize();
    this.start();
  }

  bindEvents() {
    const surface = this.canvas.parentElement || this.canvas;

    surface.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.velYaw = 0;
      this.velPitch = 0;
      try {
        surface.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
    });

    surface.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.velYaw = dx * 0.0085;
      this.velPitch = dy * 0.0065;
      this.targetYaw += this.velYaw;
      this.targetPitch = this.clamp(this.targetPitch + this.velPitch, -0.78, 0.78);
    });

    const endDrag = () => {
      this.isDragging = false;
    };
    surface.addEventListener('pointerup', endDrag);
    surface.addEventListener('pointercancel', endDrag);
    surface.addEventListener('pointerleave', endDrag);

    window.addEventListener('resize', () => this.resize(), { passive: true });
  }

  clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  setProduct(product) {
    this.product = product;
  }

  setReducedMotion(reduced) {
    this.isReducedMotion = Boolean(reduced);
  }

  setFlashlightBoost(active) {
    this.flashlightBoost = active ? 1 : 0;
  }

  nudgeOrbit(deltaYaw, deltaPitch = 0) {
    this.targetYaw += deltaYaw;
    this.targetPitch = this.clamp(this.targetPitch + deltaPitch, -0.78, 0.78);
  }

  resetView() {
    this.targetYaw = 0.55;
    this.targetPitch = -0.22;
    this.velYaw = 0;
    this.velPitch = 0;
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  project(x, y, z) {
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);

    // Yaw around Y axis
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    // Pitch around X axis
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;

    const fov = 4.2;
    const scale = fov / (fov + z2 + 2.2);
    const base = Math.min(this.width, this.height) * 0.44;
    return {
      x: this.width * 0.5 + x1 * scale * base,
      y: this.height * 0.48 + y2 * scale * base,
      z: z2,
      scale,
    };
  }

  hexToRgb(hex) {
    const clean = (hex || '#38bdf8').replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  drawPedestal(accentRgb) {
    const ctx = this.ctx;
    const cx = this.width * 0.5;
    const cy = this.height * 0.78;
    const rx = Math.min(this.width, this.height) * 0.28;
    const ry = rx * 0.24;

    const glowAlpha = 0.16 + this.flashlightBoost * 0.14;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    grad.addColorStop(0, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${glowAlpha})`);
    grad.addColorStop(0.55, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${glowAlpha * 0.22})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle concentric orbital hairline rings
    ctx.save();
    ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${0.14 + this.flashlightBoost * 0.1})`;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(180, 210, 240, 0.08)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.12, ry * 1.12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawFaceList(faces, accentRgb, secRgb) {
    const ctx = this.ctx;
    const sorted = faces
      .map((f) => {
        const pts = f.pts.map((p) => this.project(p[0], p[1], p[2]));
        const avgZ = pts.reduce((acc, p) => acc + p.z, 0) / pts.length;
        return { ...f, pts, avgZ };
      })
      .sort((a, b) => b.avgZ - a.avgZ);

    for (let i = 0; i < sorted.length; i += 1) {
      const f = sorted[i];
      const p0 = f.pts[0];
      const p1 = f.pts[1];
      const p2 = f.pts[2];

      // Screen-space normal intensity approximation for crisp faceted lighting
      const ax = p1.x - p0.x;
      const ay = p1.y - p0.y;
      const bx = p2.x - p0.x;
      const by = p2.y - p0.y;
      const area = Math.abs(ax * by - ay * bx);
      const shade = this.clamp(0.28 + Math.min(area / 4800, 0.72), 0.2, 1.0);
      const boost = 1 + this.flashlightBoost * 0.28;

      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      for (let j = 1; j < f.pts.length; j += 1) {
        ctx.lineTo(f.pts[j].x, f.pts[j].y);
      }
      ctx.closePath();

      if (f.fill) {
        ctx.fillStyle = f.fill;
      } else if (f.tint === 'accent') {
        const a = this.clamp((f.alpha || 0.22) * shade * boost, 0.05, 0.85);
        ctx.fillStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${a})`;
      } else if (f.tint === 'secondary') {
        const a = this.clamp((f.alpha || 0.2) * shade * boost, 0.05, 0.78);
        ctx.fillStyle = `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, ${a})`;
      } else {
        const v = Math.round((14 + shade * 38) * boost);
        const a = f.alpha !== undefined ? f.alpha : 0.92;
        ctx.fillStyle = `rgba(${v}, ${v + 8}, ${v + 18}, ${a})`;
      }
      ctx.fill();

      if (f.stroke) {
        ctx.strokeStyle = f.stroke;
        ctx.lineWidth = f.lineWidth || 0.9;
        ctx.stroke();
      }
    }
  }

  /**
   * Model 01: Abyssal Vessel — Sculpted titanium dive chronograph
   */
  renderVessel(accentRgb, secRgb) {
    const ctx = this.ctx;
    const faces = [];
    const segs = 28;
    const rOuter = 0.92;
    const rInner = 0.76;
    const zFront = 0.14;
    const zBack = -0.14;

    // Outer metallic barrel band
    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      faces.push({
        pts: [
          [c0 * rOuter, s0 * rOuter, zFront],
          [c1 * rOuter, s1 * rOuter, zFront],
          [c1 * rOuter, s1 * rOuter, zBack],
          [c0 * rOuter, s0 * rOuter, zBack],
        ],
        stroke: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.14)`,
        lineWidth: 0.7,
        alpha: 0.96,
      });

      // Fluted bezel front bevel
      faces.push({
        pts: [
          [c0 * rOuter, s0 * rOuter, zFront],
          [c1 * rOuter, s1 * rOuter, zFront],
          [c1 * rInner, s1 * rInner, zFront + 0.08],
          [c0 * rInner, s0 * rInner, zFront + 0.08],
        ],
        tint: i % 2 === 0 ? 'accent' : undefined,
        alpha: i % 2 === 0 ? 0.24 : 0.88,
        stroke: 'rgba(210, 232, 255, 0.18)',
        lineWidth: 0.6,
      });
    }

    // Lugs (top & bottom titanium strap mounts)
    const lugPairs = [
      [-0.48, -0.28, -0.82, -1.28],
      [0.28, 0.48, -0.82, -1.28],
      [-0.48, -0.28, 0.82, 1.28],
      [0.28, 0.48, 0.82, 1.28],
    ];
    lugPairs.forEach(([x0, x1, y0, y1]) => {
      faces.push({
        pts: [
          [x0, y0, 0.09],
          [x1, y0, 0.09],
          [x1, y1, -0.04],
          [x0, y1, -0.04],
        ],
        fill: 'rgba(18, 28, 42, 0.95)',
        stroke: 'rgba(148, 198, 232, 0.26)',
        lineWidth: 0.8,
      });
    });

    // Side crown cylinder stub
    faces.push({
      pts: [
        [rOuter, -0.11, 0.08],
        [rOuter + 0.16, -0.09, 0.06],
        [rOuter + 0.16, 0.09, -0.06],
        [rOuter, 0.11, -0.08],
      ],
      tint: 'accent',
      alpha: 0.35,
      stroke: 'rgba(220, 240, 255, 0.4)',
    });

    this.drawFaceList(faces, accentRgb, secRgb);

    // Dial base circle
    const dialPts = [];
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      dialPts.push(this.project(Math.cos(a) * (rInner - 0.02), Math.sin(a) * (rInner - 0.02), zFront + 0.06));
    }
    ctx.beginPath();
    dialPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(2, 7, 15, 0.96)';
    ctx.fill();
    ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.48)`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Luminous hour ticks
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const r0 = i % 3 === 0 ? 0.50 : 0.57;
      const r1 = 0.66;
      const p0 = this.project(Math.cos(a) * r0, Math.sin(a) * r0, zFront + 0.075);
      const p1 = this.project(Math.cos(a) * r1, Math.sin(a) * r1, zFront + 0.075);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = i % 3 === 0 ? `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.95)` : 'rgba(220, 238, 255, 0.55)';
      ctx.lineWidth = i % 3 === 0 ? 2.1 : 1.1;
      ctx.stroke();
    }

    // Hands (gentle live tick when motion allowed)
    const minuteAngle = -1.1 + (this.isReducedMotion ? 0 : this.time * 0.25);
    const hourAngle = -2.2 + (this.isReducedMotion ? 0 : this.time * 0.02);
    const center = this.project(0, 0, zFront + 0.09);
    const hTip = this.project(Math.cos(hourAngle) * 0.36, Math.sin(hourAngle) * 0.36, zFront + 0.09);
    const mTip = this.project(Math.cos(minuteAngle) * 0.54, Math.sin(minuteAngle) * 0.54, zFront + 0.095);

    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(hTip.x, hTip.y);
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(mTip.x, mTip.y);
    ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.95)`;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(center.x, center.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.fill();
  }

  /**
   * Model 02: Noctiluca Orb — Smoked glass sphere inside dual obsidian gimbal rings
   */
  renderNoctiluca(accentRgb, secRgb) {
    const ctx = this.ctx;
    const rings = [
      { r: 1.08, tiltX: 0.35, tiltZ: -0.28, color: accentRgb, alpha: 0.52 },
      { r: 0.94, tiltX: -0.7, tiltZ: 0.42, color: secRgb, alpha: 0.38 },
    ];

    // Draw back halves of gimbal rings, sphere core, then front halves
    const drawRingHalf = (ring, front) => {
      const segs = 48;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= segs; i += 1) {
        const a = (i / segs) * Math.PI * 2;
        let x = Math.cos(a) * ring.r;
        let y = 0;
        let z = Math.sin(a) * ring.r;
        // Tilt X
        const y1 = y * Math.cos(ring.tiltX) - z * Math.sin(ring.tiltX);
        const z1 = y * Math.sin(ring.tiltX) + z * Math.cos(ring.tiltX);
        // Tilt Z
        const x2 = x * Math.cos(ring.tiltZ) - y1 * Math.sin(ring.tiltZ);
        const y2 = x * Math.sin(ring.tiltZ) + y1 * Math.cos(ring.tiltZ);

        const p = this.project(x2, y2, z1);
        const isFront = p.z < 0;
        if (isFront === front) {
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        } else {
          started = false;
        }
      }
      ctx.strokeStyle = `rgba(${ring.color[0]}, ${ring.color[1]}, ${ring.color[2]}, ${ring.alpha + this.flashlightBoost * 0.25})`;
      ctx.lineWidth = front ? 2.4 : 1.1;
      ctx.stroke();
    };

    rings.forEach((r) => drawRingHalf(r, false));

    // Inner pulsing bioluminescent orb
    const center = this.project(0, 0, 0);
    const radius = Math.min(this.width, this.height) * 0.23 * center.scale;
    const pulse = this.isReducedMotion ? 1 : 0.92 + Math.sin(this.time * 1.9) * 0.08;

    const halo = ctx.createRadialGradient(center.x, center.y, radius * 0.1, center.x, center.y, radius * 1.45 * pulse);
    halo.addColorStop(0, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${0.52 + this.flashlightBoost * 0.22})`);
    halo.addColorStop(0.45, `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.16)`);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius * 1.45 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Smoked glass shell
    const glass = ctx.createRadialGradient(
      center.x - radius * 0.3,
      center.y - radius * 0.32,
      radius * 0.08,
      center.x,
      center.y,
      radius
    );
    glass.addColorStop(0, `rgba(224, 252, 255, ${0.42 + this.flashlightBoost * 0.2})`);
    glass.addColorStop(0.32, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.24)`);
    glass.addColorStop(0.75, 'rgba(6, 12, 22, 0.85)');
    glass.addColorStop(1, `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.36)`);
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.55)`;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Floating wireframe latitude dots inside orb
    for (let i = 0; i < 16; i += 1) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 16);
      const theta = i * 2.39996 + (this.isReducedMotion ? 0 : this.time * 0.4);
      const r = 0.42;
      const p = this.project(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.8 * p.scale, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.88)` : 'rgba(240, 249, 255, 0.72)';
      ctx.fill();
    }

    rings.forEach((r) => drawRingHalf(r, true));
  }

  /**
   * Model 03: Pelagic Shell — Architectural faceted hydro-sealed jacket form
   */
  renderPelagic(accentRgb, secRgb) {
    const seamStroke = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${0.58 + this.flashlightBoost * 0.25})`;
    const edgeStroke = 'rgba(186, 214, 240, 0.16)';

    const faces = [
      // Front torso panels
      { pts: [[0, -0.78, 0.24], [0.46, -0.58, 0.18], [0.38, 0.92, 0.16], [0, 0.96, 0.22]], stroke: seamStroke, lineWidth: 1.0, alpha: 0.92 },
      { pts: [[0, -0.78, 0.24], [-0.46, -0.58, 0.18], [-0.38, 0.92, 0.16], [0, 0.96, 0.22]], stroke: seamStroke, lineWidth: 1.0, alpha: 0.92 },
      // Back torso panels
      { pts: [[0, -0.82, -0.22], [0.46, -0.58, -0.18], [0.38, 0.92, -0.16], [0, 0.94, -0.2]], stroke: edgeStroke, alpha: 0.88 },
      { pts: [[0, -0.82, -0.22], [-0.46, -0.58, -0.18], [-0.38, 0.92, -0.16], [0, 0.94, -0.2]], stroke: edgeStroke, alpha: 0.88 },
      // Side gussets
      { pts: [[0.46, -0.58, 0.18], [0.46, -0.58, -0.18], [0.38, 0.92, -0.16], [0.38, 0.92, 0.16]], tint: 'secondary', alpha: 0.18, stroke: edgeStroke },
      { pts: [[-0.46, -0.58, 0.18], [-0.46, -0.58, -0.18], [-0.38, 0.92, -0.16], [-0.38, 0.92, 0.16]], tint: 'secondary', alpha: 0.18, stroke: edgeStroke },
      // Articulated sleeves
      { pts: [[0.46, -0.58, 0.16], [0.98, 0.22, 0.12], [0.76, 0.34, 0.08], [0.42, -0.14, 0.14]], stroke: seamStroke, lineWidth: 0.9, alpha: 0.9 },
      { pts: [[0.46, -0.58, -0.16], [0.98, 0.22, -0.10], [0.76, 0.34, -0.12], [0.42, -0.14, -0.14]], stroke: edgeStroke, alpha: 0.82 },
      { pts: [[-0.46, -0.58, 0.16], [-0.98, 0.22, 0.12], [-0.76, 0.34, 0.08], [-0.42, -0.14, 0.14]], stroke: seamStroke, lineWidth: 0.9, alpha: 0.9 },
      { pts: [[-0.46, -0.58, -0.16], [-0.98, 0.22, -0.10], [-0.76, 0.34, -0.12], [-0.42, -0.14, -0.14]], stroke: edgeStroke, alpha: 0.82 },
      // High collar shield
      { pts: [[-0.26, -0.74, 0.18], [0, -0.64, 0.26], [0.26, -0.74, 0.18], [0.22, -1.04, 0.10], [-0.22, -1.04, 0.10]], tint: 'accent', alpha: 0.28, stroke: seamStroke, lineWidth: 1.2 },
      { pts: [[-0.26, -0.74, -0.18], [0.26, -0.74, -0.18], [0.22, -1.04, -0.14], [-0.22, -1.04, -0.14]], stroke: edgeStroke, alpha: 0.86 },
    ];

    this.drawFaceList(faces, accentRgb, secRgb);

    // Center aqua-zip luminous filament
    const zTop = this.project(0, -0.66, 0.26);
    const zBot = this.project(0, 0.95, 0.23);
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(zTop.x, zTop.y);
    ctx.lineTo(zBot.x, zBot.y);
    ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.92)`;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }

  /**
   * Model 04: Benthic Pods — Floating acoustic crescent band & dual driver capsules
   */
  renderBenthic(accentRgb, secRgb) {
    const ctx = this.ctx;
    const bandSteps = 26;
    const bandR = 0.86;

    // Thick crescent headband rendered back-to-front
    for (let i = 0; i < bandSteps; i += 1) {
      const a0 = Math.PI * 1.08 + (i / bandSteps) * Math.PI * 0.84;
      const a1 = Math.PI * 1.08 + ((i + 1) / bandSteps) * Math.PI * 0.84;
      const p0 = this.project(Math.cos(a0) * bandR, Math.sin(a0) * bandR + 0.18, 0);
      const p1 = this.project(Math.cos(a1) * bandR, Math.sin(a1) * bandR + 0.18, 0);

      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${0.58 + (i / bandSteps) * 0.24})`;
      ctx.lineWidth = 10 * p0.scale;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Left & right acoustic ear capsules
    [-0.84, 0.84].forEach((side) => {
      const c = this.project(side, 0.26, 0);
      const rw = Math.min(this.width, this.height) * 0.088 * c.scale;
      const rh = rw * 1.48;

      const grad = ctx.createRadialGradient(c.x - rw * 0.25, c.y - rh * 0.25, 2, c.x, c.y, rh);
      grad.addColorStop(0, `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.52)`);
      grad.addColorStop(0.55, 'rgba(10, 16, 28, 0.94)');
      grad.addColorStop(1, `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.42)`);

      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rw, rh, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.78)`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Harmonic pulse dot inside grille
      const pulse = this.isReducedMotion ? 1 : 0.65 + Math.sin(this.time * 2.8 + side) * 0.35;
      ctx.beginPath();
      ctx.arc(c.x, c.y, rw * 0.32 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, ${0.55 * pulse})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  }

  /**
   * Model 05: Trench Compass — Gimbaled obsidian wayfinder with suspended glowing needle
   */
  renderCompass(accentRgb, secRgb) {
    const ctx = this.ctx;
    const faces = [];
    const segs = 24;
    const r = 0.94;

    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      faces.push({
        pts: [
          [Math.cos(a0) * r, 0.08, Math.sin(a0) * r],
          [Math.cos(a1) * r, 0.08, Math.sin(a1) * r],
          [Math.cos(a1) * r, -0.08, Math.sin(a1) * r],
          [Math.cos(a0) * r, -0.08, Math.sin(a0) * r],
        ],
        stroke: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.25)`,
        alpha: 0.94,
      });
    }

    // Floating cardinal diamond needle (tilted flat in fluid plane)
    const spin = this.isReducedMotion ? 0.3 : Math.sin(this.time * 0.7) * 0.22;
    const nx = Math.sin(spin) * 0.72;
    const nz = Math.cos(spin) * 0.72;
    const px = Math.cos(spin) * 0.14;
    const pz = -Math.sin(spin) * 0.14;

    faces.push({
      pts: [[nx, -0.14, nz], [px, -0.12, pz], [-nx, -0.14, -nz], [-px, -0.12, -pz]],
      tint: 'accent',
      alpha: 0.56,
      stroke: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.95)`,
      lineWidth: 1.4,
    });

    this.drawFaceList(faces, accentRgb, secRgb);

    // Compass rose crosshair ring
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const a = (i / 40) * Math.PI * 2;
      const p = this.project(Math.cos(a) * 0.76, -0.1, Math.sin(a) * 0.76);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.38)`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  render() {
    if (!this.ctx || !this.product) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const accentRgb = this.hexToRgb(this.product.accent);
    const secRgb = this.hexToRgb(this.product.accentSecondary);

    this.drawPedestal(accentRgb);

    switch (this.product.model) {
      case 'noctiluca':
        this.renderNoctiluca(accentRgb, secRgb);
        break;
      case 'pelagic':
        this.renderPelagic(accentRgb, secRgb);
        break;
      case 'benthic':
        this.renderBenthic(accentRgb, secRgb);
        break;
      case 'compass':
        this.renderCompass(accentRgb, secRgb);
        break;
      case 'vessel':
      default:
        this.renderVessel(accentRgb, secRgb);
        break;
    }
  }

  tick() {
    if (!this.ctx) return;

    if (!this.isDragging) {
      if (!this.isReducedMotion) {
        this.targetYaw += 0.0028;
      }
      this.targetYaw += this.velYaw;
      this.velYaw *= 0.9;
      this.velPitch *= 0.9;
    }

    const damping = this.isReducedMotion ? 0.35 : 0.12;
    this.yaw += (this.targetYaw - this.yaw) * damping;
    this.pitch += (this.targetPitch - this.pitch) * damping;
    this.time += 0.016;

    this.render();
    this.rafId = window.requestAnimationFrame(() => this.tick());
  }

  start() {
    if (this.rafId === null && this.ctx) {
      this.rafId = window.requestAnimationFrame(() => this.tick());
    }
  }
};
