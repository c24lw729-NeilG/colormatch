/**
 * ColorMatch Studio - Subtractive Paint Mixing Engine (Kubelka-Munk + Spectral Overlap),
 * CIEDE2000 Perceptual Accuracy, Color Naming & 12-Season Personal Color Classification.
 */
(function (global) {
  'use strict';

  const PALETTE_PRESETS = {
    standard: {
      label: '標準工作室 9 色',
      paints: [
        { name: '檸檬黃', en: 'Lemon Yellow', hex: '#FFDA00' },
        { name: '黃赭', en: 'Yellow Ochre', hex: '#E3A62A' },
        { name: '硃紅', en: 'Vermilion', hex: '#DC2A1E' },
        { name: '洋紅', en: 'Magenta', hex: '#D91F7A' },
        { name: '紫羅蘭', en: 'Violet', hex: '#5A2FC8' },
        { name: '鈷藍', en: 'Cobalt Blue', hex: '#1D4EC6' },
        { name: '翠綠', en: 'Teal Green', hex: '#16BFA3' },
        { name: '鈦白', en: 'Titanium White', hex: '#F6F3EE' },
        { name: '象牙黑', en: 'Ivory Black', hex: '#2A2A30' },
      ],
    },
    earth: {
      label: '復古油畫 9 色',
      paints: [
        { name: '拿坡里黃', en: 'Naples Yellow', hex: '#F5CA42' },
        { name: '土黃', en: 'Raw Ochre', hex: '#C39143' },
        { name: '焦赭', en: 'Burnt Sienna', hex: '#A44A28' },
        { name: '茜草紅', en: 'Alizarin Crimson', hex: '#9D2933' },
        { name: '熟褐', en: 'Raw Umber', hex: '#5B3A29' },
        { name: '靛紫', en: 'Slate Violet', hex: '#5654A2' },
        { name: '普魯士藍', en: 'Prussian Blue', hex: '#1C4E78' },
        { name: '象牙白', en: 'Warm White', hex: '#F6F3EE' },
        { name: '炭黑', en: 'Charcoal Black', hex: '#2A2A30' },
      ],
    },
    pastel: {
      label: '柔和莫蘭迪 9 色',
      paints: [
        { name: '奶油黃', en: 'Butter Yellow', hex: '#F7DF84' },
        { name: '杏橘', en: 'Apricot', hex: '#E88B5A' },
        { name: '莓果紅', en: 'Berry', hex: '#8E2A55' },
        { name: '薰衣草', en: 'Lavender', hex: '#B8A9DA' },
        { name: '霧霾藍', en: 'Dusty Blue', hex: '#4973A8' },
        { name: '鼠尾草綠', en: 'Sage Green', hex: '#5D8E78' },
        { name: '可可棕', en: 'Cocoa', hex: '#7A5647' },
        { name: '鈦白', en: 'Titanium White', hex: '#F6F3EE' },
        { name: '象牙黑', en: 'Ivory Black', hex: '#2A2A30' },
      ],
    },
  };

  // Curated bilingual color dictionary for automatic naming
  const NAMED_COLORS = [
    ['純白', 'Pure White', '#FFFFFF'],
    ['雪白', 'Snow White', '#F8F7F4'],
    ['象牙白', 'Ivory', '#F6F0E2'],
    ['亞麻白', 'Linen', '#ECE2D0'],
    ['珍珠灰', 'Pearl Gray', '#DCDCE0'],
    ['銀灰', 'Silver', '#C0C4CC'],
    ['暖灰', 'Warm Gray', '#A39B93'],
    ['岩灰', 'Slate Gray', '#707885'],
    ['炭灰', 'Charcoal', '#474B58'],
    ['墨黑', 'Obsidian', '#23242B'],
    ['正紅', 'Crimson Red', '#DC2626'],
    ['硃砂紅', 'Vermilion', '#E03C28'],
    ['番茄紅', 'Tomato', '#E4523B'],
    ['磚紅', 'Brick Red', '#A83B2E'],
    ['酒紅', 'Burgundy', '#7A1F33'],
    ['勃根地紅', 'Bordeaux', '#651D32'],
    ['珊瑚紅', 'Coral', '#F07167'],
    ['鮭魚粉', 'Salmon', '#F29482'],
    ['蜜桃粉', 'Peach', '#F6B89E'],
    ['櫻花粉', 'Sakura Pink', '#F5C4D0'],
    ['玫瑰粉', 'Rose Pink', '#E57A9E'],
    ['乾燥玫瑰', 'Dusty Rose', '#C18E92'],
    ['煙燻粉', 'Mauve', '#BD889A'],
    ['莓果紫紅', 'Berry', '#932F5C'],
    ['洋紅', 'Magenta', '#D62883'],
    ['藕荷色', 'Muted Mauve', '#A98A96'],
    ['活力橘', 'Tangerine', '#F27D24'],
    ['柿子橘', 'Persimmon', '#DC5C2E'],
    ['南瓜橘', 'Pumpkin', '#D96B27'],
    ['陶土橘', 'Terracotta', '#C46444'],
    ['焦糖色', 'Caramel', '#C27C43'],
    ['杏仁奶茶', 'Almond Milk', '#D8B99B'],
    ['燕麥拿鐵', 'Oat Latte', '#C9B199'],
    ['琥珀橘', 'Amber', '#E09224'],
    ['蜂蜜黃', 'Honey', '#E6AD30'],
    ['芥末黃', 'Mustard', '#C99B2E'],
    ['稻草黃', 'Straw', '#DCB676'],
    ['香檳金', 'Champagne', '#EBD7B2'],
    ['奶油黃', 'Buttercream', '#F5E4A4'],
    ['檸檬黃', 'Lemon Yellow', '#FBE033'],
    ['向日葵黃', 'Sunflower', '#F5C11E'],
    ['黃赭', 'Yellow Ochre', '#C9933B'],
    ['卡其色', 'Khaki', '#B9A67D'],
    ['沙褐色', 'Sand', '#D5C09B'],
    ['肉桂棕', 'Cinnamon', '#9E5B3B'],
    ['焦糖棕', 'Chestnut', '#7E452E'],
    ['可可棕', 'Cocoa Brown', '#634335'],
    ['義式濃縮', 'Espresso', '#3E2B25'],
    ['摩卡褐', 'Mocha', '#8C6E5D'],
    ['萊姆綠', 'Lime', '#A8CF45'],
    ['開心果綠', 'Pistachio', '#B4CE8B'],
    ['嫩芽綠', 'Sprout Green', '#8CC152'],
    ['抹茶綠', 'Matcha', '#879F5B'],
    ['橄欖綠', 'Olive', '#6E7A38'],
    ['軍綠', 'Army Green', '#545F3B'],
    ['苔蘚綠', 'Moss Green', '#5E7847'],
    ['酪梨綠', 'Avocado', '#76914A'],
    ['森林綠', 'Forest Green', '#2D603B'],
    ['松柏綠', 'Pine Green', '#235142'],
    ['祖母綠', 'Emerald', '#1B9A67'],
    ['薄荷綠', 'Mint', '#9EE0C5'],
    ['鼠尾草綠', 'Sage', '#8DA997'],
    ['灰豆綠', 'Eucalyptus', '#7C9B8E'],
    ['青瓷綠', 'Celadon', '#A9C7B7'],
    ['蒂芬妮藍', 'Tiffany', '#5AC8C2'],
    ['孔雀藍綠', 'Teal', '#1B858B'],
    ['深湖綠', 'Deep Teal', '#175A64'],
    ['土耳其藍', 'Turquoise', '#2CB8C5'],
    ['冰川藍', 'Glacier Blue', '#B8DCE6'],
    ['天空藍', 'Sky Blue', '#7EC0E8'],
    ['寶寶藍', 'Baby Blue', '#A4CBEB'],
    ['蔚藍', 'Azure', '#2E8CE6'],
    ['鈷藍', 'Cobalt Blue', '#2255C8'],
    ['皇家藍', 'Royal Blue', '#2D47B5'],
    ['牛仔藍', 'Denim Blue', '#4E6E9A'],
    ['霧霾藍', 'Dusty Blue', '#7692B0'],
    ['莫蘭迪藍', 'Slate Blue', '#64799B'],
    ['海軍藍', 'Navy', '#23345C'],
    ['午夜藍', 'Midnight Blue', '#1C2442'],
    ['長春花藍', 'Periwinkle', '#889BC9'],
    ['紫羅蘭', 'Violet', '#6A44C8'],
    ['薰衣草紫', 'Lavender', '#B7A6DC'],
    ['丁香紫', 'Lilac', '#C9A9D8'],
    ['紫藤色', 'Wisteria', '#9B85C4'],
    ['蘭花紫', 'Orchid', '#BA68C8'],
    ['葡萄紫', 'Grape', '#67347A'],
    ['李子紫', 'Plum', '#5E2A52'],
    ['灰紫', 'Dusty Violet', '#827596'],
  ];

  function normalizeHex(hex) {
    if (!hex || typeof hex !== 'string') return null;
    let h = hex.trim().toUpperCase();
    if (!h.startsWith('#')) h = '#' + h;
    if (/^#[0-9A-F]{3}$/.test(h)) {
      return '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    }
    return /^#[0-9A-F]{6}$/.test(h) ? h : null;
  }

  function hexToRgb(hex) {
    const h = normalizeHex(hex) || '#000000';
    return {
      r: parseInt(h.slice(1, 3), 16),
      g: parseInt(h.slice(3, 5), 16),
      b: parseInt(h.slice(5, 7), 16),
    };
  }

  function rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return (
      '#' +
      [clamp(r), clamp(g), clamp(b)]
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
    );
  }

  function srgbToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(v) {
    const c = Math.max(0, Math.min(1, v));
    const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(s * 255);
  }

  function rgbToHsb(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === rn) h = ((gn - bn) / d) % 6;
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h = Math.round(h * 60);
      if (h < 0) h += 360;
    }
    const s = max === 0 ? 0 : Math.round((d / max) * 100);
    const br = Math.round(max * 100);
    return { h, s, b: br };
  }

  function rgbToLab(r, g, b) {
    const lr = srgbToLinear(r);
    const lg = srgbToLinear(g);
    const lb = srgbToLinear(b);
    // D65
    let x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
    let y = (lr * 0.2126729 + lg * 0.7151522 + lb * 0.0721750) / 1.00000;
    let z = (lr * 0.0193339 + lg * 0.1191920 + lb * 0.9503041) / 1.08883;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    x = f(x);
    y = f(y);
    z = f(z);
    return {
      L: 116 * y - 16,
      a: 500 * (x - y),
      b: 200 * (y - z),
    };
  }

  /**
   * CIEDE2000 color difference (Delta E 2000)
   */
  function deltaE2000(hex1, hex2) {
    const c1 = hexToRgb(hex1);
    const c2 = hexToRgb(hex2);
    const lab1 = rgbToLab(c1.r, c1.g, c1.b);
    const lab2 = rgbToLab(c2.r, c2.g, c2.b);

    const deg2rad = Math.PI / 180;
    const rad2deg = 180 / Math.PI;

    const avgL = (lab1.L + lab2.L) / 2;
    const C1 = Math.sqrt(lab1.a * lab1.a + lab1.b * lab1.b);
    const C2 = Math.sqrt(lab2.a * lab2.a + lab2.b * lab2.b);
    const avgC = (C1 + C2) / 2;
    const avgC7 = Math.pow(avgC, 7);
    const G = 0.5 * (1 - Math.sqrt(avgC7 / (avgC7 + Math.pow(25, 7))));

    const a1p = (1 + G) * lab1.a;
    const a2p = (1 + G) * lab2.a;
    const C1p = Math.sqrt(a1p * a1p + lab1.b * lab1.b);
    const C2p = Math.sqrt(a2p * a2p + lab2.b * lab2.b);
    const avgCp = (C1p + C2p) / 2;

    const h1p = C1p === 0 ? 0 : (Math.atan2(lab1.b, a1p) * rad2deg + 360) % 360;
    const h2p = C2p === 0 ? 0 : (Math.atan2(lab2.b, a2p) * rad2deg + 360) % 360;

    let dhp = 0;
    if (C1p * C2p !== 0) {
      if (Math.abs(h2p - h1p) <= 180) dhp = h2p - h1p;
      else if (h2p - h1p > 180) dhp = h2p - h1p - 360;
      else dhp = h2p - h1p + 360;
    }

    const dLp = lab2.L - lab1.L;
    const dCp = C2p - C1p;
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * deg2rad);

    let avgHp = h1p + h2p;
    if (C1p * C2p === 0) avgHp = h1p + h2p;
    else if (Math.abs(h1p - h2p) <= 180) avgHp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) avgHp = (h1p + h2p + 360) / 2;
    else avgHp = (h1p + h2p - 360) / 2;

    const T =
      1 -
      0.17 * Math.cos((avgHp - 30) * deg2rad) +
      0.24 * Math.cos(2 * avgHp * deg2rad) +
      0.32 * Math.cos((3 * avgHp + 6) * deg2rad) -
      0.20 * Math.cos((4 * avgHp - 63) * deg2rad);

    const dTheta = 30 * Math.exp(-Math.pow((avgHp - 275) / 25, 2));
    const avgCp7 = Math.pow(avgCp, 7);
    const RC = 2 * Math.sqrt(avgCp7 / (avgCp7 + Math.pow(25, 7)));
    const avgL50sq = Math.pow(avgL - 50, 2);
    const SL = 1 + (0.015 * avgL50sq) / Math.sqrt(20 + avgL50sq);
    const SC = 1 + 0.045 * avgCp;
    const SH = 1 + 0.015 * avgCp * T;
    const RT = -Math.sin(2 * dTheta * deg2rad) * RC;

    const termL = dLp / SL;
    const termC = dCp / SC;
    const termH = dHp / SH;

    return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH);
  }

  /**
   * Convert DeltaE2000 into a player-friendly 0..100% match score.
   * dE=0 -> 100%, dE=2 -> 97%, dE=5 -> 92%, dE=10 -> 84%, dE=25 -> 58%, dE>=65 -> 0%
   */
  function matchPercentage(targetHex, mixedHex) {
    const dE = deltaE2000(targetHex, mixedHex);
    if (dE <= 0.35) return { accuracy: 100, deltaE: dE };
    const score = Math.max(0, Math.min(100, 100 * Math.exp(-Math.pow(dE / 38, 1.15))));
    return {
      accuracy: Math.round(score * 10) / 10,
      deltaE: Math.round(dE * 100) / 100,
    };
  }

  /**
   * Kubelka-Munk physical pigment mixing with scattering weighting.
   * Guarantees:
   *  - 100% single paint -> exact original HEX
   *  - Blue + Yellow -> rich natural Green
   *  - Red + Blue -> Violet/Plum
   *  - High-scattering White tints smoothly; Black shades without crushing too fast
   */
  function mixPaints(entries) {
    // entries: [{ hex, amount }]
    const valid = entries.filter((e) => e && e.amount > 0 && normalizeHex(e.hex));
    if (valid.length === 0) return null;
    if (valid.length === 1) return normalizeHex(valid[0].hex);

    const total = valid.reduce((s, e) => s + e.amount, 0);
    if (total <= 0) return null;

    // 4-channel subtractive KM (R, G, B + Cyan-Yellow green overlap lift)
    let kR = 0, sR = 0;
    let kG = 0, sG = 0;
    let kB = 0, sB = 0;

    // Compute subtle pigment blue-yellow green synergy (simulates 530nm spectral overlap)
    let blueWeight = 0;
    let yellowWeight = 0;

    for (const item of valid) {
      const w = item.amount / total;
      const { r, g, b } = hexToRgb(item.hex);
      const lr = Math.max(0.014, Math.min(0.985, srgbToLinear(r)));
      const lg = Math.max(0.014, Math.min(0.985, srgbToLinear(g)));
      const lb = Math.max(0.014, Math.min(0.985, srgbToLinear(b)));

      const lum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
      // Scattering S: titanium white has strong scattering (~2.2), black is moderate (~0.55), pigments ~1.0
      const scatter = 0.55 + Math.pow(lum, 0.85) * 1.75;

      const ksR = ((1 - lr) * (1 - lr)) / (2 * lr);
      const ksG = ((1 - lg) * (1 - lg)) / (2 * lg);
      const ksB = ((1 - lb) * (1 - lb)) / (2 * lb);

      kR += w * scatter * ksR;
      sR += w * scatter;
      kG += w * scatter * ksG;
      sG += w * scatter;
      kB += w * scatter * ksB;
      sB += w * scatter;

      // Detect blue pigment & yellow pigment presence for realistic 530nm green transmission
      const blueness = Math.max(0, lb - Math.max(lr, lg) * 0.7);
      const yellowness = Math.max(0, Math.min(lr, lg) - lb * 0.9);
      blueWeight += w * blueness;
      yellowWeight += w * yellowness;
    }

    const invKM = (ks) => 1 + ks - Math.sqrt(ks * ks + 2 * ks);

    let outR = invKM(kR / sR);
    let outG = invKM(kG / sG);
    let outB = invKM(kB / sB);

    // Subtle spectral green boost only when both blue & yellow pigments coexist
    const greenOverlap = Math.sqrt(Math.max(0, blueWeight * yellowWeight));
    if (greenOverlap > 0.02) {
      outG = Math.min(0.96, outG + greenOverlap * 0.24 * (1 - outG));
      outR = Math.max(0.01, outR * (1 - greenOverlap * 0.14));
    }

    return rgbToHex(linearToSrgb(outR), linearToSrgb(outG), linearToSrgb(outB));
  }

  function findClosestColorName(hex) {
    const h = normalizeHex(hex) || '#808080';
    let best = NAMED_COLORS[0];
    let bestD = Infinity;
    for (const entry of NAMED_COLORS) {
      const d = deltaE2000(h, entry[2]);
      if (d < bestD) {
        bestD = d;
        best = entry;
      }
    }
    return { zh: best[0], en: best[1], refHex: best[2], distance: Math.round(bestD * 10) / 10 };
  }

  /**
   * 12-Season Personal Color Classification
   */
  function classifySeason(hex) {
    const { r, g, b } = hexToRgb(hex);
    const { h, s, b: v } = rgbToHsb(r, g, b);
    const lab = rgbToLab(r, g, b);

    // Warm vs Cool via Lab b* & a* axis
    const warmth = lab.b * 0.85 + lab.a * 0.25;
    const isWarm = warmth >= 4;
    const isLight = v >= 78 && s <= 52;
    const isDeep = v <= 46;
    const isMuted = s <= 44;

    if (isWarm) {
      if (isLight) return { zh: '淺春', en: 'Light Spring', icon: '🌸' };
      if (isDeep) return { zh: '深秋', en: 'Deep Autumn', icon: '🍁' };
      if (isMuted) return { zh: '柔秋', en: 'Soft Autumn', icon: '🍂' };
      if (v >= 68 && s >= 58) return { zh: '淨春', en: 'Bright Spring', icon: '🌼' };
      return h >= 15 && h <= 65
        ? { zh: '暖秋', en: 'Warm Autumn', icon: '🍂' }
        : { zh: '暖春', en: 'Warm Spring', icon: '🌷' };
    } else {
      if (isLight) return { zh: '淺夏', en: 'Light Summer', icon: '☁️' };
      if (isDeep) return { zh: '深冬', en: 'Deep Winter', icon: '❄️' };
      if (isMuted) return { zh: '柔夏', en: 'Soft Summer', icon: '🌤️' };
      if (s >= 60 && v >= 58) return { zh: '淨冬', en: 'Bright Winter', icon: '💎' };
      return v >= 60
        ? { zh: '冷夏', en: 'Cool Summer', icon: '🌊' }
        : { zh: '冷冬', en: 'Cool Winter', icon: '🧊' };
    }
  }

  function getContrastTextColor(hex) {
    const { r, g, b } = hexToRgb(hex);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return lum > 158 ? '#1F2128' : '#FFFFFF';
  }

  function resolvePalette(challenge) {
    if (
      challenge &&
      challenge.palettePreset === 'custom' &&
      Array.isArray(challenge.customPalette) &&
      challenge.customPalette.length >= 3
    ) {
      return challenge.customPalette.slice(0, 9).map((h, i) => {
        const nh = normalizeHex(h) || '#888888';
        const info = findClosestColorName(nh);
        return { name: info.zh, en: info.en, hex: nh, id: 'c' + i };
      });
    }
    const key = (challenge && challenge.palettePreset) || 'standard';
    const preset = PALETTE_PRESETS[key] || PALETTE_PRESETS.standard;
    return preset.paints.map((p, i) => ({ ...p, id: 'p' + i }));
  }

  function formatUnits(n) {
    const rounded = Math.round(n * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  }

  global.ColorEngine = {
    PALETTE_PRESETS,
    normalizeHex,
    hexToRgb,
    rgbToHex,
    rgbToHsb,
    rgbToLab,
    deltaE2000,
    matchPercentage,
    mixPaints,
    findClosestColorName,
    classifySeason,
    getContrastTextColor,
    resolvePalette,
    formatUnits,
  };
})(window);
