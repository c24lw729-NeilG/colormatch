/**
 * ColorMatch Studio - Interactive 3D Glossy Paint Mixing Dish & Palette Knife Engine
 * Supports mouse & touch dragging, swirl blending, homogeneity detection, and Web Audio SFX.
 */
(function (global) {
  'use strict';

  // Subtle synthesized sound effects (no external audio files needed)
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
      if (t - this.lastStirSound < 95) return;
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
   * Draw a sculpted, glossy 3D paint dollop at (x, y) with radius r
   */
  function drawGlossyDollop(ctx, x, y, r, hex, swirlAngle) {
    const angle = swirlAngle || 0;
    ctx.save();
    ctx.translate(x, y);

    // Contact shadow
    ctx.save();
    ctx.shadowColor = 'rgba(20, 22, 32, 0.24)';
    ctx.shadowBlur = r * 0.34;
    ctx.shadowOffsetX = r * 0.08;
    ctx.shadowOffsetY = r * 0.14;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.fillStyle = shadeHex(hex, -14);
    ctx.fill();
    ctx.restore();

    // Base body radial shading (3D dome volume)
    const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.06, 0, 0, r);
    bodyGrad.addColorStop(0, shadeHex(hex, 22));
    bodyGrad.addColorStop(0.55, hex);
    bodyGrad.addColorStop(0.88, shadeHex(hex, -18));
    bodyGrad.addColorStop(1, shadeHex(hex, -34));

    ctx.beginPath();
    // Slight organic wobble so it feels like hand-squeezed paint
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

    // Sculpted impasto swirl ridge inside the dollop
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

    // Dark companion crease for ridge depth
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

    // Primary wet gloss highlight (curved crescent upper-left)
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

    // Sharp pinpoint specular dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.18, -r * 0.48, r * 0.12, r * 0.055, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Center dimple highlight (like paint squeezed from a tube)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.arc(-r * 0.04, -r * 0.04, r * 0.09, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Generate a glossy dollop PNG data URL for palette buttons & swatch book cards
   */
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
   * Interactive Paint Dish Widget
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
      this.height = 340;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Visual paint blobs currently sitting on the dish
      this.blobs = [];
      // Swirl ribbons created while dragging the knife
      this.swirls = [];
      // True mixed target hex (Kubelka-Munk)
      this.targetMixedHex = null;
      // 0..1 stirring completion (1 = fully mixed)
      this.mixProgress = 1;
      this.needsStir = false;
      this.swirlPhase = 0;

      // Pointer & palette knife state
      this.pointer = { x: 0, y: 0, active: false, down: false, prevX: 0, prevY: 0, angle: -0.65 };
      this.knifeColor = null;

      this._raf = null;
      this._bindEvents();
      this.resize();
      this._loop();
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width));
      const measuredH = Math.floor(rect.height);
      const h = measuredH >= 130 ? measuredH : Math.max(180, Math.min(340, Math.floor(w * 0.62)));
      if (w === this.width && h === this.height && this.canvas.width === Math.floor(w * this.dpr)) return;
      const prevCx = this.width / 2;
      const prevCy = this.height / 2;
      this.width = w;
      this.height = h;
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';

      // Keep existing blobs centered on resize
      const dx = this.width / 2 - prevCx;
      const dy = this.height / 2 - prevCy;
      for (const b of this.blobs) {
        b.x += dx;
        b.y += dy;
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
        if (this.blobs.length === 0) return;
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
        const p = getPos(e);
        this.pointer.active = true;
        const dx = p.x - this.pointer.x;
        const dy = p.y - this.pointer.y;
        const dist = Math.hypot(dx, dy);
        this.pointer.prevX = this.pointer.x;
        this.pointer.prevY = this.pointer.y;
        this.pointer.x = p.x;
        this.pointer.y = p.y;

        if (this.pointer.down && this.blobs.length > 0 && dist > 0.5) {
          this.pointer.angle = Math.atan2(dy, dx) * 0.28 - 0.62;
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

    /**
     * Add a new paint dollop onto the dish and update the target mixed color
     */
    addPaintDollop(hex, newTargetMixedHex, totalUnits) {
      const cx = this.width / 2;
      const cy = this.height / 2;
      const spread = Math.min(this.width, this.height) * 0.2;

      const hadExisting = this.blobs.length > 0;
      const prevMixed = this.targetMixedHex;

      // If previous mix was already uniform, collapse old blobs into one center puddle first
      if (hadExisting && !this.needsStir && prevMixed) {
        const baseR = this._puddleRadius(Math.max(1, totalUnits - 1));
        this.blobs = [
          {
            x: cx,
            y: cy,
            tx: cx,
            ty: cy,
            r: baseR,
            targetR: baseR,
            hex: prevMixed,
            origHex: prevMixed,
            scale: 1,
            swirl: this.swirlPhase,
          },
        ];
      }

      // Position new dollop slightly offset so player visibly sees the unmixed color
      const idx = this.blobs.length;
      const angle = idx === 0 ? 0 : (idx * 2.15 + Math.random() * 0.5) % (Math.PI * 2);
      const dist = idx === 0 ? 0 : spread * (0.55 + Math.random() * 0.45);
      const bx = cx + Math.cos(angle) * dist;
      const by = cy + Math.sin(angle) * dist;

      const newR = Math.min(this.width, this.height) * (idx === 0 ? 0.16 : 0.115);

      this.blobs.push({
        x: bx,
        y: by,
        tx: bx,
        ty: by,
        r: newR,
        targetR: newR,
        hex: hex,
        origHex: hex,
        scale: 0.15, // pop-in animation
        swirl: Math.random() * Math.PI * 2,
      });

      this.targetMixedHex = newTargetMixedHex;

      // Check if all blobs are already the exact same color
      const distinctColors = new Set(this.blobs.map((b) => b.origHex.toUpperCase()));
      if (distinctColors.size <= 1) {
        this.mixProgress = 1;
        this.needsStir = false;
        this.knifeColor = newTargetMixedHex;
        // Merge into single smooth dollop
        const r = this._puddleRadius(totalUnits);
        this.blobs = [
          {
            x: cx,
            y: cy,
            tx: cx,
            ty: cy,
            r: r,
            targetR: r,
            hex: newTargetMixedHex,
            origHex: newTargetMixedHex,
            scale: hadExisting ? 0.92 : 0.25,
            swirl: this.swirlPhase,
          },
        ];
      } else {
        this.mixProgress = 0;
        this.needsStir = true;
      }

      this.sound.playPlop();
      this._emitState();
    }

    /**
     * Restore exact state (used for Undo / Toss Half / Clear)
     */
    setUniformState(hex, totalUnits) {
      this.swirls = [];
      if (!hex || totalUnits <= 0) {
        this.blobs = [];
        this.targetMixedHex = null;
        this.mixProgress = 1;
        this.needsStir = false;
        this.knifeColor = null;
        this._emitState();
        return;
      }
      const cx = this.width / 2;
      const cy = this.height / 2;
      const r = this._puddleRadius(totalUnits);
      this.targetMixedHex = hex;
      this.mixProgress = 1;
      this.needsStir = false;
      this.knifeColor = hex;
      this.blobs = [
        {
          x: cx,
          y: cy,
          tx: cx,
          ty: cy,
          r: r,
          targetR: r,
          hex: hex,
          origHex: hex,
          scale: 0.78,
          swirl: this.swirlPhase,
        },
      ];
      this._emitState();
    }

    _puddleRadius(units) {
      const base = Math.min(this.width, this.height);
      const frac = Math.min(1, Math.sqrt(Math.max(0.5, units) / 10));
      return base * (0.16 + frac * 0.17);
    }

    _handleStir(px, py, dist) {
      const cx = this.width / 2;
      const cy = this.height / 2;
      const activeZone = Math.min(this.width, this.height) * 0.42;
      const distFromCenter = Math.hypot(px - cx, py - cy);
      if (distFromCenter > activeZone) return;

      // Pick up color onto palette knife tip
      let nearest = this.blobs[0];
      let minD = Infinity;
      for (const b of this.blobs) {
        const d = Math.hypot(px - b.x, py - b.y);
        if (d < minD) {
          minD = d;
          nearest = b;
        }
      }
      if (nearest) {
        this.knifeColor = lerpColor(nearest.hex, this.targetMixedHex || nearest.hex, Math.max(0.25, this.mixProgress));
      }

      // Add swirl ribbon trail
      if (dist > 2) {
        this.swirls.push({
          x1: this.pointer.prevX,
          y1: this.pointer.prevY,
          x2: px,
          y2: py,
          color: this.knifeColor || this.targetMixedHex || '#cccccc',
          width: Math.min(26, Math.max(10, dist * 0.65)),
          life: 1.0,
        });
        if (this.swirls.length > 55) this.swirls.shift();
      }

      this.swirlPhase += dist * 0.012;
      this.sound.playStir(dist);

      // Advance mixing progress
      if (this.needsStir) {
        const step = Math.min(0.055, dist / 620);
        this.mixProgress = Math.min(1, this.mixProgress + step);

        // Pull blobs toward center & blend colors smoothly
        for (const b of this.blobs) {
          const pull = 0.08 + this.mixProgress * 0.14;
          b.x += (cx - b.x) * pull + (px - b.x) * 0.045;
          b.y += (cy - b.y) * pull + (py - b.y) * 0.045;
          b.hex = lerpColor(b.origHex, this.targetMixedHex, Math.pow(this.mixProgress, 0.85));
          b.swirl += dist * 0.02;
        }

        if (this.mixProgress >= 0.98) {
          this.mixProgress = 1;
          this.needsStir = false;
          this.knifeColor = this.targetMixedHex;
          // Collapse into one lush uniform puddle
          const r = Math.min(this.width, this.height) * 0.27;
          this.blobs = [
            {
              x: cx,
              y: cy,
              tx: cx,
              ty: cy,
              r: r,
              targetR: r,
              hex: this.targetMixedHex,
              origHex: this.targetMixedHex,
              scale: 1,
              swirl: this.swirlPhase,
            },
          ];
          this.sound.playChime(false);
          this._emitState();
        } else {
          this._emitState();
        }
      } else {
        // Already uniform — still allow playful swirling!
        for (const b of this.blobs) {
          b.swirl += dist * 0.014;
        }
      }
    }

    _emitState() {
      this.opts.onStateChange({
        hasPaint: this.blobs.length > 0,
        needsStir: this.needsStir,
        mixProgress: this.mixProgress,
        mixedHex: this.targetMixedHex,
      });
    }

    _drawDish(ctx) {
      const w = this.width;
      const h = this.height;
      const cx = w / 2;
      const cy = h / 2;

      // Clean ceramic mixing tray surface
      const bg = ctx.createRadialGradient(cx, cy - h * 0.1, 10, cx, cy, Math.max(w, h) * 0.72);
      bg.addColorStop(0, '#FFFFFF');
      bg.addColorStop(0.75, '#F8F6F1');
      bg.addColorStop(1, '#EFECE4');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle circular mixing well indent
      const wellR = Math.min(w, h) * 0.41;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, wellR, 0, Math.PI * 2);
      const wellGrad = ctx.createRadialGradient(cx + 6, cy + 8, wellR * 0.1, cx, cy, wellR);
      wellGrad.addColorStop(0, 'rgba(255,255,255,0.65)');
      wellGrad.addColorStop(0.88, 'rgba(232,228,220,0.22)');
      wellGrad.addColorStop(1, 'rgba(180,175,165,0.20)');
      ctx.fillStyle = wellGrad;
      ctx.fill();
      ctx.restore();

      // Empty state hint
      if (this.blobs.length === 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(140, 145, 160, 0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * 0.24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#8E93A2';
        ctx.font = '600 15px "Segoe UI", "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('點擊下方顏料擠到調色盤上', cx, cy + 5);
        ctx.restore();
      }
    }

    _drawStirGuide(ctx) {
      if (!this.needsStir || this.blobs.length === 0) return;
      const cx = this.width / 2;
      const cy = this.height / 2;
      const guideR = Math.min(this.width, this.height) * 0.35;

      ctx.save();
      // Dashed circle
      ctx.strokeStyle = 'rgba(85, 92, 115, 0.32)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.arc(cx, cy, guideR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Progress arc around circle
      if (this.mixProgress > 0.01) {
        ctx.strokeStyle = this.targetMixedHex || '#6C63FF';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, guideR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.mixProgress);
        ctx.stroke();
      }

      // Floating prompt pill at bottom of dish
      const pct = Math.round(this.mixProgress * 100);
      const label = pct > 5 ? `攪拌中 ${pct}% — 繼續畫圈拌勻！` : '用畫刀拖曳攪拌均勻！';
      ctx.font = '600 13px "Segoe UI", "Microsoft JhengHei", sans-serif';
      const tw = ctx.measureText(label).width;
      const pw = tw + 28;
      const ph = 30;
      const px = cx - pw / 2;
      const py = this.height - 42;

      ctx.fillStyle = 'rgba(26, 28, 36, 0.82)';
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 15);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, py + 20);
      ctx.restore();
    }

    _drawPaletteKnife(ctx) {
      if (!this.pointer.active || this.blobs.length === 0) return;
      const { x, y, angle, down } = this.pointer;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + (down ? 0.14 : 0));

      // Shadow
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 8;

      // Steel blade (trowel shape pointing to (0,0))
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

      // Paint residue on knife tip
      if (this.knifeColor) {
        ctx.fillStyle = this.knifeColor;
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

      // Brass ferrule
      ctx.fillStyle = '#C9A24D';
      ctx.fillRect(58, -4.5, 11, 9);

      // Warm wooden handle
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

    _loop() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      this._drawDish(ctx);

      // Draw blended base puddle during mid-stir
      if (this.blobs.length > 1 && this.mixProgress > 0.15 && this.targetMixedHex) {
        const cx = this.width / 2;
        const cy = this.height / 2;
        const r = Math.min(this.width, this.height) * (0.18 + this.mixProgress * 0.1);
        ctx.save();
        ctx.globalAlpha = Math.min(0.92, this.mixProgress * 1.05);
        drawGlossyDollop(ctx, cx, cy, r, this.targetMixedHex, this.swirlPhase);
        ctx.restore();
      }

      // Draw individual dollops
      for (const b of this.blobs) {
        b.scale += (1 - b.scale) * 0.22;
        const alpha = this.needsStir && this.blobs.length > 1 ? Math.max(0.15, 1 - this.mixProgress * 0.85) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        drawGlossyDollop(ctx, b.x, b.y, b.r * b.scale, b.hex, b.swirl);
        ctx.restore();
      }

      // Draw swirl ribbons & decay
      for (let i = this.swirls.length - 1; i >= 0; i--) {
        const s = this.swirls[i];
        s.life -= this.needsStir ? 0.018 : 0.04;
        if (s.life <= 0) {
          this.swirls.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = hexToRgba(s.color, s.life * 0.65);
        ctx.lineWidth = s.width * s.life;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255,255,255,${s.life * 0.28})`;
        ctx.lineWidth = Math.max(1.5, s.width * s.life * 0.22);
        ctx.beginPath();
        ctx.moveTo(s.x1 - 2, s.y1 - 2);
        ctx.lineTo(s.x2 - 2, s.y2 - 2);
        ctx.stroke();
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
