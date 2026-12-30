/**
 * Shyllows WebGL Sculpted 3D Badge Holder Renderer
 *
 * Renders the organic molten-silver bio-frame ID badge holder using a real-time
 * smooth-union (smin) SDF raymarcher in WebGL (GLSL ES 1.00 compatible across
 * WebGL 2.0 and WebGL 1.0).
 *
 * Features:
 *   - Toggleable blue perimeter LED backlight (uBacklight) on the exact same
 *     geometry & orbit state, softening horn edge streaks when Off
 *   - Natural horizontal (yaw) drag orbit while preserving vertical (pitch)
 *   - Clamped/re-sculpted molten corner horns (no stretched spikes)
 *   - Sharpened, sRGB-decoded, ACES tone-mapped smoked-titanium front pass
 *   - Mipmapped + anisotropic texture filtering (when supported)
 *   - Front/Edge/Back presets, Finish toggle, Lighting cue, and WebGL fallback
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
    this.flashlight = Boolean(options.flashlight);

    // Toggleable blue perimeter LED backlight (1 = On, 0 = Off)
    this.backlightOn = options.backlightOn !== false;
    this.backlightLevel = this.backlightOn ? 1.0 : 0.0;

    // Lighting progression / reveal state (0 -> 1 on load or replay)
    this.reveal = this.reducedMotion ? 1.0 : 0.86;
    this.revealStart = performance.now();
    // Submerged entry camera handoff (1 = deeper/pulled back, 0 = settled hero framing)
    this.submerge = this.reducedMotion ? 0.0 : 1.0;
    this.submergeTarget = this.submerge;
    // Smooth entry opacity so Bio-Frame stays hidden beneath diveProgress < 0.35
    this.entryOpacity = this.reducedMotion ? 1.0 : 0.0;
    this.entryOpacityTarget = this.entryOpacity;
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
   * Builds a rich, high-contrast smoked-titanium Shyllows access pass texture.
   * Deep midtones + crisp white/silver inks prevent washed-out glare under glass.
   * Uses brand-only typography (no personal ID photos or private PII).
   */
  createCardTextureCanvas() {
    const cw = 1024;
    const ch = 640;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');

    // Deep brushed slate-titanium substrate (prevents chalky blowout under specular glass)
    const base = ctx.createLinearGradient(0, 0, cw, ch);
    base.addColorStop(0, '#141a24');
    base.addColorStop(0.28, '#232c3a');
    base.addColorStop(0.52, '#18202c');
    base.addColorStop(0.78, '#283242');
    base.addColorStop(1, '#10151e');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, cw, ch);

    // Fine brushed horizontal grain for physical anodized texture
    for (let y = 0; y < ch; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.075)';
      ctx.fillRect(0, y, cw, 1);
    }

    // Restrained diagonal satin specular sheen
    const sheen = ctx.createLinearGradient(140, 0, 860, ch);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.045)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.095)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.035)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle dark recessed outer border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, cw - 52, ch - 52);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, cw - 60, ch - 60);

    // Top-left dark obsidian brand plate
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(68, 56, 286, 62);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2;
    ctx.strokeRect(68, 56, 286, 62);

    // Crisp white crest emblem
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(108, 87, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(96, 88);
    ctx.bezierCurveTo(101, 79, 106, 79, 108, 88);
    ctx.bezierCurveTo(110, 96, 115, 96, 120, 87);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('SHYLLOWS', 142, 88);

    // Top-right crisp high-contrast barcode strip
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(684, 56, 272, 66);
    ctx.fillStyle = '#f1f5f9';
    const bxStart = 700;
    const bxWidths = [3, 1, 2, 4, 1, 3, 2, 1, 3, 2, 1, 4, 2, 1, 2, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 3, 2, 3];
    let bx = bxStart;
    bxWidths.forEach((w, idx) => {
      if (idx % 2 === 0) ctx.fillRect(bx, 66, w * 2.95, 46);
      bx += w * 2.95 + 3.1;
    });
    ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(241, 245, 249, 0.86)';
    ctx.fillText('SHY-01 // 2026', bxStart + 2, 146);

    // Left optical bay plate
    const chipX = 70;
    const chipY = 176;
    const chipW = 200;
    const chipH = 256;
    const chipGrad = ctx.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
    chipGrad.addColorStop(0, '#070a10');
    chipGrad.addColorStop(0.55, '#0f1622');
    chipGrad.addColorStop(1, '#06080d');
    ctx.fillStyle = chipGrad;
    ctx.fillRect(chipX, chipY, chipW, chipH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(chipX, chipY, chipW, chipH);

    // Crisp monochrome wave crest inside left bay
    ctx.save();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 4; i += 1) {
      const yy = chipY + 86 + i * 24;
      ctx.beginPath();
      ctx.moveTo(chipX + 34, yy);
      ctx.bezierCurveTo(chipX + 74, yy - 16, chipX + 126, yy + 16, chipX + 166, yy);
      ctx.globalAlpha = 0.95 - i * 0.2;
      ctx.stroke();
    }
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EDITION 01', chipX + chipW / 2, chipY + chipH - 30);
    ctx.restore();

    // Right column ultra-sharp white/silver typography
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 48px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('BIO-FRAME', 314, 212);
    ctx.font = '400 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.84)';
    ctx.fillText('ID BADGE HOLDER', 314, 260);

    // Subtle divider hairline
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(314, 292, 636, 2);

    const rows = [
      ['FINISH', 'ELECTROFORMED SILVER'],
      ['CORE', 'EDGE-LIT LED CHANNEL'],
      ['WINDOW', 'FROSTED POLYCARBONATE'],
      ['FORMAT', 'CR80 LANDSCAPE · 86 × 54'],
    ];
    let ry = 328;
    rows.forEach(([k, v]) => {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
      ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(k, 314, ry);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(v, 444, ry);
      ry += 34;
    });

    // Bottom dark metallic nameplate band
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(68, 492, cw - 136, 56);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(68, 492, cw - 136, 56);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ABYSSAL ARCHIVE · LIQUID METAL HARDWARE', cw / 2, 521);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.62)';
    ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('REAR WEB CAGE · SNAP-LOCK BATTERY CAPSULE · DUAL WIRE FEED', cw / 2, 580);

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
      gl =
        this.canvas.getContext('webgl2', opts) ||
        this.canvas.getContext('webgl', opts) ||
        this.canvas.getContext('experimental-webgl', opts);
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
      uniform float uBacklight;
      uniform float uFlashlight;
      uniform vec2 uPointer;
      uniform float uPointerActive;
      uniform float uDarkMetal;
      uniform float uTrailIntensity;
      uniform float uReduced;
      uniform float uSubmerge;
      uniform float uEntryOpacity;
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

      // Smooth organic molten metal modulation (tightly bounded so corners never stretch)
      float moltenNoise(vec3 p) {
        float n = sin(p.x * 9.5 + p.y * 5.2) * cos(p.y * 10.4 - p.z * 7.8) * 0.55;
        n += sin(p.x * 19.0 - p.z * 14.0 + 1.4) * sin(p.y * 17.5 + p.x * 6.0) * 0.28;
        n += cos(p.y * 29.0 + p.x * 11.0 - p.z * 9.0) * 0.14;
        return clamp(n, -1.0, 1.0);
      }

      mat2 rot2(float a) {
        float c = cos(a), s = sin(a);
        return mat2(c, -s, s, c);
      }

      // Inner electric-blue LED channel distance
      float sdInnerLED(vec3 p) {
        float d2 = abs(sdRoundBox2D(p.xy, vec2(0.842, 0.522), 0.075));
        return length(vec2(d2, p.z)) - 0.024;
      }

      // ---------- Complete Physical Badge Holder SDF ----------
      // 1 = molten silver chrome, 2 = matte black battery pack,
      // 3 = red wire, 4 = black wire, 5 = inner LED diffuser channel, 6 = card/acrylic slab
      vec2 mapScene(vec3 p) {
        vec3 q = p - vec3(0.0, -0.06, 0.0);

        float disp = clamp(moltenNoise(q) * 0.014, -0.015, 0.015);

        // 1. Molten outer rectangular frame ring
        float rimDist2 = abs(sdRoundBox2D(q.xy, vec2(0.915, 0.595), 0.105));
        float frameTube = length(vec2(rimDist2, q.z * 0.86)) - (0.095 + disp);

        // Subtle clamped sculptural swell at the corners
        float cornerGlow = smoothstep(0.55, 1.02, length(q.xy * vec2(0.9, 1.15)));
        frameTube -= clamp(cornerGlow, 0.0, 1.0) * 0.008;

        float dSilver = frameTube;

        // Top arched lanyard bail with oblong slot cutout
        vec3 bailP = q - vec3(0.0, 0.72, 0.0);
        float bailOuter = sdRoundBox3D(bailP, vec3(0.29, 0.175, 0.070), 0.115) + clamp(moltenNoise(bailP * 1.4) * 0.009, -0.01, 0.01);
        dSilver = smin(dSilver, bailOuter, 0.062);
        float bailHole = sdRoundBox3D(bailP - vec3(0.0, 0.015, 0.0), vec3(0.165, 0.056, 0.28), 0.048);
        dSilver = smax(dSilver, -bailHole, 0.020);

        // Re-sculpted & clamped corner crests (hug bezel silhouette organically — zero stretched spikes)
        float hTL1 = sdTaperedCap(q, vec3(-0.83, 0.56, 0.042), vec3(-0.95, 0.65, 0.024), 0.068, 0.044);
        float hTL2 = sdTaperedCap(q, vec3(-0.95, 0.65, 0.024), vec3(-1.02, 0.72, 0.006), 0.044, 0.020);

        float hTR1 = sdTaperedCap(q, vec3(0.84, 0.56, 0.028), vec3(0.96, 0.63, 0.012), 0.064, 0.040);
        float hTR2 = sdTaperedCap(q, vec3(0.96, 0.63, 0.012), vec3(1.05, 0.61, -0.004), 0.040, 0.019);

        float hBackSpur = sdTaperedCap(q, vec3(0.48, 0.58, -0.032), vec3(0.58, 0.67, -0.042), 0.042, 0.020);

        dSilver = smin(dSilver, min(hTL1, hTL2), 0.066);
        dSilver = smin(dSilver, min(hTR1, hTR2), 0.066);
        dSilver = smin(dSilver, hBackSpur, 0.056);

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
          vec3 bp = q - vec3(0.05, -0.28, -0.105);
          float cradleOuter = sdRoundBox3D(bp, vec3(0.32, 0.24, 0.055), 0.09);
          float cradleCut = sdRoundBox3D(bp, vec3(0.255, 0.185, 0.15), 0.065);
          float cradle = smax(cradleOuter, -cradleCut, 0.022);
          dSilver = smin(dSilver, cradle, 0.048);

          float b1 = sdTaperedCap(q, vec3(-0.18, -0.10, -0.106), vec3(-0.44, 0.16, -0.118), 0.046, 0.036);
          float b2 = sdTaperedCap(q, vec3(-0.44, 0.16, -0.118), vec3(-0.91, 0.44, -0.094), 0.036, 0.042);
          float b3 = sdTaperedCap(q, vec3(-0.44, 0.16, -0.118), vec3(-0.46, 0.60, -0.094), 0.032, 0.038);
          float b4 = sdTaperedCap(q, vec3(-0.58, 0.25, -0.114), vec3(-0.92, 0.08, -0.092), 0.030, 0.036);
          float b5 = sdTaperedCap(q, vec3(-0.24, -0.18, -0.106), vec3(-0.58, 0.25, -0.114), 0.030, 0.028);
          float b6 = sdTaperedCap(q, vec3(-0.18, -0.44, -0.106), vec3(-0.56, -0.60, -0.094), 0.036, 0.042);

          float b7 = sdTaperedCap(q, vec3(-0.04, -0.05, -0.108), vec3(-0.12, 0.26, -0.120), 0.040, 0.032);
          float b8 = sdTaperedCap(q, vec3(-0.12, 0.26, -0.120), vec3(-0.02, 0.60, -0.094), 0.032, 0.038);
          float b9 = sdTaperedCap(q, vec3(-0.12, 0.26, -0.120), vec3(0.45, 0.19, -0.118), 0.028, 0.030);
          float b9b = sdTaperedCap(q, vec3(-0.12, 0.26, -0.120), vec3(-0.44, 0.16, -0.118), 0.026, 0.028);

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

          // Matte-black battery module with recessed switch cutout
          vec3 battMain = q - vec3(0.05, -0.28, -0.108);
          float battBody = sdRoundBox3D(battMain, vec3(0.26, 0.19, 0.068), 0.055);
          float battCap = length(vec2(max(battMain.x - 0.06, 0.0), battMain.y)) - 0.185;
          battBody = max(battBody, max(battCap, abs(battMain.z) - 0.068));
          float swGroove = sdRoundBox3D(battMain - vec3(0.08, 0.0, -0.062), vec3(0.048, 0.034, 0.022), 0.01);
          float swKnob = sdRoundBox3D(battMain - vec3(0.062, 0.0, -0.064), vec3(0.022, 0.024, 0.018), 0.006);
          dBatt = min(smax(battBody, -swGroove, 0.005), swKnob);

          // Twin red & black micro wires arching cleanly into left silver frame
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

        float dLED = sdInnerLED(q);
        float dCard = sdRoundBox3D(q, vec3(0.84, 0.52, 0.028), 0.065);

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
        vec3 col = vec3(0.014, 0.016, 0.020);

        // Crisp overhead silver-white studio softbox ribbon
        float stripCoord = R.y * 0.88 + R.x * 0.34 + lightSweep * 0.35;
        float topBox = smoothstep(0.30, 0.78, R.y) * smoothstep(0.38, 0.03, abs(R.x * 0.65 - 0.10 - lightSweep * 0.4));
        col += vec3(1.0, 1.0, 1.0) * topBox * 2.45;

        // Sharp horizon chrome reflection bands + velvet negative fill band
        float band1 = exp(-pow((stripCoord - 0.24) * 11.0, 2.0));
        float band2 = exp(-pow((R.y + 0.22 + R.x * 0.12) * 12.5, 2.0));
        float darkBand = 1.0 - 0.84 * exp(-pow((R.y + 0.04) * 14.0, 2.0));
        col += vec3(0.88, 0.91, 0.95) * band1 * 1.15;
        col += vec3(0.66, 0.72, 0.80) * band2 * 0.70;
        col *= darkBand;

        // Neutral silver side studio strip reflectors
        float leftStrip = exp(-pow((R.x + 0.88) * 6.5, 2.0)) * smoothstep(-0.6, 0.75, R.y);
        float rightStrip = exp(-pow((R.x - 0.88) * 6.5, 2.0)) * smoothstep(-0.5, 0.82, R.y);
        col += vec3(0.86, 0.90, 0.96) * leftStrip * 1.38;
        col += vec3(0.92, 0.94, 0.98) * rightStrip * 1.32;

        // Subtle warm-ivory pinpoint specular highlight
        vec3 warmDir = normalize(vec3(0.68, 0.62, 0.42));
        float warmSpec = pow(max(dot(R, warmDir), 0.0), 50.0);
        col += vec3(1.0, 0.95, 0.86) * warmSpec * 0.82;

        // Restrained cool bounce strictly when backlight is enabled
        float lowGlow = smoothstep(-0.28, -0.92, R.y);
        vec3 lowTint = mix(vec3(0.14, 0.15, 0.18), vec3(0.14, 0.36, 0.85), uBacklight);
        col += lowTint * lowGlow * mix(0.28, 0.56, uBacklight);

        return col;
      }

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

        // Submerged entry offset (1.0 = deeper/pulled back at dive >= 0.35, 0.0 = settled FRONT framing)
        float sub = clamp(uSubmerge, 0.0, 1.0);

        // Orbiting camera centered cleanly below top controls
        vec3 roLocal = vec3(0.0, 0.0, uZoom + sub * 1.45);
        mat2 rx = rot2(uPitch + sub * 0.14);
        mat2 ry = rot2(uYaw);
        roLocal.yz = rx * roLocal.yz;
        roLocal.xz = ry * roLocal.xz;
        vec3 target = vec3(0.0, 0.28 + sub * 0.32, 0.0);
        vec3 ro = roLocal + target;

        vec3 fwd = normalize(target - ro);
        vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
        vec3 up = cross(right, fwd);
        vec3 rd = normalize(fwd + (uv.x * right + uv.y * up) * fovScale);

        // Reveal progression curves
        float chromeRev = smoothstep(0.0, 0.58, uReveal);
        float ledRev = smoothstep(0.10, 0.72, uReveal);
        float sweepPhase = (1.0 - smoothstep(0.28, 1.0, uReveal)) * 2.2 - 0.25;
        float breathe = uReduced > 0.5 ? 1.0 : (0.94 + 0.06 * sin(uTime * 1.45));
        float ledPower = ledRev * breathe * (1.0 + uFlashlight * 0.14) * uBacklight;

        // Soft atmospheric haze behind focal badge (neutral when backlight is Off)
        float hazeDist = length((uv - vec2(0.0, -0.05)) * vec2(0.88, 1.12));
        vec3 col = vec3(0.0);
        float bgHaze = exp(-hazeDist * hazeDist * 3.4) * chromeRev;
        float bgCore = exp(-hazeDist * hazeDist * 10.5) * ledPower;
        vec3 hazeCol = mix(vec3(0.09, 0.10, 0.12), vec3(0.04, 0.11, 0.28), uBacklight);
        col += hazeCol * bgHaze * mix(0.24, 0.44, uBacklight);
        col += vec3(0.12, 0.40, 0.92) * bgCore * 0.28;
        float alpha = clamp(bgHaze * 0.34 + bgCore * 0.24, 0.0, 1.0);

        // Fast ray-sphere bounding check around badge + clasp
        vec3 bs = ro - vec3(0.0, 0.24, 0.0);
        float bProj = dot(bs, rd);
        float bRad = 1.92;
        float bDisc = bProj * bProj - (dot(bs, bs) - bRad * bRad);

        float t = 0.0;
        vec2 hit = vec2(1e5, 0.0);
        float glowAcc = 0.0;
        float tipAcc = 0.0;
        bool didHit = false;

        vec3 tipWorldL = vec3(-1.02, 0.66, 0.006);
        vec3 tipWorldR = vec3(1.05, 0.55, -0.004);

        if (bDisc > 0.0) {
          float sq = sqrt(bDisc);
          t = max(0.0, -bProj - sq);
          float tMax = -bProj + sq;

          for (int i = 0; i < 84; i++) {
            vec3 pos = ro + rd * t;
            vec2 res = mapScene(pos);

            // Volumetric electric-blue inner LED scatter (zeroed when backlight is Off)
            float dLed = sdInnerLED(pos - vec3(0.0, -0.06, 0.0));
            glowAcc += (0.0020 / (0.024 + dLed * dLed * 6.0));

            // Subtle glint aura around clamped corner crests
            float dTipL = length(pos - tipWorldL);
            float dTipR = length(pos - tipWorldR);
            tipAcc += 0.0008 / (0.020 + min(dTipL, dTipR) * min(dTipL, dTipR) * 22.0);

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

          vec3 keyDir = normalize(vec3(0.38, 0.74, 0.56));
          vec3 rimDir = normalize(vec3(-0.62, 0.25, -0.74));
          vec3 ptrPos = ro + (uPointer.x * right * 1.45 + uPointer.y * up * 1.25) * uZoom * 0.36;
          vec3 ptrDir = normalize(ptrPos - p);

          float diffKey = max(dot(n, keyDir), 0.0);
          float diffRim = max(dot(n, rimDir), 0.0);
          float diffPtr = max(dot(n, ptrDir), 0.0) * uFlashlight * uPointerActive;

          // Tight inner blue LED bounce (scales smoothly to 0 when Backlight: Off)
          vec3 qLocal = p - vec3(0.0, -0.06, 0.0);
          float ledDist = max(sdInnerLED(qLocal), 0.0);
          float ledBounce = exp(-ledDist * 7.6) * ledPower;
          vec3 ledColor = mix(vec3(0.10, 0.52, 1.0), vec3(0.82, 0.96, 1.0), exp(-ledDist * 16.0));

          float mat = hit.y;
          vec3 surfCol = vec3(0.0);

          if (mat < 1.5) {
            // Sculpted Liquid Silver Chrome (high-contrast mercury finish)
            vec3 baseMetal = mix(vec3(0.92, 0.94, 0.96), vec3(0.30, 0.33, 0.38), uDarkMetal);
            vec3 env = sampleEnv(R, sweepPhase);

            float specKey = pow(max(dot(R, keyDir), 0.0), 64.0);
            float specRim = pow(max(dot(R, rimDir), 0.0), 32.0);
            float specPtr = pow(max(dot(R, ptrDir), 0.0), 58.0) * uFlashlight * uPointerActive;

            float ao = clamp(0.50 + 0.50 * mapScene(p + n * 0.08).x / 0.08, 0.22, 1.0);

            surfCol = baseMetal * env * ao * (0.90 + fresnel * 0.45);
            surfCol += vec3(1.0, 1.0, 1.0) * specKey * 0.92;
            surfCol += mix(vec3(0.85, 0.87, 0.92), vec3(0.68, 0.86, 1.0), uBacklight) * specRim * 0.44;
            surfCol += vec3(0.98, 0.99, 1.0) * specPtr * 1.35;
            surfCol += ledColor * ledBounce * (0.85 + fresnel * 0.45);

            float edgeSheen = pow(1.0 - ndv, 3.6) * (0.16 + 0.24 * ledPower);
            vec3 edgeTint = mix(vec3(0.86, 0.88, 0.92), vec3(0.76, 0.88, 1.0), uBacklight);
            surfCol += edgeTint * edgeSheen * 0.42;
            surfCol *= mix(0.28, 1.0, chromeRev);

          } else if (mat < 2.5) {
            // Matte-black polymer battery pack + embossed switch cap
            vec3 baseMatte = vec3(0.045, 0.048, 0.056);
            float specSoft = pow(max(dot(R, keyDir), 0.0), 14.0);
            float specPtr = pow(max(dot(R, ptrDir), 0.0), 18.0) * uFlashlight * uPointerActive;
            float ridge = smoothstep(0.0, 0.02, abs(qLocal.x + 0.08) - 0.01) * 0.02;
            surfCol = baseMatte * (0.42 + 0.85 * diffKey + 0.4 * diffRim + diffPtr * 1.25);
            surfCol += vec3(0.18, 0.20, 0.24) * (specSoft * 0.25 + specPtr * 0.42 + fresnel * 0.22 + ridge);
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
            vec3 blkCol = vec3(0.04, 0.044, 0.050);
            float specW = pow(max(dot(R, keyDir), 0.0), 32.0);
            float specP = pow(max(dot(R, ptrDir), 0.0), 36.0) * uFlashlight * uPointerActive;
            surfCol = blkCol * (0.4 + 0.8 * diffKey + diffPtr) + vec3(0.72, 0.78, 0.86) * (specW * 0.34 + specP * 0.45 + fresnel * 0.24);
            surfCol += ledColor * ledBounce * 0.24;

          } else if (mat < 5.5) {
            // Inner LED diffuser channel: glows crisp ice-blue when On, reads as smoked translucent diffuser when Off
            float beadWave = 0.88 + 0.12 * sin(qLocal.x * 16.0) * cos(qLocal.y * 16.0);
            vec3 ledLit = mix(vec3(0.16, 0.62, 1.0), vec3(0.92, 0.98, 1.0), 0.48 + 0.42 * beadWave) * (1.75 * beadWave);
            vec3 diffuserOff = vec3(0.08, 0.095, 0.115) * (0.45 + 0.75 * diffKey + 0.35 * diffRim + diffPtr * 0.85) + vec3(0.45, 0.48, 0.54) * fresnel * 0.32;
            surfCol = mix(diffuserOff, ledLit * ledRev * breathe * (1.0 + uFlashlight * 0.14), uBacklight);

          } else {
            // Inner ID card (front) & frosted polycarbonate backing (back)
            vec2 cardUv = vec2(qLocal.x / 1.68 + 0.5, 0.5 - qLocal.y / 1.04);
            vec3 glassEnv = sampleEnv(R, sweepPhase);

            if (n.z >= 0.0) {
              // Decode sRGB canvas texture to linear light + sharpen micro-contrast
              vec3 rawTex = texture2D(uCardTex, clamp(cardUv, 0.0, 1.0)).rgb;
              vec3 tex = pow(max(rawTex, vec3(0.0)), vec3(2.1));
              tex = clamp((tex - 0.03) * 1.14 + 0.02, 0.0, 1.0);

              float edgeDist = min(min(cardUv.x, 1.0 - cardUv.x), min(cardUv.y, 1.0 - cardUv.y));
              float edgeGlow = exp(-edgeDist * 13.5) * ledPower;

              // Balanced studio lighting + restrained glass specular so text never washes out
              float lightFactor = 0.58 + 0.52 * diffKey + 0.24 * diffRim + diffPtr * 0.68;
              surfCol = tex * lightFactor;
              surfCol += vec3(0.20, 0.62, 1.0) * edgeGlow * 0.58;
              surfCol += glassEnv * (0.03 + fresnel * 0.28);
              surfCol *= mix(0.22, 1.0, chromeRev);
            } else {
              // Back milky frosted polycarbonate cavity with molded L-corner retention ribs
              vec2 absQ = abs(qLocal.xy);
              float edgeD = min(0.84 - absQ.x, 0.52 - absQ.y);
              float innerBlue = exp(-max(edgeD, 0.0) * 6.8) * ledPower;

              float cornerX = smoothstep(0.015, 0.0, abs(absQ.x - 0.66)) * step(0.32, absQ.y) * step(absQ.y, 0.42);
              float cornerY = smoothstep(0.015, 0.0, abs(absQ.y - 0.40)) * step(0.56, absQ.x) * step(absQ.x, 0.67);
              float rib = max(cornerX, cornerY) * 0.22;

              float battShadow = 1.0 - 0.48 * exp(-length((qLocal.xy - vec2(0.05, -0.28)) * vec2(2.6, 3.2)));

              vec3 frostBase = mix(vec3(0.14, 0.15, 0.18), vec3(0.20, 0.25, 0.32), uBacklight) * battShadow;
              surfCol = frostBase * (0.48 + 0.62 * diffKey + 0.30 * diffRim + diffPtr * 0.72 + rib);
              surfCol += vec3(0.18, 0.64, 1.0) * innerBlue * 1.10;
              surfCol += glassEnv * (0.04 + fresnel * 0.34);
              surfCol *= mix(0.22, 1.0, chromeRev);
            }
          }

          col = surfCol;
          alpha = 1.0;
        }

        // Volumetric inner blue LED halo (fades cleanly to 0 when Backlight: Off)
        vec3 ledBloomCol = vec3(0.18, 0.62, 1.0) * (glowAcc * 0.22 * ledPower);
        col += ledBloomCol;
        alpha = clamp(alpha + length(ledBloomCol) * 0.72, 0.0, 1.0);

        // Softened, clamped corner crest glints & edge streaks (dramatically softened when Backlight: Off)
        float tPulse = uReduced > 0.5 ? 1.0 : (0.88 + 0.12 * sin(uTime * 2.0));
        float streakScale = mix(0.16, 0.78, uBacklight) * ledRev * chromeRev * uTrailIntensity * tPulse;

        vec2 pTipL = projectWorld(tipWorldL, ro, fwd, right, up, fovScale);
        vec2 pTipR = projectWorld(tipWorldR, ro, fwd, right, up, fovScale);

        vec2 tailL = pTipL + normalize(vec2(-0.84, -0.54)) * (0.34 * mix(0.55, 1.0, uBacklight));
        vec2 tailR = pTipR + normalize(vec2(0.86, -0.51)) * (0.36 * mix(0.55, 1.0, uBacklight));

        float stL = streakSegment(uv, pTipL, tailL, 0.0030) * streakScale;
        float stR = streakSegment(uv, pTipR, tailR, 0.0030) * streakScale;

        float stLHaze = streakSegment(uv, pTipL, tailL + vec2(-0.07, -0.04), 0.030) * (0.14 * uBacklight * ledRev);
        float stRHaze = streakSegment(uv, pTipR, tailR + vec2(0.07, -0.04), 0.030) * (0.14 * uBacklight * ledRev);

        float glareL = exp(-length(uv - pTipL) * 28.0) * (0.48 * streakScale);
        float glareR = exp(-length(uv - pTipR) * 28.0) * (0.48 * streakScale);

        vec3 streakTint = mix(vec3(0.88, 0.88, 0.90), vec3(0.86, 0.94, 1.0), uBacklight);
        vec3 streakCol = streakTint * (stL + stR)
          + vec3(0.28, 0.52, 1.0) * (stLHaze + stRHaze)
          + vec3(1.0, 0.99, 0.97) * (glareL + glareR)
          + mix(vec3(0.75, 0.76, 0.80), vec3(0.45, 0.78, 1.0), uBacklight) * (tipAcc * 0.16 * streakScale);

        col += streakCol;
        alpha = clamp(alpha + length(streakCol) * 0.62, 0.0, 1.0);

        // ACES filmic tone mapping + proper linear->sRGB gamma encoding (rich blacks, crisp highlights)
        col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
        col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));

        gl_FragColor = vec4(col, alpha * clamp(uEntryOpacity, 0.0, 1.0));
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

      // Upload high-contrast Shyllows card texture with mipmaps & anisotropy (WebGL 2)
      const cardCanvas = this.createCardTextureCanvas();
      this.cardTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.cardTexture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cardCanvas);

      const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      if (isWebGL2) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      const anisoExt =
        gl.getExtension('EXT_texture_filter_anisotropic') ||
        gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      if (anisoExt) {
        const maxAniso = gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
        gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
      }

      [
        'uRes',
        'uTime',
        'uYaw',
        'uPitch',
        'uZoom',
        'uReveal',
        'uBacklight',
        'uFlashlight',
        'uPointer',
        'uPointerActive',
        'uDarkMetal',
        'uTrailIntensity',
        'uReduced',
        'uSubmerge',
        'uEntryOpacity',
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

        // Horizontal (yaw) inverted so dragging right rotates the badge naturally to the right.
        // Vertical (pitch) sign preserved as-is.
        this.velYaw = -dx * 0.0085;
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

  setBacklight(on) {
    this.backlightOn = Boolean(on);
    if (this.reducedMotion) {
      this.backlightLevel = this.backlightOn ? 1.0 : 0.0;
    }
  }

  setFlashlight(active) {
    this.flashlight = Boolean(active);
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    if (this.reducedMotion) {
      this.reveal = 1.0;
      this.submerge = 0.0;
      this.submergeTarget = 0.0;
      this.entryOpacity = 1.0;
      this.entryOpacityTarget = 1.0;
      this.backlightLevel = this.backlightOn ? 1.0 : 0.0;
    }
  }

  prepareSubmergedEntry() {
    if (this.reducedMotion) {
      this.submerge = 0.0;
      this.submergeTarget = 0.0;
      this.entryOpacity = 1.0;
      this.entryOpacityTarget = 1.0;
      this.reveal = 1.0;
      return;
    }
    this.submerge = 1.0;
    this.submergeTarget = 1.0;
    this.entryOpacity = 0.0;
    this.entryOpacityTarget = 0.0;
    this.reveal = 0.86;
    this.revealStart = performance.now();
    this.targetYaw = 0.08;
    this.targetPitch = 0.04;
    this.targetZoom = 4.25;
    this.yaw = 0.08;
    this.pitch = 0.04;
    this.zoom = 4.25;
    this.velYaw = 0;
    this.velPitch = 0;
    this.onViewChange('front');
  }

  setSubmerge(level, immediate = false) {
    const clamped = this.reducedMotion ? 0.0 : this.clamp(Number(level) || 0, 0, 1);
    this.submergeTarget = clamped;
    if (immediate || this.reducedMotion) {
      this.submerge = clamped;
    }
  }

  setEntryOpacity(level, immediate = false) {
    const clamped = this.reducedMotion ? 1.0 : this.clamp(Number(level) || 0, 0, 1);
    this.entryOpacityTarget = clamped;
    if (immediate || this.reducedMotion) {
      this.entryOpacity = clamped;
    }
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
    if (this.entryOpacity <= 0.001) return;

    gl.useProgram(this.program);

    gl.uniform2f(this.uniforms.uRes, this.width, this.height);
    gl.uniform1f(this.uniforms.uTime, this.time);
    gl.uniform1f(this.uniforms.uYaw, this.yaw);
    gl.uniform1f(this.uniforms.uPitch, this.pitch);
    gl.uniform1f(this.uniforms.uZoom, this.zoom);
    gl.uniform1f(this.uniforms.uReveal, this.reveal);
    gl.uniform1f(this.uniforms.uBacklight, this.backlightLevel);
    gl.uniform1f(this.uniforms.uFlashlight, this.flashlight ? 1.0 : 0.0);
    gl.uniform2f(this.uniforms.uPointer, this.pointerNormX, this.pointerNormY);
    gl.uniform1f(this.uniforms.uPointerActive, this.pointerActive);
    gl.uniform1f(this.uniforms.uDarkMetal, this.finish === 'obsidian' ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uTrailIntensity, this.trailIntensity);
    gl.uniform1f(this.uniforms.uReduced, this.reducedMotion ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uSubmerge, this.submerge);
    gl.uniform1f(this.uniforms.uEntryOpacity, this.entryOpacity);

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
        this.targetYaw += Math.sin(this.time * 0.55) * 0.00045;
      }
    }

    const damping = this.reducedMotion ? 0.35 : 0.13;
    const targetBacklight = this.backlightOn ? 1.0 : 0.0;
    this.backlightLevel += (targetBacklight - this.backlightLevel) * (this.reducedMotion ? 1.0 : 0.16);
    this.submerge += (this.submergeTarget - this.submerge) * (this.reducedMotion ? 1.0 : 0.18);
    if (Math.abs(this.submergeTarget - this.submerge) < 0.0005) this.submerge = this.submergeTarget;
    this.entryOpacity += (this.entryOpacityTarget - this.entryOpacity) * (this.reducedMotion ? 1.0 : 0.22);
    if (Math.abs(this.entryOpacityTarget - this.entryOpacity) < 0.0005) this.entryOpacity = this.entryOpacityTarget;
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

