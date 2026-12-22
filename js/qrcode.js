/**
 * Pure JavaScript Zero-Dependency ISO/IEC 18004 QR Code Generator
 * Supports Byte Mode (UTF-8), Error Correction Level M, Versions 1..14 (up to 358 bytes)
 * Outputs crisp SVG and downloadable PNG (including Challenge Poster Card & Player Score Card PNG).
 */
(function (global) {
  'use strict';

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return rem;
  }

  // Version specs for ECC Level M (versions 1..14):
  // [totalDataCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignmentCoords]
  const VERSION_M = [
    null,
    [16, 10, 1, 16, 0, 0, []],
    [28, 16, 1, 28, 0, 0, [6, 18]],
    [44, 26, 1, 44, 0, 0, [6, 22]],
    [64, 18, 2, 32, 0, 0, [6, 26]],
    [86, 24, 2, 43, 0, 0, [6, 30]],
    [108, 16, 4, 27, 0, 0, [6, 34]],
    [124, 18, 4, 31, 0, 0, [6, 22, 38]],
    [154, 22, 2, 38, 2, 39, [6, 24, 42]],
    [182, 22, 3, 36, 2, 37, [6, 26, 46]],
    [216, 26, 4, 43, 1, 44, [6, 28, 50]],
    [254, 30, 1, 50, 4, 51, [6, 30, 54]],
    [290, 22, 6, 36, 2, 37, [6, 32, 58]],
    [334, 22, 8, 37, 1, 38, [6, 34, 62]],
    [365, 24, 4, 40, 5, 41, [6, 26, 46, 66]],
  ];

  const FORMAT_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

  const VERSION_BITS = {
    7: 0x07c94,
    8: 0x085bc,
    9: 0x09a99,
    10: 0x0a4d3,
    11: 0x0bbf6,
    12: 0x0c762,
    13: 0x0d847,
    14: 0x0e60d,
  };

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(str));
    const out = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  function encodeData(text) {
    const bytes = utf8Bytes(text);
    let version = -1;
    for (let v = 1; v < VERSION_M.length; v++) {
      const cap = VERSION_M[v][0];
      const countBits = v <= 9 ? 8 : 16;
      if (4 + countBits + bytes.length * 8 <= cap * 8) {
        version = v;
        break;
      }
    }
    if (version < 0) throw new Error('網址資料過長，請縮短挑戰名稱或提示文字');

    const [totalData, ecPerBlock, g1B, g1D, g2B, g2D] = VERSION_M[version];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);

    const totalBits = totalData * 8;
    const term = Math.min(4, totalBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      codewords.push(v);
    }

    const pads = [0xec, 0x11];
    let pi = 0;
    while (codewords.length < totalData) {
      codewords.push(pads[pi & 1]);
      pi++;
    }

    const blocks = [];
    let offset = 0;
    for (let i = 0; i < g1B; i++) {
      const data = codewords.slice(offset, offset + g1D);
      offset += g1D;
      blocks.push({ data, ec: rsRemainder(data, ecPerBlock) });
    }
    for (let i = 0; i < g2B; i++) {
      const data = codewords.slice(offset, offset + g2D);
      offset += g2D;
      blocks.push({ data, ec: rsRemainder(data, ecPerBlock) });
    }

    const finalBytes = [];
    const maxDataLen = Math.max(g1D, g2D);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of blocks) {
        if (i < blk.data.length) finalBytes.push(blk.data[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const blk of blocks) finalBytes.push(blk.ec[i]);
    }

    return { version, bytes: finalBytes };
  }

  function createMatrix(size) {
    return Array.from({ length: size }, () => new Int8Array(size));
  }

  function buildBaseMatrix(version) {
    const size = version * 4 + 17;
    const mat = createMatrix(size);
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mat[r][c] = dark ? 2 : 1;
      isFunc[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark =
            inBox &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, dark);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    const coords = VERSION_M[version][6];
    for (const r of coords) {
      for (const c of coords) {
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunc(8, i, false);
        setFunc(i, 8, false);
      }
    }
    for (let i = size - 8; i < size; i++) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
    setFunc(size - 8, 8, true);

    if (version >= 7) {
      const vbits = VERSION_BITS[version];
      for (let i = 0; i < 18; i++) {
        const bit = ((vbits >> i) & 1) === 1;
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    return { size, mat, isFunc };
  }

  function applyMask(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function writeFormat(mat, size, mask) {
    const bits = FORMAT_M[mask];
    for (let i = 0; i < 15; i++) {
      const dark = ((bits >> i) & 1) === 1 ? 2 : 1;
      if (i < 6) mat[i][8] = dark;
      else if (i < 8) mat[i + 1][8] = dark;
      else mat[size - 15 + i][8] = dark;
      if (i < 8) mat[8][size - 1 - i] = dark;
      else if (i < 9) mat[8][15 - i] = dark;
      else mat[8][14 - i] = dark;
    }
  }

  function penaltyScore(mat, size) {
    let score = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (mat[r][c] === mat[r][c - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else run = 1;
      }
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (mat[r][c] === mat[r - 1][c]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else run = 1;
      }
    }
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
      }
    }
    let dark = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (mat[r][c] === 2) dark++;
    score += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
    return score;
  }

  function generate(text) {
    const { version, bytes } = encodeData(text);
    const base = buildBaseMatrix(version);
    const { size, isFunc } = base;

    const dataMat = base.mat.map((row) => Int8Array.from(row));
    let bitIdx = 0;
    const totalBits = bytes.length * 8;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (isFunc[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (bytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          dataMat[r][c] = bit ? 2 : 1;
        }
      }
      upward = !upward;
    }

    let bestMask = 0;
    let bestScore = Infinity;
    let bestMat = null;

    for (let mask = 0; mask < 8; mask++) {
      const m = dataMat.map((row) => Int8Array.from(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && applyMask(mask, r, c)) {
            m[r][c] = m[r][c] === 2 ? 1 : 2;
          }
        }
      }
      writeFormat(m, size, mask);
      const sc = penaltyScore(m, size);
      if (sc < bestScore) {
        bestScore = sc;
        bestMask = mask;
        bestMat = m;
      }
    }

    return { version, size, mask: bestMask, modules: bestMat.map((row) => Array.from(row, (v) => v === 2)) };
  }

  function toSvg(text, opts) {
    const o = Object.assign({ size: 240, margin: 3, dark: '#1B1D24', light: '#FFFFFF' }, opts);
    const qr = generate(text);
    const dim = qr.size + o.margin * 2;
    let paths = '';
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) paths += `M${c + o.margin},${r + o.margin}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${o.size}" height="${o.size}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="${o.light}" rx="0.6"/><path d="${paths}" fill="${o.dark}"/></svg>`;
  }

  function renderToCanvas(canvas, text, opts) {
    const o = Object.assign({ size: 512, margin: 4, dark: '#1B1D24', light: '#FFFFFF' }, opts);
    const qr = generate(text);
    const dim = qr.size + o.margin * 2;
    const cell = Math.floor(o.size / dim);
    const realSize = cell * dim;
    canvas.width = realSize;
    canvas.height = realSize;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = o.light;
    ctx.fillRect(0, 0, realSize, realSize);
    ctx.fillStyle = o.dark;
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) ctx.fillRect((c + o.margin) * cell, (r + o.margin) * cell, cell, cell);
      }
    }
    return canvas;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function renderPosterCard(challenge, url) {
    const W = 800;
    const H = 1040;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 44, 44, W - 88, H - 88, 36);
    ctx.fill();

    const swPad = 72;
    const swW = W - swPad * 2;
    const swH = 290;
    ctx.fillStyle = challenge.hex;
    roundRect(ctx, swPad, 78, swW, swH, 26);
    ctx.fill();

    const grad = ctx.createLinearGradient(swPad, 78, swPad + swW, 78 + swH);
    grad.addColorStop(0, 'rgba(255,255,255,0.22)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = grad;
    roundRect(ctx, swPad, 78, swW, swH, 26);
    ctx.fill();

    const textColor = global.ColorEngine ? global.ColorEngine.getContrastTextColor(challenge.hex) : '#FFFFFF';
    ctx.fillStyle = textColor === '#FFFFFF' ? 'rgba(0,0,0,0.24)' : 'rgba(255,255,255,0.45)';
    roundRect(ctx, swPad + 24, 102, 196, 40, 20);
    ctx.fill();
    ctx.fillStyle = textColor;
    ctx.font = '600 18px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎨 調色挑戰邀請', swPad + 122, 128);

    ctx.fillStyle = '#1E2028';
    ctx.font = '700 38px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(challenge.name || '神秘調色挑戰', W / 2, 434);

    ctx.fillStyle = '#6B7080';
    ctx.font = '500 22px "Segoe UI", "Microsoft JhengHei", sans-serif';
    const sub = challenge.showHexToPlayer
      ? `目標色號 ${challenge.hex} · 掃描 QR Code 挑戰調出這個顏色`
      : '你能調出這個顏色嗎？掃描 QR Code 立即挑戰！';
    ctx.fillText(sub, W / 2, 476);

    const qrCanvas = document.createElement('canvas');
    renderToCanvas(qrCanvas, url, { size: 360, margin: 3, dark: '#1E2028', light: '#FFFFFF' });
    const qrSize = 350;
    const qrX = (W - qrSize) / 2;
    const qrY = 516;
    ctx.strokeStyle = '#E6E2DA';
    ctx.lineWidth = 3;
    roundRect(ctx, qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 26);
    ctx.stroke();
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    ctx.fillStyle = '#8A8F9E';
    ctx.font = '500 17px Consolas, monospace';
    const shortUrl = url.length > 56 ? url.slice(0, 53) + '...' : url;
    ctx.fillText(shortUrl, W / 2, 932);

    ctx.fillStyle = '#B0B4C0';
    ctx.font = '600 16px "Segoe UI", sans-serif';
    ctx.fillText('COLORMATCH STUDIO', W / 2, 968);

    return canvas;
  }

  /**
   * Renders a shareable Player Score Card PNG (perfect for sharing results back to group chats!)
   */
  function renderScoreCard(result) {
    const W = 760;
    const H = 680;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 36, 36, W - 72, H - 72, 32);
    ctx.fill();

    // Header
    ctx.fillStyle = '#6B7080';
    ctx.font = '700 18px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎨 COLORMATCH STUDIO 調色成績單', W / 2, 86);

    ctx.fillStyle = '#1E2028';
    ctx.font = '800 32px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.fillText(result.challengeName || '調色挑戰', W / 2, 132);

    // Split swatches
    const bx = 76, by = 162, bw = W - 152, bh = 220;
    ctx.save();
    roundRect(ctx, bx, by, bw, bh, 24);
    ctx.clip();

    ctx.fillStyle = result.targetHex;
    ctx.fillRect(bx, by, bw / 2, bh);
    ctx.fillStyle = result.mixedHex;
    ctx.fillRect(bx + bw / 2, by, bw / 2, bh);

    const tCol = global.ColorEngine.getContrastTextColor(result.targetHex);
    ctx.fillStyle = tCol;
    ctx.textAlign = 'left';
    ctx.font = '700 18px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.fillText('目標色票', bx + 22, by + 38);
    ctx.font = '800 24px Consolas, monospace';
    ctx.fillText(result.targetHex, bx + 22, by + bh - 26);

    const mCol = global.ColorEngine.getContrastTextColor(result.mixedHex);
    ctx.fillStyle = mCol;
    ctx.textAlign = 'right';
    ctx.font = '700 18px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.fillText('我的調色', bx + bw - 22, by + 38);
    ctx.font = '800 24px Consolas, monospace';
    ctx.fillText(result.mixedHex, bx + bw - 22, by + bh - 26);
    ctx.restore();

    // Accuracy big score
    ctx.fillStyle = '#3B5BDB';
    ctx.font = '900 72px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${result.accuracy}%`, W / 2, 474);

    ctx.fillStyle = '#6B7080';
    ctx.font = '600 20px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.fillText(result.tierText || '', W / 2, 514);

    // Recipe summary
    const recipeText = (result.recipe || [])
      .map((r) => `${r.name}×${global.ColorEngine.formatUnits(r.amount)}`)
      .join('  ·  ');
    ctx.fillStyle = '#8A8F9E';
    ctx.font = '500 16px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.fillText(`配方：${recipeText}`, W / 2, 566);

    if (result.playerName) {
      ctx.fillStyle = '#1E2028';
      ctx.font = '700 18px "Segoe UI", "Microsoft JhengHei", sans-serif';
      ctx.fillText(`挑戰者：${result.playerName}`, W / 2, 608);
    }

    return canvas;
  }

  global.QRCodeGen = {
    generate,
    toSvg,
    renderToCanvas,
    renderPosterCard,
    renderScoreCard,
  };
})(window);
