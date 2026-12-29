/**
 * Shyllows WebGL Sculpted 3D Badge Holder Renderer
 *
 * Renders the organic molten-silver bio-frame ID badge holder using a real-time
 * smooth-union (smin) SDF raymarcher in WebGL (GLSL ES 1.00 compatible across
 * WebGL 2.0 and WebGL 1.0). Matches both the front & back physical mockups:
 *   - Sculpted organic chrome perimeter with sweeping top-left / top-right horns
 *   - Top arched lanyard bail with oblong cutout + chrome swivel lobster clasp
 *   - Back Voronoi/root-like silver webbing cage cradling the matte-black battery
 *     module (with recessed slide switch) and twin red/black micro wires
 *   - Recessed electric-blue glowing LED inner channel with volumetric spill
 *   - Frosted polycarbonate backing + high-res Shyllows access pass front insert
 *   - Atmospheric haze, twin emissive corner/wingtip streaks, and lighting cue
 */

window.ShyllowsBadge3D = class ShyllowsBadge3D {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.onFallback = options.onFallback || (() => {});
    this.onViewChange = options.onViewChange || (() => {});
    this.reducedMotion = Boolean(options.reducedMotion);

    this.gl = null;
    this.program = null;
    this.cardTexture = null;
    this.uniforms = {};
    this.isDisposed = false;
    this.rafId = null;

    // Camera orbit angles (radians)
    this.yaw = 0.08;
    this.pitch = 0.04;
    this.targetYaw = 0.08;
    this.targetPitch = 0.04;
    this.velYaw = 0;
    this.velPitch = 0;
    this.zoom = 4.25;
    this.targetZoom = 4.25;

    // Interaction state
    this.isDragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.pointerNormX = 0.0;
    this.pointerNormY = 0.0;
    this.pointerActive = 0.0;
    this.flashlight = false;

    // Lighting progression / reveal state (0 -> 1 on load or replay)
    this.reveal = this.reducedMotion ? 1.0 : 0.0;
    this.revealStart = performance.now();
    this.time = 0;
    this.lastFrameAt = performance.now();
    this.width = 960;
    this.height = 600;

    // Finish variant ('chrome' | 'obsidian')
    this.finish = options.finish || 'chrome';
    this.trailIntensity = 1.0;

    if (!this.initGL()) return;
    this.bindEvents();
    this.resize();
    this.start();
  }

  /**
   * Builds a crisp, high-res Shyllows access pass texture on an offscreen canvas.
   * Uses clean brand-only typography (no personal ID photos or private PII).
   */
  createCardTextureCanvas() {
    const cw = 1024;
    const ch = 640;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');

    // Pearlescent frosted silver-slate metallic base
    const base = ctx.createLinearGradient(0, 0, cw, ch);
    base.addColorStop(0, '#c8d6e6');
    base.addColorStop(0.28, '#eaf1f8');
    base.addColorStop(0.54, '#bac9dc');
    base.addColorStop(0.82, '#dbe7f3');
    base.addColorStop(1, '#98adc4');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle cool cyan-blue frosted edge bleed
    const leftBleed = ctx.createLinearGradient(0, 0, 170, 0);
    leftBleed.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
    leftBleed.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = leftBleed;
    ctx.fillRect(0, 0, 170, ch);

    const rightBleed = ctx.createLinearGradient(cw, 0, cw - 170, 0);
    rightBleed.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
    rightBleed.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = rightBleed;
    ctx.fillRect(cw - 170, 0, 170, ch);

    // Subtle brushed horizontal micro-grain
    ctx.save();
    for (let y = 0; y < ch; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,30,55,0.03)';
      ctx.fillRect(0, y, cw, 1);
    }
    ctx.restore();

    // Diagonal translucent glass/holographic band
    const holo = ctx.createLinearGradient(120, 0, 880, ch);
    holo.addColorStop(0, 'rgba(255,255,255,0)');
    holo.addColorStop(0.42, 'rgba(186, 230, 253, 0.25)');
    holo.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)');
    holo.addColorStop(0.58, 'rgba(167, 139, 250, 0.16)');
    holo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = holo;
    ctx.fillRect(0, 0, cw, ch);

    // Header deep obsidian-blue bar accent
    const bar = ctx.createLinearGradient(68, 56, cw - 68, 56);
    bar.addColorStop(0, '#0a1628');
    bar.addColorStop(0.65, '#0e2444');
    bar.addColorStop(1, '#103363');
    ctx.fillStyle = bar;
    ctx.fillRect(68, 56, 268, 56);

    // Inner crest emblem
    ctx.save();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(106, 84, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(95, 85);
    ctx.bezierCurveTo(100, 77, 105, 77, 106, 85);
    ctx.bezierCurveTo(108, 92, 113, 92, 117, 84);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#f0f7ff';
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('SHYLLOWS', 138, 85);

    // Top-right barcode motif
    ctx.fillStyle = 'rgba(10, 22, 40, 0.85)';
    const bxStart = 696;
    const bxWidths = [3, 1, 2, 4, 1, 3, 2, 1, 3, 2, 1, 4, 2, 1, 2, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 3, 2, 4, 1, 2, 1, 3];
    let bx = bxStart;
    bxWidths.forEach((w, idx) => {
      if (idx % 2 === 0) ctx.fillRect(bx, 56, w * 3.1, 66);
      bx += w * 3.1 + 3.2;
    });
    ctx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#15253c';
    ctx.fillText('SHY-01 // 2026', bxStart + 2, 146);

    // Frosted portrait / chip bay on left
    const chipX = 72;
    const chipY = 178;
    const chipW = 196;
    const chipH = 248;
    const chipGrad = ctx.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
    chipGrad.addColorStop(0, '#091526');
    chipGrad.addColorStop(0.55, '#112948');
    chipGrad.addColorStop(1, '#081220');
    ctx.fillStyle = chipGrad;
    ctx.fillRect(chipX, chipY, chipW, chipH);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(chipX, chipY, chipW, chipH);

    // Abstract deep-sea wave emblem inside left bay
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 4; i += 1) {
      const yy = chipY + 86 + i * 24;
      ctx.beginPath();
      ctx.moveTo(chipX + 34, yy);
      ctx.bezierCurveTo(chipX + 74, yy - 16, chipX + 122, yy + 16, chipX + 162, yy);
      ctx.globalAlpha = 1 - i * 0.2;
      ctx.stroke();
    }
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '500 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EDITION 01', chipX + chipW / 2, chipY + chipH - 30);
    ctx.restore();

    // Right column clean minimal edition typography
    ctx.textAlign = 'left';
    ctx.fillStyle = '#071324';
    ctx.font = '600 44px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('BIO-FRAME', 316, 214);
    ctx.font = '300 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#1e3a5f';
    ctx.fillText('ID BADGE HOLDER', 316, 258);

    const rows = [
      ['FINISH', 'ELECTROFORMED SILVER'],
      ['CORE', 'ICE-BLUE EDGE LED'],
      ['WINDOW', 'FROSTED POLYCARBONATE'],
      ['FORMAT', 'CR80 LANDSCAPE · 86 × 54'],
    ];
    let ry = 326;
    rows.forEach(([k, v]) => {
      ctx.fillStyle = 'rgba(14, 32, 58, 0.78)';
      ctx.font = '700 17px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(k, 316, ry);
      ctx.fillStyle = '#071324';
      ctx.font = '600 19px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(v, 444, ry);
      ry += 33;
    });

    // Bottom metallic band
    const foot = ctx.createLinearGradient(0, 492, cw, 492);
    foot.addColorStop(0, '#07182c');
    foot.addColorStop(0.5, '#0c294a');
    foot.addColorStop(1, '#07182c');
    ctx.fillStyle = foot;
    ctx.fillRect(68, 490, cw - 136, 56);
    ctx.fillStyle = '#bae6fd';
    ctx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ABYSSAL ARCHIVE · LIQUID METAL HARDWARE', cw / 2, 519);

    ctx.fillStyle = 'rgba(15, 32, 56, 0.58)';
    ctx.font = '500 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('EDGE-LIT OPTICAL DIFFUSER · SNAP-LOCK REAR WEB CAGE', cw / 2, 578);

    // Subtle crisp inner hairline frame
    ctx.strokeStyle = 'rgba(15, 35, 65, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, cw - 48, ch - 48);

    return c;
  }

  compileShader(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || 'Shader compile error';
      gl.deleteShader(sh);
      throw new Error(log);
    }
    return sh;
  }

  initGL() {
    let gl = null;
    try {
      const opts = {
        alpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        powerPreference: 'high-performance',
      };
      gl = this.canvas.getContext('webgl2', opts) || this.canvas.getContext('webgl', opts) || this.canvas.getContext('experimental-webgl', opts);
    } catch (err) {
      this.onFallback(err && err.message ? err.message : 'WebGL unavailable');
      return false;
    }

    if (!gl) {
      this.onFallback('WebGL context unavailable in this browser');
      return false;
    }
    this.gl = gl;

    const vertSrc = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const fragSrc = `
      precision highp float;

      varying vec2 vUv;

      uniform vec2 uRes;
      uniform float uTime;
      uniform float uYaw;
      uniform float uPitch;
      uniform float uZoom;
      uniform float uReveal;
      uniform float uFlashlight;
      uniform vec2 uPointer;
      uniform float uPointerActive;
      uniform float uDarkMetal;
      uniform float uTrailIntensity;
      uniform float uReduced;
      uniform sampler2D uCardTex;

      // ---------- SDF Primitives ----------
      float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }

      float smax(float a, float b, float k) {
        return -smin(-a, -b, k);
      }

      float sdRoundBox2D(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }

      float sdRoundBox3D(vec3 p, vec3 b, float r) {
        vec3 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
      }

      float sdTaperedCap(vec3 p, vec3 a, vec3 b, float ra, float rb) {
        vec3 pa = p - a;
        vec3 ba = b - a;
        float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
        float r = mix(ra, rb, h);
        return length(pa - ba * h) - r;
      }

      float sdTorusXY(vec3 p, vec2 t) {
        vec2 q = vec2(length(p.xy) - t.x, p.z);
        return length(q) - t.y;
      }

      float sdTorusYZ(vec3 p, vec2 t) {
        vec2 q = vec2(length(p.yz) - t.x, p.x);
        return length(q) - t.y;
      }

      // Smooth organic molten metal modulation
      float moltenNoise(vec3 p) {
        float n = sin(p.x * 9.5 + p.y * 5.2) * cos(p.y * 10.4 - p.z * 7.8) * 0.55;
        n += sin(p.x * 19.0 - p.z * 14.0 + 1.4) * sin(p.y * 17.5 + p.x * 6.0) * 0.28;
        n += cos(p.y * 29.0 + p.x * 11.0 - p.z * 9.0) * 0.14;
        return n;
      }

      mat2 rot2(float a) {
        float c = cos(a), s = sin(a);
        return mat2(c, -s, s, c);
      }

      // Inner electric-blue LED channel distance (used for both emissive strip & metal bounce)
      float sdInnerLED(vec3 p) {
        float d2 = abs(sdRoundBox2D(p.xy, vec2(0.842, 0.522), 0.075));
        return length(vec2(d2, p.z)) - 0.024;
      }

      // ---------- Complete Physical Badge Holder SDF ----------
      // Returns vec2(signedDistance, materialID)
      // 1 = molten silver chrome, 2 = matte black battery pack,
      // 3 = red wire, 4 = black wire, 5 = glowing blue LED rim, 6 = card/acrylic slab
      vec2 mapScene(vec3 p) {
        // Slight shift so top lobster clasp balances cleanly in view
        vec3 q = p - vec3(0.0, -0.06, 0.0);

        float disp = moltenNoise(q) * 0.017;

        // 1. Molten outer rectangular frame ring
        float rimDist2 = abs(sdRoundBox2D(q.xy, vec2(0.915, 0.595), 0.105));
        float frameTube = length(vec2(rimDist2, q.z * 0.86)) - (0.095 + disp);

        // Front & back subtle sculptural thickness swell along the edges
        float cornerGlow = smoothstep(0.5, 1.05, length(q.xy * vec2(0.9, 1.15)));
        frameTube -= cornerGlow * 0.009;

        float dSilver = frameTube;

        // Top arched lanyard bail with oblong slot cutout
        vec3 bailP = q - vec3(0.0, 0.72, 0.0);
        float bailOuter = sdRoundBox3D(bailP, vec3(0.29, 0.175, 0.070), 0.115) + moltenNoise(bailP * 1.4) * 0.011;
        dSilver = smin(dSilver, bailOuter, 0.062);
        float bailHole = sdRoundBox3D(bailP - vec3(0.0, 0.015, 0.0), vec3(0.165, 0.056, 0.28), 0.048);
        dSilver = smax(dSilver, -bailHole, 0.020);

        // Sculpted molten corner horns (matching front & back mockups with organic liquid curve)
        // Top-left sweeping horn
        float hTL1 = sdTaperedCap(q, vec3(-0.80, 0.56, 0.045), vec3(-0.97, 0.70, 0.020), 0.068, 0.038);
        float hTL2 = sdTaperedCap(q, vec3(-0.97, 0.70, 0.020), vec3(-1.14, 0.87, -0.025), 0.038, 0.008);
        // Top-right sweeping wingtip horn
        float hTR1 = sdTaperedCap(q, vec3(0.82, 0.56, 0.028), vec3(1.02, 0.69, -0.002), 0.064, 0.034);
        float hTR2 = sdTaperedCap(q, vec3(1.02, 0.69, -0.002), vec3(1.24, 0.64, -0.030), 0.034, 0.007);
        // Secondary upright back-right spur visible from rear view
        float hBackSpur = sdTaperedCap(q, vec3(0.46, 0.59, -0.035), vec3(0.62, 0.75, -0.055), 0.044, 0.009);

        dSilver = smin(dSilver, min(hTL1, hTL2), 0.072);
        dSilver = smin(dSilver, min(hTR1, hTR2), 0.072);
        dSilver = smin(dSilver, hBackSpur, 0.060);

        // Front delicate perimeter bio-tendrils hugging the bezel edges
        if (q.z > -0.08) {
          float ft1 = sdTaperedCap(q, vec3(-0.90, 0.34, 0.085), vec3(-0.72, 0.54, 0.092), 0.038, 0.018);
          float ft2 = sdTaperedCap(q, vec3(-0.56, 0.59, 0.086), vec3(-0.26, 0.535, 0.094), 0.034, 0.016);
          float ft3 = sdTaperedCap(q, vec3(0.26, 0.58, 0.088), vec3(0.68, 0.525, 0.090), 0.035, 0.018);
          float ft4 = sdTaperedCap(q, vec3(0.90, 0.32, 0.082), vec3(0.84, -0.06, 0.092), 0.033, 0.017);
          float ft5 = sdTaperedCap(q, vec3(-0.91, -0.18, 0.084), vec3(-0.82, -0.52, 0.090), 0.035, 0.018);
          float ft6 = sdTaperedCap(q, vec3(-0.52, -0.59, 0.086), vec3(-0.08, -0.545, 0.092), 0.030, 0.018);
          float ft7 = sdTaperedCap(q, vec3(0.22, -0.57, 0.085), vec3(0.76, -0.545, 0.090), 0.033, 0.017);
          float frontVines = min(min(min(ft1, ft2), min(ft3, ft4)), min(ft5, min(ft6, ft7)));
          dSilver = smin(dSilver, frontVines, 0.048);
        }

        // Back organic Voronoi / root-like molten silver webbing cage
        float dBatt = 1e5;
        float dWireR = 1e5;
        float dWireB = 1e5;

        if (q.z < 0.05) {
          // Battery housing cradle ring (matches lower-center back mockup)
          vec3 bp = q - vec3(0.05, -0.28, -0.105);
          float cradleOuter = sdRoundBox3D(bp, vec3(0.32, 0.24, 0.055), 0.09);
          float cradleCut = sdRoundBox3D(bp, vec3(0.255, 0.185, 0.15), 0.065);
          float cradle = smax(cradleOuter, -cradleCut, 0.022);
          dSilver = smin(dSilver, cradle, 0.048);

          // Left upper & middle branching silver web roots (every tip anchored end-to-end)
          float b1 = sdTaperedCap(q, vec3(-0.18, -0.10, -0.106), vec3(-0.44, 0.16, -0.118), 0.046, 0.036);
          float b2 = sdTaperedCap(q, vec3(-0.44, 0.16, -0.118), vec3(-0.91, 0.44, -0.094), 0.036, 0.042);
          float b3 = sdTaperedCap(q, vec3(-0.44, 0.16, -0.118), vec3(-0.46, 0.60, -0.094), 0.032, 0.038);
          float b4 = sdTaperedCap(q, vec3(-0.58, 0.25, -0.114), vec3(-0.92, 0.08, -0.092), 0.030, 0.036);
          float b5 = sdTaperedCap(q, vec3(-0.24, -0.18, -0.106), vec3(-0.58, 0.25, -0.114), 0.030, 0.028);
          float b6 = sdTaperedCap(q, vec3(-0.18, -0.44, -0.106), vec3(-0.56, -0.60, -0.094), 0.036, 0.042);

          // Central upper arches connecting directly into top rim & flanking branches
          float b7 = sdTaperedCap(q, vec3(-0.04, -0.05, -0.108), vec3(-0.12, 0.26, -0.120), 0.040, 0.032);
          float b8 = sdTaperedCap(q, vec3(-0.12, 0.26, -0.120), vec3(-0.02, 0.60, -0.094), 0.032, 0.038);
          float b9 = sdTaperedCap(q, vec3(-0.12, 0.26, -0.120), vec3(0.45, 0.19, -0.118), 0.028, 0.030);
          float b9b = sdTaperedCap(q, vec3(-0.12, 0.26, -0.120), vec3(-0.44, 0.16, -0.118), 0.026, 0.028);

          // Right upper & lower branching roots (every tip anchored end-to-end)
          float b10 = sdTaperedCap(q, vec3(0.22, -0.10, -0.106), vec3(0.45, 0.19, -0.118), 0.044, 0.036);
          float b11 = sdTaperedCap(q, vec3(0.45, 0.19, -0.118), vec3(0.92, 0.42, -0.094), 0.034, 0.042);
          float b12 = sdTaperedCap(q, vec3(0.45, 0.19, -0.118), vec3(0.32, 0.60, -0.094), 0.032, 0.038);
          float b13 = sdTaperedCap(q, vec3(0.56, -0.02, -0.114), vec3(0.92, 0.09, -0.092), 0.030, 0.036);
          float b14 = sdTaperedCap(q, vec3(0.32, -0.32, -0.108), vec3(0.62, -0.36, -0.116), 0.036, 0.032);
          float b15 = sdTaperedCap(q, vec3(0.62, -0.36, -0.116), vec3(0.92, -0.22, -0.092), 0.032, 0.038);
          float b16 = sdTaperedCap(q, vec3(0.62, -0.36, -0.116), vec3(0.68, -0.60, -0.094), 0.030, 0.036);
          float b17 = sdTaperedCap(q, vec3(0.28, -0.44, -0.106), vec3(0.44, -0.60, -0.094), 0.032, 0.036);
          float b18 = sdTaperedCap(q, vec3(0.45, 0.19, -0.118), vec3(0.56, -0.02, -0.114), 0.028, 0.028);
          float b19 = sdTaperedCap(q, vec3(0.56, -0.02, -0.114), vec3(0.62, -0.36, -0.116), 0.028, 0.028);

          float web = min(
            min(min(min(b1, b2), min(b3, b4)), min(min(b5, b6), min(b7, b8))),
            min(min(min(min(b9, b9b), b10), min(b11, b12)), min(min(b13, b14), min(min(b15, b16), min(min(b17, b18), b19))))
          );
          dSilver = smin(dSilver, web, 0.052);

          // Matte-black D-shaped / oval battery module with recessed switch cutout
          vec3 battMain = q - vec3(0.05, -0.28, -0.108);
          float battBody = sdRoundBox3D(battMain, vec3(0.26, 0.19, 0.068), 0.055);
          // Smoothly round the right half into a capsule curve
          float battCap = length(vec2(max(battMain.x - 0.06, 0.0), battMain.y)) - 0.185;
          battBody = max(battBody, max(battCap, abs(battMain.z) - 0.068));
          // Small recessed rectangular slide switch groove on right-center face
          float swGroove = sdRoundBox3D(battMain - vec3(0.08, 0.0, -0.062), vec3(0.048, 0.034, 0.022), 0.01);
          float swKnob = sdRoundBox3D(battMain - vec3(0.062, 0.0, -0.064), vec3(0.022, 0.024, 0.018), 0.006);
          dBatt = min(smax(battBody, -swGroove, 0.005), swKnob);

          // Twin red & black micro wires arching cleanly from battery all the way into left silver frame
          float wr1 = sdTaperedCap(q, vec3(-0.20, -0.24, -0.118), vec3(-0.56, -0.17, -0.106), 0.015, 0.015);
          float wr2 = sdTaperedCap(q, vec3(-0.56, -0.17, -0.106), vec3(-0.92, -0.10, -0.048), 0.015, 0.015);
          dWireR = smin(wr1, wr2, 0.028);

          float wb1 = sdTaperedCap(q, vec3(-0.20, -0.30, -0.118), vec3(-0.57, -0.245, -0.106), 0.015, 0.015);
          float wb2 = sdTaperedCap(q, vec3(-0.57, -0.245, -0.106), vec3(-0.92, -0.175, -0.048), 0.015, 0.015);
          dWireB = smin(wb1, wb2, 0.028);
        }

        // Top chrome jump ring & swivel lobster clasp hardware
        if (q.y > 0.72) {
          float jumpRing = sdTorusYZ(q - vec3(0.0, 0.85, 0.0), vec2(0.095, 0.020));
          float swivelBase = sdTaperedCap(q, vec3(0.0, 0.94, 0.0), vec3(0.0, 1.04, 0.0), 0.042, 0.036);
          float swivelCollar = sdRoundBox3D(q - vec3(0.0, 1.055, 0.0), vec3(0.056, 0.028, 0.042), 0.016);
          float claspBody = sdTorusXY(q - vec3(0.0, 1.18, 0.0), vec2(0.088, 0.022));
          float claspStem = sdTaperedCap(q, vec3(0.05, 1.08, 0.0), vec3(0.115, 1.19, 0.0), 0.020, 0.016);
          float topRing = sdTorusXY(vec3(q.x * 0.78, q.y - 1.33, q.z), vec2(0.086, 0.020));
          float hardware = min(min(jumpRing, min(swivelBase, swivelCollar)), min(claspBody, min(claspStem, topRing)));
          dSilver = min(dSilver, hardware);
        }

        // Inner glowing electric-blue LED rim channel
        float dLED = sdInnerLED(q);

        // Flat inner card / frosted acrylic core slab
        float dCard = sdRoundBox3D(q, vec3(0.84, 0.52, 0.028), 0.065);

        // Material selection
        vec2 res = vec2(dSilver, 1.0);
        if (dCard < res.x) res = vec2(dCard, 6.0);
        if (dLED < res.x) res = vec2(dLED, 5.0);
        if (dBatt < res.x) res = vec2(dBatt, 2.0);
        if (dWireR < res.x) res = vec2(dWireR, 3.0);
        if (dWireB < res.x) res = vec2(dWireB, 4.0);
        return res;
      }

      vec3 calcNormal(vec3 p) {
        vec2 e = vec2(0.0022, -0.0022);
        return normalize(
          e.xyy * mapScene(p + e.xyy).x +
          e.yyx * mapScene(p + e.yyx).x +
          e.yxy * mapScene(p + e.yxy).x +
          e.xxx * mapScene(p + e.xxx).x
        );
      }

      // High-contrast studio HDRI-like environment map for authentic liquid mercury chrome
      vec3 sampleEnv(vec3 R, float lightSweep) {
        // Deep velvet-black negative fill creates realistic silver/chrome separation
        vec3 col = vec3(0.015, 0.018, 0.024);

        // Crisp overhead silver-white studio softbox ribbon
        float stripCoord = R.y * 0.88 + R.x * 0.34 + lightSweep * 0.35;
        float topBox = smoothstep(0.30, 0.78, R.y) * smoothstep(0.38, 0.03, abs(R.x * 0.65 - 0.10 - lightSweep * 0.4));
        col += vec3(1.0, 1.0, 1.02) * topBox * 2.55;

        // Sharp silver horizon reflection bands + crisp dark separation between bands
        float band1 = exp(-pow((stripCoord - 0.24) * 11.0, 2.0));
        float band2 = exp(-pow((R.y + 0.22 + R.x * 0.12) * 12.5, 2.0));
        float darkBand = 1.0 - 0.85 * exp(-pow((R.y + 0.04) * 14.0, 2.0));
        col += vec3(0.90, 0.93, 0.98) * band1 * 1.15;
        col += vec3(0.68, 0.76, 0.88) * band2 * 0.72;
        col *= darkBand;

        // Crisp side studio strip lights (neutral silver-white with faint ice tint)
        float leftStrip = exp(-pow((R.x + 0.88) * 6.5, 2.0)) * smoothstep(-0.6, 0.75, R.y);
        float rightStrip = exp(-pow((R.x - 0.88) * 6.5, 2.0)) * smoothstep(-0.5, 0.82, R.y);
        col += vec3(0.84, 0.92, 1.0) * leftStrip * 1.45;
        col += vec3(0.92, 0.95, 1.0) * rightStrip * 1.35;

        // Subtle warm-ivory pinpoint specular highlight (wingtip cue echo)
        vec3 warmDir = normalize(vec3(0.68, 0.62, 0.42));
        float warmSpec = pow(max(dot(R, warmDir), 0.0), 48.0);
        col += vec3(1.0, 0.94, 0.82) * warmSpec * 0.95;

        // Restrained cool electric-blue bounce strictly from below
        float lowGlow = smoothstep(-0.28, -0.92, R.y);
        col += vec3(0.14, 0.36, 0.85) * lowGlow * 0.55;

        return col;
      }

      // 2D projection helper for emissive horn-tip wingtip streaks
      vec2 projectWorld(vec3 wp, vec3 ro, vec3 fwd, vec3 right, vec3 up, float fovScale) {
        vec3 rel = wp - ro;
        float z = max(dot(rel, fwd), 0.05);
        return vec2(dot(rel, right), dot(rel, up)) / (z * fovScale);
      }

      float streakSegment(vec2 p, vec2 a, vec2 b, float width) {
        vec2 pa = p - a;
        vec2 ba = b - a;
        float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
        float d = length(pa - ba * h);
        float fade = (1.0 - h) * (1.0 - h);
        return exp(-d / width) * fade;
      }

      void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
        float fovScale = 0.78;

        // Build smooth orbiting camera centered comfortably below top UI pill
        vec3 roLocal = vec3(0.0, 0.0, uZoom);
        mat2 rx = rot2(uPitch);
        mat2 ry = rot2(uYaw);

        roLocal.yz = rx * roLocal.yz;
        roLocal.xz = ry * roLocal.xz;
        vec3 ro = roLocal + vec3(0.0, 0.28, 0.0);

        vec3 target = vec3(0.0, 0.28, 0.0);
        vec3 fwd = normalize(target - ro);
        vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
        vec3 up = cross(right, fwd);
        vec3 rd = normalize(fwd + (uv.x * right + uv.y * up) * fovScale);

        // Reveal progression curves (direct entry, lighting ignition)
        float chromeRev = smoothstep(0.0, 0.58, uReveal);
        float ledRev = smoothstep(0.10, 0.72, uReveal);
        float sweepPhase = (1.0 - smoothstep(0.28, 1.0, uReveal)) * 2.2 - 0.25;
        float breathe = uReduced > 0.5 ? 1.0 : (0.94 + 0.06 * sin(uTime * 1.45));
        float ledPower = ledRev * breathe * (1.0 + uFlashlight * 0.22);

        // Soft atmospheric volumetric haze behind focal silver badge
        float hazeDist = length((uv - vec2(0.0, -0.05)) * vec2(0.88, 1.12));
        vec3 col = vec3(0.0);
        float bgHaze = exp(-hazeDist * hazeDist * 3.4) * chromeRev;
        float bgCore = exp(-hazeDist * hazeDist * 10.5) * ledPower;
        col += vec3(0.04, 0.11, 0.28) * bgHaze * 0.44;
        col += vec3(0.12, 0.40, 0.92) * bgCore * 0.28;
        float alpha = clamp(bgHaze * 0.36 + bgCore * 0.24, 0.0, 1.0);

        // Fast ray-sphere bounding check around badge + clasp
        vec3 bs = ro - vec3(0.0, 0.24, 0.0);
        float bProj = dot(bs, rd);
        float bRad = 2.02;
        float bDisc = bProj * bProj - (dot(bs, bs) - bRad * bRad);

        float t = 0.0;
        vec2 hit = vec2(1e5, 0.0);
        float glowAcc = 0.0;
        float tipAcc = 0.0;
        bool didHit = false;

        if (bDisc > 0.0) {
          float sq = sqrt(bDisc);
          t = max(0.0, -bProj - sq);
          float tMax = -bProj + sq;

          for (int i = 0; i < 84; i++) {
            vec3 pos = ro + rd * t;
            vec2 res = mapScene(pos);

            // Accumulate volumetric electric-blue inner LED scatter
            float dLed = sdInnerLED(pos - vec3(0.0, -0.06, 0.0));
            glowAcc += (0.0020 / (0.024 + dLed * dLed * 6.0));

            // Delicate icy glint aura around the two horn wingtips
            float dTipL = length(pos - vec3(-1.14, 0.81, -0.025));
            float dTipR = length(pos - vec3(1.24, 0.58, -0.030));
            tipAcc += 0.0010 / (0.016 + min(dTipL, dTipR) * min(dTipL, dTipR) * 20.0);

            if (res.x < 0.0022) {
              hit = res;
              didHit = true;
              break;
            }
            if (t > tMax) break;
            t += max(res.x * 0.78, 0.004);
          }
        }

        if (didHit) {
          vec3 p = ro + rd * t;
          vec3 n = calcNormal(p);
          vec3 v = -rd;
          vec3 R = reflect(-v, n);
          float ndv = clamp(dot(n, v), 0.0, 1.0);
          float fresnel = pow(1.0 - ndv, 4.0);

          // Primary studio key light + interactive flashlight inspection light
          vec3 keyDir = normalize(vec3(0.38, 0.74, 0.56));
          vec3 rimDir = normalize(vec3(-0.62, 0.25, -0.74));
          vec3 ptrPos = ro + (uPointer.x * right * 1.45 + uPointer.y * up * 1.25) * uZoom * 0.36;
          vec3 ptrDir = normalize(ptrPos - p);

          float diffKey = max(dot(n, keyDir), 0.0);
          float diffRim = max(dot(n, rimDir), 0.0);
          float diffPtr = max(dot(n, ptrDir), 0.0) * uFlashlight * uPointerActive;

          // Distance-based blue LED bounce lighting tightened to the inner channel & undersides
          vec3 qLocal = p - vec3(0.0, -0.06, 0.0);
          float ledDist = max(sdInnerLED(qLocal), 0.0);
          float ledBounce = exp(-ledDist * 7.6) * ledPower;
          vec3 ledColor = mix(vec3(0.10, 0.52, 1.0), vec3(0.82, 0.96, 1.0), exp(-ledDist * 16.0));

          float mat = hit.y;
          vec3 surfCol = vec3(0.0);

          if (mat < 1.5) {
            // Sculpted Liquid Silver Chrome (true neutral mercury finish + deep contrast)
            vec3 baseMetal = mix(vec3(0.92, 0.94, 0.97), vec3(0.32, 0.36, 0.42), uDarkMetal);
            vec3 env = sampleEnv(R, sweepPhase);

            float specKey = pow(max(dot(R, keyDir), 0.0), 64.0);
            float specRim = pow(max(dot(R, rimDir), 0.0), 32.0);
            float specPtr = pow(max(dot(R, ptrDir), 0.0), 58.0) * uFlashlight * uPointerActive;

            // Molten micro-cavity ambient occlusion for deep organic creases
            float ao = clamp(0.54 + 0.46 * mapScene(p + n * 0.08).x / 0.08, 0.24, 1.0);

            surfCol = baseMetal * env * ao * (0.90 + fresnel * 0.45);
            surfCol += vec3(1.0, 1.0, 1.0) * specKey * 0.88;
            surfCol += vec3(0.68, 0.86, 1.0) * specRim * 0.42;
            surfCol += vec3(0.94, 0.98, 1.0) * specPtr * 1.45;
            // Tight inner electric-blue reflection only on inner bevels & branch undersides
            surfCol += ledColor * ledBounce * (0.85 + fresnel * 0.45);

            // Crisp metallic edge rim gleam
            float edgeSheen = pow(1.0 - ndv, 3.6) * (0.20 + 0.28 * ledPower);
            surfCol += vec3(0.76, 0.88, 1.0) * edgeSheen * 0.42;
            surfCol *= mix(0.28, 1.0, chromeRev);

          } else if (mat < 2.5) {
            // Matte-black polymer battery pack + embossed switch cap
            vec3 baseMatte = vec3(0.050, 0.055, 0.065);
            float specSoft = pow(max(dot(R, keyDir), 0.0), 14.0);
            float specPtr = pow(max(dot(R, ptrDir), 0.0), 18.0) * uFlashlight * uPointerActive;
            float ridge = smoothstep(0.0, 0.02, abs(qLocal.x + 0.08) - 0.01) * 0.02;
            surfCol = baseMatte * (0.42 + 0.85 * diffKey + 0.4 * diffRim + diffPtr * 1.25);
            surfCol += vec3(0.18, 0.22, 0.28) * (specSoft * 0.25 + specPtr * 0.42 + fresnel * 0.22 + ridge);
            surfCol += ledColor * ledBounce * 0.40;
            surfCol *= mix(0.2, 1.0, chromeRev);

          } else if (mat < 3.5) {
            // Red positive PVC micro wire
            vec3 redCol = vec3(0.78, 0.09, 0.11);
            float specW = pow(max(dot(R, keyDir), 0.0), 34.0);
            float specP = pow(max(dot(R, ptrDir), 0.0), 36.0) * uFlashlight * uPointerActive;
            surfCol = redCol * (0.36 + 0.72 * diffKey + 0.4 * diffRim + diffPtr * 1.15);
            surfCol += vec3(1.0, 0.78, 0.76) * (specW * 0.45 + specP * 0.5);
            surfCol += ledColor * ledBounce * 0.22;

          } else if (mat < 4.5) {
            // Black negative PVC micro wire
            vec3 blkCol = vec3(0.04, 0.045, 0.055);
            float specW = pow(max(dot(R, keyDir), 0.0), 32.0);
            float specP = pow(max(dot(R, ptrDir), 0.0), 36.0) * uFlashlight * uPointerActive;
            surfCol = blkCol * (0.4 + 0.8 * diffKey + diffPtr) + vec3(0.68, 0.82, 0.98) * (specW * 0.34 + specP * 0.45 + fresnel * 0.24);
            surfCol += ledColor * ledBounce * 0.24;

          } else if (mat < 5.5) {
            // Recessed electric-blue glowing LED rim diffuser
            float beadWave = 0.88 + 0.12 * sin(qLocal.x * 16.0) * cos(qLocal.y * 16.0);
            surfCol = mix(vec3(0.16, 0.62, 1.0), vec3(0.92, 0.98, 1.0), 0.48 + 0.42 * beadWave) * (1.75 * ledPower * beadWave);

          } else {
            // Inner ID card (front) & frosted polycarbonate backing (back)
            vec2 cardUv = vec2(qLocal.x / 1.68 + 0.5, 0.5 - qLocal.y / 1.04);
            vec3 glassEnv = sampleEnv(R, sweepPhase);

            if (n.z >= 0.0) {
              // Front crisp Shyllows access pass beneath glossy glass cover
              vec3 tex = texture2D(uCardTex, clamp(cardUv, 0.0, 1.0)).rgb;
              float edgeDist = min(min(cardUv.x, 1.0 - cardUv.x), min(cardUv.y, 1.0 - cardUv.y));
              float edgeGlow = exp(-edgeDist * 13.0) * ledPower;
              surfCol = tex * (0.40 + 0.38 * diffKey + 0.24 * diffRim + diffPtr * 0.68);
              surfCol += vec3(0.22, 0.68, 1.0) * edgeGlow * 1.05;
              surfCol += glassEnv * (0.07 + fresnel * 0.56);
              surfCol *= mix(0.22, 1.0, chromeRev);
            } else {
              // Back milky frosted polycarbonate cavity with molded L-corner retention ribs
              vec2 absQ = abs(qLocal.xy);
              float edgeD = min(0.84 - absQ.x, 0.52 - absQ.y);
              float innerBlue = exp(-max(edgeD, 0.0) * 6.8) * ledPower;

              float cornerX = smoothstep(0.015, 0.0, abs(absQ.x - 0.66)) * step(0.32, absQ.y) * step(absQ.y, 0.42);
              float cornerY = smoothstep(0.015, 0.0, abs(absQ.y - 0.40)) * step(0.56, absQ.x) * step(absQ.x, 0.67);
              float rib = max(cornerX, cornerY) * 0.24;

              float battShadow = 1.0 - 0.44 * exp(-length((qLocal.xy - vec2(0.05, -0.28)) * vec2(2.6, 3.2)));

              vec3 frostBase = vec3(0.46, 0.54, 0.64) * battShadow;
              surfCol = frostBase * (0.36 + 0.40 * diffKey + 0.26 * diffRim + diffPtr * 0.62 + rib);
              surfCol += vec3(0.18, 0.64, 1.0) * innerBlue * 1.25;
              surfCol += glassEnv * (0.07 + fresnel * 0.46);
              surfCol *= mix(0.22, 1.0, chromeRev);
            }
          }

          col = surfCol;
          alpha = 1.0;
        }

        // Add subtle volumetric electric-blue inner LED halo spill
        vec3 ledBloomCol = vec3(0.18, 0.62, 1.0) * (glowAcc * 0.23 * ledPower);
        col += ledBloomCol;
        alpha = clamp(alpha + length(ledBloomCol) * 0.72, 0.0, 1.0);

        // Add horn wingtip glints & twin emissive motion streaks (inspired by lighting cue)
        float tPulse = uReduced > 0.5 ? 1.0 : (0.86 + 0.14 * sin(uTime * 2.1));
        vec2 pTipL = projectWorld(vec3(-1.14, 0.81, -0.025), ro, fwd, right, up, fovScale);
        vec2 pTipR = projectWorld(vec3(1.24, 0.58, -0.030), ro, fwd, right, up, fovScale);

        vec2 tailL = pTipL + normalize(vec2(-0.84, -0.54)) * (0.48 * uTrailIntensity);
        vec2 tailR = pTipR + normalize(vec2(0.86, -0.51)) * (0.50 * uTrailIntensity);

        float stL = streakSegment(uv, pTipL, tailL, 0.0032) * 0.92 * ledPower * uTrailIntensity * tPulse;
        float stR = streakSegment(uv, pTipR, tailR, 0.0032) * 0.92 * ledPower * uTrailIntensity * tPulse;

        float stLHaze = streakSegment(uv, pTipL, tailL + vec2(-0.10, -0.06), 0.036) * 0.18 * ledPower * uTrailIntensity;
        float stRHaze = streakSegment(uv, pTipR, tailR + vec2(0.10, -0.05), 0.036) * 0.18 * ledPower * uTrailIntensity;

        float glareL = exp(-length(uv - pTipL) * 26.0) * 0.62 * ledPower * tPulse;
        float glareR = exp(-length(uv - pTipR) * 26.0) * 0.62 * ledPower * tPulse;

        vec3 streakCol = vec3(0.92, 0.96, 1.0) * (stL + stR)
          + vec3(0.28, 0.52, 1.0) * (stLHaze + stRHaze)
          + vec3(1.0, 0.99, 0.96) * (glareL + glareR)
          + vec3(0.45, 0.78, 1.0) * (tipAcc * 0.24 * ledPower);

        col += streakCol;
        alpha = clamp(alpha + length(streakCol) * 0.68, 0.0, 1.0);

        // ACES-inspired soft highlight rolloff for ultra-clean liquid chrome sheen
        col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
        col = pow(clamp(col, 0.0, 1.0), vec3(0.92));

        gl_FragColor = vec4(col, alpha);
      }
    `;

    try {
      const vs = this.compileShader(gl.VERTEX_SHADER, vertSrc);
      const fs = this.compileShader(gl.FRAGMENT_SHADER, fragSrc);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || 'Program link failed');
      }
      this.program = prog;
      gl.useProgram(prog);

      const quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const locPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(locPos);
      gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

      // Upload procedural Shyllows card texture
      const cardCanvas = this.createCardTextureCanvas();
      this.cardTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.cardTexture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cardCanvas);

      [
        'uRes',
        'uTime',
        'uYaw',
        'uPitch',
        'uZoom',
        'uReveal',
        'uFlashlight',
        'uPointer',
        'uPointerActive',
        'uDarkMetal',
        'uTrailIntensity',
        'uReduced',
        'uCardTex',
      ].forEach((name) => {
        this.uniforms[name] = gl.getUniformLocation(prog, name);
      });

      gl.uniform1i(this.uniforms.uCardTex, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      return true;
    } catch (err) {
      this.onFallback(err && err.message ? err.message : 'WebGL shader error');
      return false;
    }
  }

  bindEvents() {
    const surface = this.canvas.parentElement || this.canvas;

    surface.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      this.isDragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.velYaw = 0;
      this.velPitch = 0;
      try {
        surface.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event errors
      }
    });

    window.addEventListener(
      'pointermove',
      (e) => {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          this.pointerNormX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          this.pointerNormY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
          this.pointerActive = 1.0;
        }

        if (!this.isDragging) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;

        this.velYaw = dx * 0.0085;
        this.velPitch = dy * 0.0068;
        this.targetYaw += this.velYaw;
        this.targetPitch = this.clamp(this.targetPitch + this.velPitch, -0.78, 0.78);
        this.syncViewLabel();
      },
      { passive: true }
    );

    const endDrag = () => {
      this.isDragging = false;
    };
    window.addEventListener('pointerup', endDrag, { passive: true });
    window.addEventListener('pointercancel', endDrag, { passive: true });

    surface.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) < 1) return;
        e.preventDefault();
        this.targetZoom = this.clamp(this.targetZoom + e.deltaY * 0.0022, 2.55, 5.1);
      },
      { passive: false }
    );

    window.addEventListener('resize', () => this.resize(), { passive: true });
  }

  clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  syncViewLabel() {
    const wrapped = (((this.targetYaw % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const absY = Math.abs(wrapped);
    if (absY < 0.45) this.onViewChange('front');
    else if (absY > 2.65) this.onViewChange('back');
    else this.onViewChange('edge');
  }

  setView(view) {
    if (view === 'front') {
      this.targetYaw = 0.06;
      this.targetPitch = 0.04;
      this.targetZoom = 4.25;
    } else if (view === 'back') {
      this.targetYaw = Math.PI - 0.08;
      this.targetPitch = 0.04;
      this.targetZoom = 4.25;
    } else if (view === 'edge') {
      this.targetYaw = 0.88;
      this.targetPitch = 0.22;
      this.targetZoom = 4.15;
    }
    this.velYaw = 0;
    this.velPitch = 0;
    this.onViewChange(view);
  }

  nudgeOrbit(dyaw, dpitch = 0) {
    this.targetYaw += dyaw;
    this.targetPitch = this.clamp(this.targetPitch + dpitch, -0.78, 0.78);
    this.syncViewLabel();
  }

  setFinish(finish) {
    this.finish = finish === 'obsidian' ? 'obsidian' : 'chrome';
  }

  setFlashlight(active) {
    this.flashlight = Boolean(active);
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    if (this.reducedMotion) this.reveal = 1.0;
  }

  replayLightingCue() {
    if (this.reducedMotion) {
      this.reveal = 1.0;
      return;
    }
    this.reveal = 0.0;
    this.revealStart = performance.now();
  }

  resize() {
    if (!this.gl || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    // Adaptive pixel ratio capped at 1.25 for crisp SDF chrome without straining GPUs
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.width = Math.max(2, Math.round(rect.width * dpr));
    this.height = Math.max(2, Math.round(rect.height * dpr));
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.gl.viewport(0, 0, this.width, this.height);
  }

  render() {
    const gl = this.gl;
    if (!gl || !this.program) return;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);

    gl.uniform2f(this.uniforms.uRes, this.width, this.height);
    gl.uniform1f(this.uniforms.uTime, this.time);
    gl.uniform1f(this.uniforms.uYaw, this.yaw);
    gl.uniform1f(this.uniforms.uPitch, this.pitch);
    gl.uniform1f(this.uniforms.uZoom, this.zoom);
    gl.uniform1f(this.uniforms.uReveal, this.reveal);
    gl.uniform1f(this.uniforms.uFlashlight, this.flashlight ? 1.0 : 0.0);
    gl.uniform2f(this.uniforms.uPointer, this.pointerNormX, this.pointerNormY);
    gl.uniform1f(this.uniforms.uPointerActive, this.pointerActive);
    gl.uniform1f(this.uniforms.uDarkMetal, this.finish === 'obsidian' ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uTrailIntensity, this.trailIntensity);
    gl.uniform1f(this.uniforms.uReduced, this.reducedMotion ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  tick() {
    if (this.isDisposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameAt) * 0.001);
    this.lastFrameAt = now;

    if (!this.reducedMotion) {
      this.time += dt;
      if (this.reveal < 1.0) {
        this.reveal = Math.min(1.0, (now - this.revealStart) / 1450);
      }
      if (!this.isDragging) {
        this.targetYaw += this.velYaw;
        this.targetPitch = this.clamp(this.targetPitch + this.velPitch, -0.78, 0.78);
        this.velYaw *= 0.9;
        this.velPitch *= 0.9;
        // Very gentle living micro-sway so silver reflections breathe naturally
        this.targetYaw += Math.sin(this.time * 0.55) * 0.00055;
      }
    }

    const damping = this.reducedMotion ? 0.35 : 0.13;
    this.yaw += (this.targetYaw - this.yaw) * damping;
    this.pitch += (this.targetPitch - this.pitch) * damping;
    this.zoom += (this.targetZoom - this.zoom) * damping;

    this.render();
    this.rafId = window.requestAnimationFrame(() => this.tick());
  }

  start() {
    if (this.rafId === null && this.gl && !this.isDisposed) {
      this.rafId = window.requestAnimationFrame(() => this.tick());
    }
  }
};