/**
 * Full-viewport Single-Pass WebGL Water-Plane Dive Transition
 *
 * Anchored strictly to pure #000000 with smooth cubic eases and restrained
 * silver-ice ripple refraction / caustic filaments (no bright blue/white flash).
 * When video texture uploads succeed, WebGL renders the character continuously
 * from the surface phase through the dive exit with zero DOM<->WebGL cut.
 */
window.ShyllowsWaterDive = class ShyllowsWaterDive {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.program = null;
    this.videoTexture = null;
    this.uniforms = {};
    this.videoTexAllowed = true;
    this.hasUploadedVideo = false;
    this.width = 1280;
    this.height = 800;

    if (!canvas) return;
    this.ready = this.initGL();
    if (this.ready) {
      this.resize();
      window.addEventListener('resize', () => this.resize(), { passive: true });
    }
  }

  compileShader(type, source) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || 'Water-dive shader compile error';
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
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
      };
      gl =
        this.canvas.getContext('webgl2', opts) ||
        this.canvas.getContext('webgl', opts) ||
        this.canvas.getContext('experimental-webgl', opts);
    } catch {
      return false;
    }
    if (!gl) return false;
    this.gl = gl;

    const vertSrc = `
      attribute vec2 aPos;
      void main() {
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const fragSrc = `
      precision highp float;

      uniform vec2 uRes;
      uniform float uTime;
      uniform float uDive;
      uniform float uCharGain;
      uniform float uHasVideo;
      uniform vec2 uVideoRes;
      uniform sampler2D uVideoTex;

      float easeInOutCubic(float t) {
        float x = clamp(t, 0.0, 1.0);
        return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;
      }

      // Divide-by-zero-free organic caustic filament field
      float causticWeb(vec2 p, float t) {
        float v1 = sin(p.x * 3.1 + sin(p.y * 2.4 + t * 1.15));
        float v2 = sin(p.y * 3.6 - sin(p.x * 2.7 - t * 1.00));
        float v3 = sin((p.x + p.y) * 2.5 + cos((p.x - p.y) * 2.3 + t * 1.32));
        float r1 = 1.0 - abs(v1 + v2) * 0.5;
        float r2 = 1.0 - abs(v2 + v3) * 0.5;
        return pow(clamp(r1 * r2, 0.0, 1.0), 3.8);
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      // Match CSS object-fit: cover, object-position: 50% 24% in bottom-up uv space
      vec2 toVideoUv(vec2 uv) {
        float screenAsp = uRes.x / max(uRes.y, 1.0);
        float videoAsp = uVideoRes.x / max(uVideoRes.y, 1.0);
        vec2 outUv = uv;
        if (screenAsp > videoAsp) {
          float s = videoAsp / screenAsp;
          outUv.y = (uv.y - 0.76) * s + 0.76;
        } else {
          float s = screenAsp / videoAsp;
          outUv.x = (uv.x - 0.5) * s + 0.5;
        }
        return outUv;
      }

      vec3 sampleFeatheredVideo(vec2 screenUv) {
        vec2 vBottomUp = toVideoUv(screenUv);
        vec2 topDown = vec2(vBottomUp.x, 1.0 - vBottomUp.y);
        float inBounds =
          step(0.0, topDown.x) * step(topDown.x, 1.0) *
          step(0.0, topDown.y) * step(topDown.y, 1.0);

        // Video-space blackout over baked bottom-right sparkle watermark
        float wmDist = length((topDown - vec2(0.924, 0.842)) * vec2(1.0, 0.5625));
        float wmMask = smoothstep(0.05, 0.16, wmDist);

        // Soft feathered oval + top/bottom edge falloff directly into pure #000000
        float fEll = length((screenUv - vec2(0.5, 0.46)) * vec2(1.48, 1.38));
        float feather = 1.0 - smoothstep(0.36, 0.92, fEll);
        float vertFeather = smoothstep(0.0, 0.22, screenUv.y) * (1.0 - smoothstep(0.80, 1.0, screenUv.y));

        vec3 raw = texture2D(uVideoTex, clamp(topDown, 0.0, 1.0)).rgb;
        raw = clamp((raw - 0.5) * 1.06 + 0.48, 0.0, 1.0);
        return raw * inBounds * wmMask * feather * vertFeather;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
        float asp = uRes.x / max(uRes.y, 1.0);
        float d = clamp(uDive, 0.0, 1.0);
        float plunge = easeInOutCubic(d);
        float charExit = easeInOutCubic(clamp(d / 0.72, 0.0, 1.0));

        // Soft wide waterline sweep moving smoothly from bottom -> top as camera plunges downward
        float wlProgress = easeInOutCubic(clamp((d - 0.03) / 0.78, 0.0, 1.0));
        float wlBase = mix(-0.22, 1.28, wlProgress);
        float centerDist = abs(uv.x - 0.5);
        float wave =
          sin(uv.x * 6.8 + uTime * 2.8) * 0.020 +
          sin(uv.x * 14.5 - uTime * 4.0 + d * 5.0) * 0.009 +
          sin(uv.x * 26.0 + uTime * 5.2) * 0.003;
        float ripple =
          sin(centerDist * 22.0 - d * 15.0) * 0.013 *
          exp(-centerDist * 2.0) * sin(d * 3.14159);
        float wlY = wlBase + wave + ripple;

        float distWL = uv.y - wlY;
        float isSubmerged = smoothstep(0.16, -0.18, distWL);
        float waterEnv = smoothstep(0.0, 0.16, d) * (1.0 - smoothstep(0.74, 1.0, d));
        float meniscus = exp(-abs(distWL) * 18.0) * waterEnv;
        float refractionBand = exp(-abs(distWL) * 7.5) * waterEnv;

        // Restrained organic Snell ripple distortion across the crossing band
        float refrAmp = (refractionBand * 1.15 + isSubmerged * 0.30 * (1.0 - smoothstep(0.45, 0.96, d))) * waterEnv;
        vec2 refrOffset = vec2(
          sin(uv.y * 24.0 + uTime * 4.0 + uv.x * 7.5) * 0.012 + cos(uv.x * 15.0 - uTime * 2.6) * 0.006,
          cos(uv.x * 19.0 - uTime * 3.4 + uv.y * 9.5) * 0.014
        ) * refrAmp;

        // Overall dissolve to zero right as settled FRONT Bio-Frame stage finishes easing in
        float endFade = 1.0 - smoothstep(0.84, 1.0, d);

        // Single-pass character depth-parallax exit + pure #000000 backdrop fade
        vec3 charRgb = vec3(0.0);
        if (uHasVideo > 0.5) {
          float charScale = 1.0 + plunge * 0.28;
          vec2 pUv = (uv - vec2(0.5, 0.46)) / charScale + vec2(0.5, 0.46);
          pUv.y -= plunge * 0.20;

          // Subtle lens dispersion right at the water-plane crossing (no rainbow flash)
          float chroma = 0.0022 * refractionBand;
          vec3 vCol = vec3(
            sampleFeatheredVideo(pUv + refrOffset + vec2(chroma, chroma * 0.3)).r,
            sampleFeatheredVideo(pUv + refrOffset).g,
            sampleFeatheredVideo(pUv + refrOffset - vec2(chroma, chroma * 0.3)).b
          );

          // Continuous cubic fade across the whole dive -> zero hard cut at waterline
          float charVis = uCharGain * (1.0 - charExit);
          charRgb = vCol * charVis;
        }

        // Pure #000000 anchored background fade overlapped directly with pre-positioned badge entry (0.35 -> 0.85)
        float bgAlpha = 1.0 - easeInOutCubic(clamp((d - 0.28) / 0.54, 0.0, 1.0));

        // Restrained translucent silver-ice caustics (no bright blue/white flash frame)
        float causticWindow = isSubmerged * (1.0 - smoothstep(0.0, 0.72, -distWL)) * waterEnv;
        vec2 cUv = vec2((uv.x - 0.5) * asp, uv.y) * 3.0 + refrOffset * 4.0;
        cUv.y -= d * 1.25;
        float c1 = causticWeb(cUv, uTime * 1.15);
        float c2 = causticWeb(cUv * 1.42 + vec2(1.7, -0.9), uTime * 0.92 + 1.3);
        float caustic = (c1 * 0.65 + c2 * 0.42) * causticWindow;
        vec3 causticCol = mix(vec3(0.44, 0.52, 0.64), vec3(0.84, 0.89, 0.95), clamp(caustic * 1.25, 0.0, 1.0)) * caustic * 0.20;

        // Delicate translucent silver waterline crest (strictly muted so zero white/blue flash occurs)
        float shimmer = 0.78 + 0.22 * sin(uv.x * 20.0 - uTime * 4.4) * cos(uv.x * 10.0 + uTime * 2.8);
        vec3 meniscusCol =
          vec3(0.72, 0.79, 0.88) * meniscus * 0.18 * shimmer +
          vec3(0.95, 0.97, 1.0) * pow(meniscus, 3.0) * 0.14 * shimmer;

        // Whisper-subtle rising specular motes during submersion
        float bubbleSum = 0.0;
        if (waterEnv > 0.02 && isSubmerged > 0.02) {
          vec2 bGrid = vec2((uv.x * asp) * 14.0, (uv.y - d * 0.48) * 10.0);
          vec2 cell = floor(bGrid);
          vec2 local = fract(bGrid) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.76) {
            vec2 offset = vec2(hash21(cell + 7.1) - 0.5, hash21(cell + 13.7) - 0.5) * 0.46;
            float distB = length(local - offset);
            float rad = 0.024 + (rnd - 0.76) * 0.11;
            bubbleSum = smoothstep(rad, rad * 0.2, distB) * 0.14;
          }
        }
        vec3 bubbleCol = vec3(0.82, 0.88, 0.95) * bubbleSum * waterEnv * isSubmerged;

        // Pure #000000 depth anchor when video texture is present; transparent backdrop fade otherwise
        float outAlpha = (uHasVideo > 0.5 ? bgAlpha : 0.0) * endFade;
        vec3 outRgb = (charRgb + causticCol + meniscusCol + bubbleCol) * endFade;
        gl_FragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outAlpha, 0.0, 1.0));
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
        throw new Error(gl.getProgramInfoLog(prog) || 'Water-dive program link failed');
      }
      this.program = prog;
      gl.useProgram(prog);

      const quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const locPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(locPos);
      gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

      this.videoTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));

      ['uRes', 'uTime', 'uDive', 'uCharGain', 'uHasVideo', 'uVideoRes', 'uVideoTex'].forEach((name) => {
        this.uniforms[name] = gl.getUniformLocation(prog, name);
      });
      gl.uniform1i(this.uniforms.uVideoTex, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      return true;
    } catch {
      return false;
    }
  }

  isReady() {
    return Boolean(this.ready && this.gl && this.program);
  }

  resize() {
    if (!this.gl || !this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.width = Math.max(2, Math.round(window.innerWidth * dpr));
    this.height = Math.max(2, Math.round(window.innerHeight * dpr));
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.gl.viewport(0, 0, this.width, this.height);
  }

  renderFrame(diveProgress, elapsedSec, videoEl, wantVideo, charGain = 1.0) {
    if (!this.isReady()) return false;
    const gl = this.gl;

    if (this.canvas.classList.contains('is-done')) {
      this.canvas.classList.remove('is-done');
      this.resize();
    }

    let uploadedNow = false;
    if (
      wantVideo &&
      this.videoTexAllowed &&
      videoEl &&
      videoEl.readyState >= 2 &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0
    ) {
      try {
        gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoEl);
        this.hasUploadedVideo = true;
        uploadedNow = true;
      } catch {
        this.videoTexAllowed = false;
        this.hasUploadedVideo = false;
      }
    }

    const useTex = wantVideo && this.videoTexAllowed && this.hasUploadedVideo && videoEl && videoEl.videoWidth > 0;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);

    gl.uniform2f(this.uniforms.uRes, this.width, this.height);
    gl.uniform1f(this.uniforms.uTime, elapsedSec);
    gl.uniform1f(this.uniforms.uDive, Math.max(0, Math.min(1, diveProgress)));
    gl.uniform1f(this.uniforms.uCharGain, Math.max(0, Math.min(1, charGain)));
    gl.uniform1f(this.uniforms.uHasVideo, useTex ? 1.0 : 0.0);
    gl.uniform2f(
      this.uniforms.uVideoRes,
      useTex ? videoEl.videoWidth : 1280,
      useTex ? videoEl.videoHeight : 720
    );

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return uploadedNow || useTex;
  }

  hide() {
    this.hasUploadedVideo = false;
    if (!this.canvas) return;
    if (this.gl) {
      this.gl.clearColor(0, 0, 0, 0);
      this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    }
    this.canvas.classList.add('is-done');
  }
};
