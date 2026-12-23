/**
 * ColorMatch Studio - Interactive Full-Width Rectangular Palette Paper & Palette Knife Engine
 * Edge-to-edge horizontal paper strip mixing surface with glossy impasto smears & Web Audio SFX.
 */
(function (global) {
  'use strict';

  class SoundFX {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this.lastStirSound = 0;
    }

    ensureCtx() {
      if (!this.enabled) return null;
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playPlop() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.065);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.13);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playStir(speed) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const t = performance.now();
      if (t - this.lastStirSound < 90) return;
      this.lastStirSound = t;

      const now = ctx.currentTime;
      const bufferSize = Math.floor(ctx.sampleRate * 0.08);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = Math.min(1600, 520 + speed * 14);
      filter.Q.value = 2.4;

      const gain = ctx.createGain();
      gain.gain.value = Math.min(0.055, 0.018 + speed * 0.0008);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }

    playTossHalf() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const dur = 0.28;
      const bufferSize = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const env = Math.sin((i / bufferSize) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(1650, now + dur * 0.65);
      filter.frequency.exponentialRampToValueAtTime(380, now + dur);
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }

    playChime(high) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs = high ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.065);
        gain.gain.setValueAtTime(0.001, now + idx * 0.065);
        gain.gain.linearRampToValueAtTime(0.085, now + idx * 0.065 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.065);
        osc.stop(now + idx * 0.065 + 0.36);
      });
    }
  }

  function hexToRgba(hex, a) {
    const c = global.ColorEngine.hexToRgb(hex);
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;
  }

  function lerpColor(hexA, hexB, t) {
    const a = global.ColorEngine.hexToRgb(hexA);
    const b = global.ColorEngine.hexToRgb(hexB);
    const k = Math.max(0, Math.min(1, t));
    return global.ColorEngine.rgbToHex(
      a.r + (b.r - a.r) * k,
      a.g + (b.g - a.g) * k,
      a.b + (b.b - a.b) * k
    );
  }

  function shadeHex(hex, delta) {
    const c = global.ColorEngine.hexToRgb(hex);
    return global.ColorEngine.rgbToHex(c.r + delta, c.g + delta, c.b + delta);
  }

  /**
   * Sculpted glossy 3D paint dollop (used for freshly squeezed blobs & palette icons)
   */
  function drawGlossyDollop(ctx, x, y, r, hex, swirlAngle) {
    const angle = swirlAngle || 0;
    ctx.save();
    ctx.translate(x, y);

    ctx.save();
    ctx.shadowColor = 'rgba(20, 22, 32, 0.22)';
    ctx.shadowBlur = r * 0.34;
    ctx.shadowOffsetX = r * 0.07;
    ctx.shadowOffsetY = r * 0.13;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.fillStyle = shadeHex(hex, -14);
    ctx.fill();
    ctx.restore();

    const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.06, 0, 0, r);
    bodyGrad.addColorStop(0, shadeHex(hex, 22));
    bodyGrad.addColorStop(0.55, hex);
    bodyGrad.addColorStop(0.88, shadeHex(hex, -18));
    bodyGrad.addColorStop(1, shadeHex(hex, -34));

    ctx.beginPath();
    const pts = 36;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const wob = 1 + Math.sin(a * 3 + angle) * 0.025 + Math.cos(a * 5 - angle) * 0.015;
      const px = Math.cos(a) * r * wob;
      const py = Math.sin(a) * r * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Sculpted impasto spiral
    ctx.save();
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(1.5, r * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let t = 0.2; t < 2.25 * Math.PI; t += 0.16) {
      const rr = (t / (2.4 * Math.PI)) * r * 0.72;
      const sx = Math.cos(t) * rr;
      const sy = Math.sin(t) * rr;
      if (t === 0.2) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.10)';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    for (let t = 0.35; t < 2.15 * Math.PI; t += 0.16) {
      const rr = (t / (2.4 * Math.PI)) * r * 0.72 + r * 0.05;
      const sx = Math.cos(t) * rr;
      const sy = Math.sin(t) * rr;
      if (t === 0.35) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.restore();

    // Wet gloss crescent
    ctx.save();
    ctx.rotate(-0.62);
    const hlGrad = ctx.createRadialGradient(-r * 0.12, -r * 0.42, r * 0.04, -r * 0.06, -r * 0.38, r * 0.48);
    hlGrad.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
    hlGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
    hlGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = hlGrad;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.4, r * 0.46, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.18, -r * 0.48, r * 0.12, r * 0.055, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.arc(-r * 0.04, -r * 0.04, r * 0.09, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw an organic horizontally-smeared impasto paint spread on palette paper
   */
  function drawHorizontalPaintSpread(ctx, cx, cy, rx, ry, hex, phase) {
    ctx.save();
    ctx.translate(cx, cy);

    // Soft paper contact shadow
    ctx.save();
    ctx.shadowColor = 'rgba(25, 28, 38, 0.18)';
    ctx.shadowBlur = Math.min(22, ry * 0.36);
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = shadeHex(hex, -12);
    buildOrganicStripPath(ctx, rx, ry, phase);
    ctx.fill();
    ctx.restore();

    // Lush impasto body gradient
    const bodyGrad = ctx.createLinearGradient(-rx * 0.4, -ry, rx * 0.4, ry);
    bodyGrad.addColorStop(0, shadeHex(hex, 18));
    bodyGrad.addColorStop(0.45, hex);
    bodyGrad.addColorStop(0.85, shadeHex(hex, -14));
    bodyGrad.addColorStop(1, shadeHex(hex, -26));
    ctx.fillStyle = bodyGrad;
    buildOrganicStripPath(ctx, rx, ry, phase);
    ctx.fill();

    // Horizontal palette-knife impasto ridges
    ctx.save();
    buildOrganicStripPath(ctx, rx * 0.96, ry * 0.94, phase);
    ctx.clip();

    const lines = 6;
    for (let i = 0; i < lines; i++) {
      const frac = (i / (lines - 1)) * 2 - 1; // -1..1
      const yOff = frac * ry * 0.62;
      const curve = Math.sin(phase + i * 1.1) * ry * 0.16;

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = Math.max(2, ry * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.82, yOff + curve);
      ctx.quadraticCurveTo(0, yOff - curve, rx * 0.82, yOff + curve * 0.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.09)';
      ctx.lineWidth = Math.max(1.2, ry * 0.04);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.80, yOff + curve + 3.5);
      ctx.quadraticCurveTo(0, yOff - curve + 3.5, rx * 0.80, yOff + curve * 0.5 + 3.5);
      ctx.stroke();
    }

    // Wet specular sheen along top edge of spread
    const sheenGrad = ctx.createLinearGradient(0, -ry, 0, -ry * 0.05);
    sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.44)');
    sheenGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.12)');
    sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheenGrad;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.12, -ry * 0.48, rx * 0.65, ry * 0.28, -0.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  function buildOrganicStripPath(ctx, rx, ry, phase) {
    ctx.beginPath();
    const pts = 48;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      // Squircle-ish horizontal paint smear shape
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const sx = Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.78);
      const sy = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.84);
      const wob = 1 + Math.sin(a * 3 + phase) * 0.045 + Math.cos(a * 5 - phase * 0.7) * 0.025;
      const px = sx * rx * wob;
      const py = sy * ry * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function renderDollopDataUrl(hex, size) {
    const s = size || 96;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d');
    drawGlossyDollop(ctx, s / 2, s / 2, s * 0.41, hex, 0.6);
    return c.toDataURL('image/png');
  }

  /**
   * Interactive Full-Width Horizontal Palette Paper Canvas
   */
  class PaintMixingCanvas {
    constructor(canvasEl, options) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.opts = Object.assign(
        {
          onStateChange: () => {},
          sound: new SoundFX(),
        },
        options
      );
      this.sound = this.opts.sound;

      this.width = 460;
      this.height = 280;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Paint dollops sitting on the palette paper
      this.blobs = [];
      // Persistent knife smear strokes across the rectangular paper
      this.smears = [];
      // Whether we already have a mixed base spread on the paper
      this.spread = null; // { cx, cy, rx, ry, hex }
      this.targetMixedHex = null;
      this.mixProgress = 1;
      this.needsStir = false;
      this.swirlPhase = 0.4;
      this.totalUnits = 0;

      this.pointer = { x: 0, y: 0, active: false, down: false, prevX: 0, prevY: 0, angle: -0.58 };
      this.knifeColor = null;
      this.locked = false;
      this.tossAnim = null; // active scrape-off animation state

      this._raf = null;
      this._bindEvents();
      this.resize();
      this._loop();
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width));
      const measuredH = Math.floor(rect.height);
      const h = measuredH >= 130 ? measuredH : Math.max(180, Math.min(320, Math.floor(w * 0.46)));
      if (w === this.width && h === this.height && this.canvas.width === Math.floor(w * this.dpr)) return;

      const prevW = this.width || w;
      const prevH = this.height || h;
      const sx = w / prevW;
      const sy = h / prevH;

      this.width = w;
      this.height = h;
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';

      for (const b of this.blobs) {
        b.x *= sx;
        b.y *= sy;
      }
      for (const s of this.smears) {
        s.x1 *= sx;
        s.y1 *= sy;
        s.x2 *= sx;
        s.y2 *= sy;
      }
      if (this.spread) {
        this.spread.cx *= sx;
        this.spread.cy *= sy;
        this.spread.rx = this._spreadRx(this.totalUnits);
        this.spread.ry = this._spreadRy(this.totalUnits);
      }
    }

    _bindEvents() {
      this._onResize = () => this.resize();
      window.addEventListener('resize', this._onResize);
      if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(this.canvas.parentElement);
      }

      const getPos = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        return {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        };
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.locked || (this.blobs.length === 0 && !this.spread)) return;
        this.canvas.setPointerCapture(e.pointerId);
        const p = getPos(e);
        this.pointer.active = true;
        this.pointer.down = true;
        this.pointer.x = p.x;
        this.pointer.y = p.y;
        this.pointer.prevX = p.x;
        this.pointer.prevY = p.y;
        this._handleStir(p.x, p.y, 4);
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (this.locked) return;
        const p = getPos(e);
        this.pointer.active = true;
        const dx = p.x - this.pointer.x;
        const dy = p.y - this.pointer.y;
        const dist = Math.hypot(dx, dy);
        this.pointer.prevX = this.pointer.x;
        this.pointer.prevY = this.pointer.y;
        this.pointer.x = p.x;
        this.pointer.y = p.y;

        if (this.pointer.down && (this.blobs.length > 0 || this.spread) && dist > 0.5) {
          this.pointer.angle = Math.atan2(dy, dx) * 0.25 - 0.55;
          this._handleStir(p.x, p.y, dist);
        }
      });

      const endDrag = () => {
        this.pointer.down = false;
      };
      this.canvas.addEventListener('pointerup', endDrag);
      this.canvas.addEventListener('pointercancel', endDrag);
      this.canvas.addEventListener('pointerleave', () => {
        this.pointer.down = false;
        this.pointer.active = false;
      });
    }

    setLocked(flag) {
      this.locked = Boolean(flag);
      if (this.locked) {
        this.pointer.down = false;
        this.pointer.active = false;
      }
    }

    _spreadRx(units) {
      const frac = Math.min(1, Math.sqrt(Math.max(0.5, units) / 10));
      return Math.min(this.width * 0.34, Math.max(this.width * 0.16, this.width * (0.17 + frac * 0.15)));
    }

    _spreadRy(units) {
      const frac = Math.min(1, Math.sqrt(Math.max(0.5, units) / 10));
      return Math.min(this.height * 0.31, Math.max(36, this.height * (0.18 + frac * 0.12)));
    }

    addPaintDollop(hex, newTargetMixedHex, totalUnits) {
      const cx = this.width / 2;
      const cy = this.height / 2;
      this.totalUnits = totalUnits;

      const hadExisting = this.blobs.length > 0 || Boolean(this.spread);
      const prevMixed = this.targetMixedHex;

      // If previous mix was already uniform, keep it as the horizontal spread on the paper
      if (hadExisting && !this.needsStir && prevMixed) {
        this.spread = {
          cx,
          cy,
          rx: this._spreadRx(Math.max(1, totalUnits - 1)),
          ry: this._spreadRy(Math.max(1, totalUnits - 1)),
          hex: prevMixed,
          origHex: prevMixed,
        };
        this.blobs = [];
        this.smears = this.smears.slice(-28);
      }

      // Arrange new dollops horizontally across the rectangular palette paper
      const idx = this.blobs.length + (this.spread ? 1 : 0);
      const maxX = Math.min(this.width * 0.33, 180);
      const maxY = Math.min(this.height * 0.17, 36);
      let bx = cx;
      let by = cy;
      if (idx > 0) {
        const side = idx % 2 === 1 ? 1 : -1;
        const step = Math.ceil(idx / 2);
        const norm = Math.min(1, 0.38 + step * 0.24);
        bx = cx + side * maxX * norm + (Math.random() - 0.5) * 18;
        by = cy + (Math.random() - 0.5) * 2 * maxY;
      }

      const newR = Math.max(24, Math.min(this.height * 0.17, this.width * 0.095));

      this.blobs.push({
        x: bx,
        y: by,
        r: newR,
        hex: hex,
        origHex: hex,
        scale: 0.18,
        swirl: Math.random() * Math.PI * 2,
      });

      this.targetMixedHex = newTargetMixedHex;

      const distinct = new Set();
      if (this.spread) distinct.add(this.spread.origHex.toUpperCase());
      for (const b of this.blobs) distinct.add(b.origHex.toUpperCase());

      if (distinct.size <= 1) {
        this.mixProgress = 1;
        this.needsStir = false;
        this.knifeColor = newTargetMixedHex;
        this.blobs = [];
        this.spread = {
          cx,
          cy,
          rx: this._spreadRx(totalUnits),
          ry: this._spreadRy(totalUnits),
          hex: newTargetMixedHex,
          origHex: newTargetMixedHex,
        };
      } else {
        this.mixProgress = 0;
        this.needsStir = true;
      }

      this.sound.playPlop();
      this._emitState();
    }

    setUniformState(hex, totalUnits) {
      this.smears = [];
      this.blobs = [];
      this.tossAnim = null;
      this.totalUnits = totalUnits || 0;
      if (!hex || totalUnits <= 0) {
        this.spread = null;
        this.targetMixedHex = null;
        this.mixProgress = 1;
        this.needsStir = false;
        this.knifeColor = null;
        this._emitState();
        return;
      }
      this.targetMixedHex = hex;
      this.mixProgress = 1;
      this.needsStir = false;
      this.knifeColor = hex;
      this.spread = {
        cx: this.width / 2,
        cy: this.height / 2,
        rx: this._spreadRx(totalUnits),
        ry: this._spreadRy(totalUnits),
        hex: hex,
        origHex: hex,
      };
      this._emitState();
    }

    /**
     * Play a tactile palette-knife slice & scrape-off animation for "倒掉一半"
     */
    animateTossHalf(hex, newUnits) {
      if (!hex || newUnits <= 0) {
        this.setUniformState(hex, newUnits);
        return;
      }
      const prevCx = this.spread ? this.spread.cx : this.width / 2;
      const prevCy = this.spread ? this.spread.cy : this.height / 2;
      const prevRx = this.spread ? this.spread.rx : this._spreadRx(newUnits * 2);
      const prevRy = this.spread ? this.spread.ry : this._spreadRy(newUnits * 2);

      this.smears = [];
      this.blobs = [];
      this.totalUnits = newUnits;
      this.targetMixedHex = hex;
      this.mixProgress = 1;
      this.needsStir = false;
      this.knifeColor = hex;

      const targetRx = this._spreadRx(newUnits);
      const targetRy = this._spreadRy(newUnits);
      this.spread = {
        cx: this.width / 2,
        cy: this.height / 2,
        rx: targetRx,
        ry: targetRy,
        hex: hex,
        origHex: hex,
      };

      // Generate small flying paint droplets kicked off by the knife
      const drops = [];
      for (let i = 0; i < 6; i++) {
        drops.push({
          x: prevCx + prevRx * (0.15 + Math.random() * 0.55),
          y: prevCy + (Math.random() - 0.5) * prevRy * 1.1,
          vx: 150 + Math.random() * 190,
          vy: -35 + Math.random() * 95,
          r: 4 + Math.random() * 6,
        });
      }

      this.tossAnim = {
        start: performance.now(),
        duration: 580,
        hex,
        prevCx,
        prevCy,
        prevRx,
        prevRy,
        targetCx: this.width / 2,
        targetCy: this.height / 2,
        targetRx,
        targetRy,
        drops,
      };

      this.sound.playTossHalf();
      this._emitState();
    }

    _handleStir(px, py, dist) {
      // Full-width rectangular palette paper is ALL active from left edge to right edge!
      if (px < 2 || px > this.width - 2 || py < 2 || py > this.height - 2) return;

      const cx = this.width / 2;
      const cy = this.height / 2;

      // Pick up pigment onto palette knife tip from nearest blob or spread
      let picked = this.targetMixedHex || '#cccccc';
      let minD = Infinity;
      for (const b of this.blobs) {
        const d = Math.hypot(px - b.x, py - b.y);
        if (d < minD) {
          minD = d;
          picked = b.hex;
        }
      }
      if (this.spread && minD > 75) {
        picked = this.spread.hex;
      }
      this.knifeColor = lerpColor(picked, this.targetMixedHex || picked, Math.max(0.28, this.mixProgress));

      // Leave lush palette-knife smear across the rectangular paper (extends edge-to-edge!)
      if (dist > 1.5) {
        this.smears.push({
          x1: this.pointer.prevX,
          y1: this.pointer.prevY,
          x2: px,
          y2: py,
          origColor: this.knifeColor,
          color: this.knifeColor,
          width: Math.min(44, Math.max(18, 22 + dist * 0.45)),
          alpha: 0.82,
        });
        if (this.smears.length > 85) this.smears.shift();
      }

      this.swirlPhase += dist * 0.009;
      this.sound.playStir(dist);

      if (this.needsStir) {
        const step = Math.min(0.052, dist / 660);
        this.mixProgress = Math.min(1, this.mixProgress + step);

        // Gently smear blobs horizontally along knife path while pulling toward paper strip center
        for (const b of this.blobs) {
          b.x += (px - b.x) * 0.065 + (cx - b.x) * 0.04;
          b.y += (py - b.y) * 0.065 + (cy - b.y) * 0.05;
          // Keep inside full rectangular paper bounds
          b.x = Math.max(24, Math.min(this.width - 24, b.x));
          b.y = Math.max(24, Math.min(this.height - 24, b.y));
          b.hex = lerpColor(b.origHex, this.targetMixedHex, Math.pow(this.mixProgress, 0.85));
          b.swirl += dist * 0.018;
        }

        if (this.spread) {
          this.spread.hex = lerpColor(this.spread.origHex, this.targetMixedHex, Math.pow(this.mixProgress, 0.85));
        }
        for (const s of this.smears) {
          s.color = lerpColor(s.origColor, this.targetMixedHex, Math.pow(this.mixProgress, 0.75));
        }

        if (this.mixProgress >= 0.98) {
          this.mixProgress = 1;
          this.needsStir = false;
          this.knifeColor = this.targetMixedHex;
          this.blobs = [];
          this.spread = {
            cx,
            cy,
            rx: this._spreadRx(this.totalUnits),
            ry: this._spreadRy(this.totalUnits),
            hex: this.targetMixedHex,
            origHex: this.targetMixedHex,
          };
          for (const s of this.smears) {
            s.color = this.targetMixedHex;
            s.origColor = this.targetMixedHex;
          }
          this.sound.playChime(false);
          this._emitState();
        } else {
          this._emitState();
        }
      } else if (this.spread) {
        // Already uniform: allow playfully smearing the uniform paint left/right across the paper!
        this.spread.cx = Math.max(this.spread.rx * 0.55, Math.min(this.width - this.spread.rx * 0.55, this.spread.cx + (px - this.spread.cx) * 0.03));
        this.spread.cy = Math.max(this.spread.ry * 0.65, Math.min(this.height - this.spread.ry * 0.65, this.spread.cy + (py - this.spread.cy) * 0.03));
        for (const s of this.smears) {
          s.color = this.targetMixedHex;
        }
      }
    }

    _emitState() {
      this.opts.onStateChange({
        hasPaint: this.blobs.length > 0 || Boolean(this.spread),
        needsStir: this.needsStir,
        mixProgress: this.mixProgress,
        mixedHex: this.targetMixedHex,
      });
    }

    _drawPaper(ctx) {
      const w = this.width;
      const h = this.height;

      // Clean coated artist palette pad paper stretching edge-to-edge
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#FCFBF8');
      bg.addColorStop(0.5, '#F9F8F4');
      bg.addColorStop(1, '#F3F1EA');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle horizontal paper grain lines
      ctx.save();
      ctx.strokeStyle = 'rgba(155, 148, 136, 0.06)';
      ctx.lineWidth = 1;
      for (let y = 14; y < h; y += 16) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Soft top & bottom paper-sheet depth shading
      const topShadow = ctx.createLinearGradient(0, 0, 0, 12);
      topShadow.addColorStop(0, 'rgba(30, 32, 42, 0.06)');
      topShadow.addColorStop(1, 'rgba(30, 32, 42, 0)');
      ctx.fillStyle = topShadow;
      ctx.fillRect(0, 0, w, 12);

      const botShadow = ctx.createLinearGradient(0, h - 12, 0, h);
      botShadow.addColorStop(0, 'rgba(30, 32, 42, 0)');
      botShadow.addColorStop(1, 'rgba(30, 32, 42, 0.06)');
      ctx.fillStyle = botShadow;
      ctx.fillRect(0, h - 12, w, 12);
      ctx.restore();

      // Empty rectangular mixing area prompt
      if (this.blobs.length === 0 && !this.spread) {
        ctx.save();
        ctx.strokeStyle = 'rgba(135, 140, 155, 0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.roundRect(14, 14, w - 28, h - 28, 12);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#8E93A2';
        ctx.font = '600 14.5px "Segoe UI", "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('點擊下方顏料擠到調色紙上，用畫刀左右抹勻', w / 2, h / 2 + 5);
        ctx.restore();
      }
    }

    _drawStirGuide(ctx) {
      if (!this.needsStir || (this.blobs.length === 0 && !this.spread)) return;
      const w = this.width;
      const h = this.height;

      ctx.save();
      // Wide rectangular dashed mixing boundary extending edge-to-edge
      ctx.strokeStyle = 'rgba(85, 92, 115, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.roundRect(10, 10, w - 20, h - 20, 10);
      ctx.stroke();
      ctx.setLineDash([]);

      // Sleek horizontal progress pill near bottom
      const pct = Math.round(this.mixProgress * 100);
      const label = pct > 5 ? `攪拌中 ${pct}% — 左右抹勻顏料！` : '用畫刀左右來回抹勻顏料！';
      ctx.font = '600 12.5px "Segoe UI", "Microsoft JhengHei", sans-serif';
      const tw = ctx.measureText(label).width;
      const pw = Math.min(w - 28, tw + 34);
      const ph = 30;
      const px = (w - pw) / 2;
      const py = h - 40;

      ctx.fillStyle = 'rgba(26, 28, 36, 0.84)';
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 15);
      ctx.fill();

      // Inner bottom progress fill bar
      if (this.mixProgress > 0.01) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 15);
        ctx.clip();
        ctx.fillStyle = this.targetMixedHex || '#5C7CFA';
        ctx.fillRect(px, py + ph - 4, pw * this.mixProgress, 4);
        ctx.restore();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(label, w / 2, py + 19);
      ctx.restore();
    }

    _drawPaletteKnifeAt(ctx, x, y, angle, down, tipColor) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + (down ? 0.14 : 0));

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 8;

      const bladeGrad = ctx.createLinearGradient(0, -10, 56, 10);
      bladeGrad.addColorStop(0, '#F4F6FA');
      bladeGrad.addColorStop(0.5, '#CDD3DE');
      bladeGrad.addColorStop(1, '#9BA3B4');
      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(18, -11, 52, -7);
      ctx.lineTo(58, -2);
      ctx.lineTo(58, 2);
      ctx.lineTo(52, 7);
      ctx.quadraticCurveTo(18, 11, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (tipColor) {
        ctx.fillStyle = tipColor;
        ctx.beginPath();
        ctx.moveTo(1, 0);
        ctx.quadraticCurveTo(14, -7, 29, -5);
        ctx.quadraticCurveTo(22, 0, 29, 5);
        ctx.quadraticCurveTo(14, 7, 1, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.ellipse(12, -2, 6, 1.8, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#C9A24D';
      ctx.fillRect(58, -4.5, 11, 9);

      const handleGrad = ctx.createLinearGradient(69, -7, 69, 7);
      handleGrad.addColorStop(0, '#A86D41');
      handleGrad.addColorStop(0.4, '#8A522C');
      handleGrad.addColorStop(1, '#5A3219');
      ctx.fillStyle = handleGrad;
      ctx.beginPath();
      ctx.roundRect(69, -6.5, 58, 13, 6.5);
      ctx.fill();

      ctx.restore();
    }

    _drawPaletteKnife(ctx) {
      if (this.tossAnim) return;
      if (!this.pointer.active || (this.blobs.length === 0 && !this.spread)) return;
      const { x, y, angle, down } = this.pointer;
      this._drawPaletteKnifeAt(ctx, x, y, angle, down, this.knifeColor);
    }

    _drawTossHalfAnimation(ctx) {
      const a = this.tossAnim;
      const elapsed = performance.now() - a.start;
      const t = Math.min(1, elapsed / a.duration);

      if (t >= 1) {
        this.tossAnim = null;
        return false;
      }

      const easeOutCubic = (v) => 1 - Math.pow(1 - v, 3);
      const easeInOut = (v) => (v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2);

      // Phase 1 (0..0.28): Slice down the middle
      // Phase 2 (0.28..1.0): Scoop right half off the right edge while left half settles cleanly
      const sliceT = Math.min(1, t / 0.28);
      const scoopT = t <= 0.28 ? 0 : (t - 0.28) / 0.72;
      const scoopEase = easeOutCubic(scoopT);

      // 1) Remaining Left Half -> smoothly transitions to new centered half-volume spread
      ctx.save();
      if (scoopT < 0.55) {
        // Clip left side of original spread while separating
        const sep = easeInOut(scoopT / 0.55);
        const curCx = a.prevCx - sep * a.prevRx * 0.14;
        const curRx = a.prevRx + (a.targetRx - a.prevRx) * sep * 0.45;
        const curRy = a.prevRy + (a.targetRy - a.prevRy) * sep * 0.45;
        ctx.beginPath();
        ctx.rect(0, 0, a.prevCx + 2 - sep * 6, this.height);
        ctx.clip();
        drawHorizontalPaintSpread(ctx, curCx, a.prevCy, curRx, curRy, a.hex, this.swirlPhase);
      } else {
        // Blend smoothly into centered new half-volume spread
        const settle = easeOutCubic((scoopT - 0.55) / 0.45);
        const curCx = a.prevCx - (1 - settle) * a.prevRx * 0.22 + (a.targetCx - a.prevCx) * settle;
        const curRx = a.targetRx * (0.88 + 0.12 * settle);
        const curRy = a.targetRy * (0.94 + 0.06 * settle);
        drawHorizontalPaintSpread(ctx, curCx, a.targetCy, curRx, curRy, a.hex, this.swirlPhase);
      }
      ctx.restore();

      // 2) Scooped-Off Right Half -> slides off the right edge of the paper!
      const slideX = scoopEase * (this.width * 0.58 + a.prevRx);
      const slideY = scoopEase * 34;
      const rot = scoopEase * 0.24;
      const fade = Math.max(0, 1 - Math.pow(scoopT, 1.55));

      if (fade > 0.01) {
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(a.prevCx + slideX, a.prevCy + slideY);
        ctx.rotate(rot);
        ctx.translate(-a.prevCx, -a.prevCy);

        // Clip right half of original spread
        ctx.beginPath();
        ctx.rect(a.prevCx - 1, 0, this.width + a.prevRx, this.height);
        ctx.clip();
        drawHorizontalPaintSpread(ctx, a.prevCx, a.prevCy, a.prevRx, a.prevRy, a.hex, this.swirlPhase);
        ctx.restore();
      }

      // 3) Crisp cut line flash during Phase 1
      if (sliceT > 0.05 && scoopT < 0.25) {
        const lineAlpha = (1 - scoopT / 0.25) * 0.7;
        const cutTop = a.prevCy - a.prevRy * 1.15;
        const cutBot = cutTop + a.prevRy * 2.3 * easeOutCubic(sliceT);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${lineAlpha})`;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.prevCx, cutTop);
        ctx.lineTo(a.prevCx, cutBot);
        ctx.stroke();
        ctx.restore();
      }

      // 4) Flying glossy paint droplets kicked off to the right
      if (scoopT > 0.02) {
        for (const d of a.drops) {
          const dx = d.x + d.vx * scoopEase;
          const dy = d.y + d.vy * scoopEase + 48 * scoopT * scoopT;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - scoopT * 1.15);
          ctx.fillStyle = a.hex;
          ctx.beginPath();
          ctx.arc(dx, dy, d.r * (1 - scoopT * 0.45), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          ctx.beginPath();
          ctx.arc(dx - d.r * 0.25, dy - d.r * 0.25, d.r * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 5) Animated Metallic Palette Knife performing the slice & scoop!
      let kx, ky, kAngle;
      if (t <= 0.28) {
        const s = easeInOut(sliceT);
        kx = a.prevCx + 2;
        ky = a.prevCy - a.prevRy * 1.25 + s * a.prevRy * 1.45;
        kAngle = -0.78 + s * 0.22;
      } else {
        kx = a.prevCx + 6 + slideX * 0.96;
        ky = a.prevCy + a.prevRy * 0.2 + slideY * 0.9;
        kAngle = -0.56 + scoopEase * 0.34;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.pow(Math.max(0, scoopT - 0.55) / 0.45, 2));
      this._drawPaletteKnifeAt(ctx, kx, ky, kAngle, true, a.hex);
      ctx.restore();

      return true;
    }

    _loop() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      this._drawPaper(ctx);

      if (this.tossAnim && this._drawTossHalfAnimation(ctx)) {
        ctx.restore();
        this._raf = requestAnimationFrame(() => this._loop());
        return;
      }

      // Draw knife smear strokes spread across the horizontal paper
      for (const s of this.smears) {
        ctx.save();
        ctx.strokeStyle = hexToRgba(s.color, s.alpha);
        ctx.lineWidth = s.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();

        // Knife-edge specular highlight along smear
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = Math.max(2, s.width * 0.16);
        ctx.beginPath();
        ctx.moveTo(s.x1 - 2, s.y1 - s.width * 0.22);
        ctx.lineTo(s.x2 - 2, s.y2 - s.width * 0.22);
        ctx.stroke();
        ctx.restore();
      }

      // Draw horizontal paint spread (either existing base or blended result)
      if (this.spread) {
        drawHorizontalPaintSpread(
          ctx,
          this.spread.cx,
          this.spread.cy,
          this.spread.rx,
          this.spread.ry,
          this.spread.hex,
          this.swirlPhase
        );
      } else if (this.blobs.length > 1 && this.mixProgress > 0.12 && this.targetMixedHex) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.95, this.mixProgress * 1.08);
        drawHorizontalPaintSpread(
          ctx,
          this.width / 2,
          this.height / 2,
          this._spreadRx(this.totalUnits) * (0.65 + this.mixProgress * 0.35),
          this._spreadRy(this.totalUnits) * (0.7 + this.mixProgress * 0.3),
          this.targetMixedHex,
          this.swirlPhase
        );
        ctx.restore();
      }

      // Draw unmixed glossy paint dollops
      for (const b of this.blobs) {
        b.scale += (1 - b.scale) * 0.22;
        const alpha = this.needsStir ? Math.max(0.12, 1 - this.mixProgress * 0.88) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        drawGlossyDollop(ctx, b.x, b.y, b.r * b.scale, b.hex, b.swirl);
        ctx.restore();
      }

      this._drawStirGuide(ctx);
      this._drawPaletteKnife(ctx);

      ctx.restore();
      this._raf = requestAnimationFrame(() => this._loop());
    }

    destroy() {
      if (this._raf) cancelAnimationFrame(this._raf);
      if (this._ro) this._ro.disconnect();
      window.removeEventListener('resize', this._onResize);
    }
  }

  global.PaintCanvas = {
    SoundFX,
    PaintMixingCanvas,
    drawGlossyDollop,
    renderDollopDataUrl,
  };
})(window);
