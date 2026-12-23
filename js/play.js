(function () {
  'use strict';

  const CE = window.ColorEngine;
  const PC = window.PaintCanvas;
  const QR = window.QRCodeGen;

  const LS_SWATCHES = 'cms_swatches_v1';
  const LS_BEST = 'cms_best_scores_v1';
  const LS_ADMIN_LIST = 'cms_gh_challenges_v1';
  const LS_THEME = 'cms_theme_v1';

  const state = {
    challenge: null,
    palette: [],
    counts: {},
    history: [],
    maxUnits: 10,
    // Toss half can only be used ONCE after adding paint & stirring; must add paint again to unlock next toss
    tossAvailable: false,
    // Once submitted, round is locked and player cannot close modal to modify their paint
    locked: false,
    lastResult: null,
    dish: null,
    sound: new PC.SoundFX(),
  };

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function openModal(id) { $(id).classList.add('open'); }
  function closeModal(id) { $(id).classList.remove('open'); }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function totalUnits() {
    return Object.values(state.counts).reduce((s, v) => s + v, 0);
  }

  function currentMixEntries() {
    return state.palette
      .filter((p) => (state.counts[p.id] || 0) > 0)
      .map((p) => ({ id: p.id, name: p.name, hex: p.hex, amount: state.counts[p.id] }));
  }

  function computeMixedHex() {
    return CE.mixPaints(currentMixEntries());
  }

  function saveSnapshot() {
    state.history.push({
      counts: { ...state.counts },
      mixedHex: computeMixedHex(),
      units: totalUnits(),
      tossAvailable: state.tossAvailable,
    });
    if (state.history.length > 40) state.history.shift();
  }

  function getBestScore(hex) {
    try {
      const map = JSON.parse(localStorage.getItem(LS_BEST) || '{}');
      return map[hex] || 0;
    } catch {
      return 0;
    }
  }

  function saveBestScore(hex, acc) {
    try {
      const map = JSON.parse(localStorage.getItem(LS_BEST) || '{}');
      if (!map[hex] || acc > map[hex]) {
        map[hex] = acc;
        localStorage.setItem(LS_BEST, JSON.stringify(map));
      }
      return map[hex];
    } catch {
      return acc;
    }
  }

  function updateControlsUI() {
    const units = totalUnits();
    const roundedUnits = Math.round(units * 100) / 100;
    $('unitCountLabel').textContent = `${CE.formatUnits(roundedUnits)} / ${state.maxUnits}`;
    const fill = $('capacityFill');
    fill.style.width = Math.min(100, (units / state.maxUnits) * 100) + '%';
    fill.classList.toggle('full', units >= state.maxUnits - 0.001);

    const hasPaint = units > 0.001;
    const needsStir = state.dish ? state.dish.needsStir : false;

    $('btnUndo').disabled = state.locked || state.history.length === 0;
    $('btnClear').disabled = state.locked || !hasPaint;
    $('btnTossHalf').disabled = state.locked || !hasPaint || needsStir || !state.tossAvailable;
    $('btnSubmit').disabled = state.locked || !hasPaint || needsStir;

    if (state.locked) {
      $('dishStatusText').textContent = '🔒 本局已完成並鎖定';
    } else if (!hasPaint) {
      $('dishStatusText').textContent = '調色紙（尚未加入顏料）';
    } else if (needsStir) {
      $('dishStatusText').textContent = `🎨 攪拌中（${Math.round(state.dish.mixProgress * 100)}%）— 用畫刀抹勻`;
    } else if (!state.tossAvailable) {
      $('dishStatusText').textContent = '✨ 已拌勻（再加顏料後可再次倒掉一半）';
    } else {
      $('dishStatusText').textContent = '✨ 顏料已拌勻，可微調或點選完成！';
    }

    const isFull = units >= state.maxUnits - 0.001;
    state.palette.forEach((p) => {
      const btn = document.querySelector(`.paint-btn[data-pid="${p.id}"]`);
      if (!btn) return;
      btn.disabled = state.locked || isFull;
      const badge = btn.querySelector('.paint-badge');
      const val = state.counts[p.id] || 0;
      if (val > 0.001) {
        badge.textContent = '×' + CE.formatUnits(val);
        badge.classList.add('show');
      } else {
        badge.classList.remove('show');
      }
    });
  }

  function renderPalette() {
    const grid = $('paletteGrid');
    grid.innerHTML = '';
    const presetInfo = CE.PALETTE_PRESETS[state.challenge.palettePreset];
    const presetName =
      state.challenge.palettePreset === 'custom'
        ? '自訂專屬顏料組'
        : presetInfo
        ? presetInfo.label
        : '標準工作室 9 色';
    $('paletteLabel').textContent = `${presetName}（點擊擠入，上限 ${state.maxUnits} 份）`;

    state.palette.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = 'paint-btn';
      btn.dataset.pid = p.id;
      btn.title = `${p.name} (${p.hex})`;

      const img = document.createElement('img');
      img.className = 'paint-dollop-img';
      img.src = PC.renderDollopDataUrl(p.hex, 96);
      img.alt = p.name;

      const label = document.createElement('span');
      label.className = 'paint-label';
      label.textContent = p.name;

      const badge = document.createElement('span');
      badge.className = 'paint-badge';

      btn.appendChild(img);
      btn.appendChild(label);
      btn.appendChild(badge);
      btn.addEventListener('click', () => onAddPaint(p));
      grid.appendChild(btn);
    });
  }

  function onAddPaint(paint) {
    if (state.locked) return;
    if (totalUnits() + 1 > state.maxUnits + 0.001) {
      showToast('調色紙顏料已滿！可先點「倒掉一半」騰出空間');
      return;
    }
    saveSnapshot();
    state.counts[paint.id] = (state.counts[paint.id] || 0) + 1;
    state.tossAvailable = true;
    state.dish.addPaintDollop(paint.hex, computeMixedHex(), totalUnits());
    updateControlsUI();
  }

  function onUndo() {
    if (state.locked || state.history.length === 0) return;
    const snap = state.history.pop();
    state.counts = { ...snap.counts };
    state.tossAvailable = Boolean(snap.tossAvailable);
    state.dish.setUniformState(snap.mixedHex, snap.units);
    updateControlsUI();
  }

  function onClear() {
    if (state.locked || totalUnits() <= 0) return;
    saveSnapshot();
    state.counts = {};
    state.tossAvailable = false;
    state.dish.setUniformState(null, 0);
    updateControlsUI();
  }

  function onTossHalf() {
    if (state.locked || totalUnits() <= 0 || state.dish.needsStir || !state.tossAvailable) return;
    saveSnapshot();
    Object.keys(state.counts).forEach((k) => {
      state.counts[k] = Math.round((state.counts[k] / 2) * 1000) / 1000;
      if (state.counts[k] < 0.01) delete state.counts[k];
    });
    state.tossAvailable = false;
    state.dish.animateTossHalf(computeMixedHex(), totalUnits());
    showToast('已倒掉一半顏料！需再次添加顏料並拌勻才能再倒一次');
    updateControlsUI();
  }

  function getScoreTierText(acc) {
    if (acc >= 98) return '👑 神級調色師！肉眼幾乎分不出來！';
    if (acc >= 94) return '✨ 超級精準！色彩直覺非常敏銳！';
    if (acc >= 88) return '🎨 相當接近！再微調一點就完美了！';
    if (acc >= 78) return '👍 不錯的嘗試，色調方向很正確！';
    return '🧪 繼續實驗看看不同顏料比例吧！';
  }

  function loadLocalSwatches() {
    try { return JSON.parse(localStorage.getItem(LS_SWATCHES) || '[]'); } catch { return []; }
  }

  function updateSwatchCount() {
    $('swatchCount').textContent = String(loadLocalSwatches().length);
  }

  function saveToLocalSwatchBook(mixedHex, recipe) {
    const list = loadLocalSwatches();
    const closest = CE.findClosestColorName(mixedHex);
    const season = CE.classifySeason(mixedHex);
    const rgb = CE.hexToRgb(mixedHex);
    const hsb = CE.rgbToHsb(rgb.r, rgb.g, rgb.b);
    list.unshift({
      id: Date.now().toString(36),
      hex: mixedHex,
      name: `${closest.zh} ${closest.en}`,
      season: `${season.icon} ${season.zh} ${season.en}`,
      rgb: `RGB ${rgb.r}, ${rgb.g}, ${rgb.b}`,
      hsb: `HSB ${hsb.h}°, ${hsb.s}%, ${hsb.b}%`,
      recipe,
      challengeName: state.challenge.name,
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem(LS_SWATCHES, JSON.stringify(list.slice(0, 120)));
    updateSwatchCount();
  }

  function onSubmit() {
    if (state.locked) return;
    const mixedHex = computeMixedHex();
    if (!mixedHex || state.dish.needsStir) return;

    state.locked = true;
    state.dish.setLocked(true);
    updateControlsUI();

    const targetHex = state.challenge.hex;
    const { accuracy, deltaE } = CE.matchPercentage(targetHex, mixedHex);
    const tierText = getScoreTierText(accuracy);
    const closest = CE.findClosestColorName(mixedHex);
    const season = CE.classifySeason(mixedHex);
    const rgb = CE.hexToRgb(mixedHex);
    const hsb = CE.rgbToHsb(rgb.r, rgb.g, rgb.b);
    const recipe = currentMixEntries().map((e) => ({
      name: e.name,
      hex: e.hex,
      amount: Math.round(e.amount * 100) / 100,
    }));

    state.sound.playChime(accuracy >= 90);
    saveToLocalSwatchBook(mixedHex, recipe);
    const best = saveBestScore(targetHex, accuracy);
    $('statBest').textContent = `🏆 ${best}%`;

    const tHalf = $('resTargetHalf');
    tHalf.style.background = targetHex;
    tHalf.style.color = CE.getContrastTextColor(targetHex);
    $('resTargetName').textContent = state.challenge.name;
    $('resTargetHex').textContent = targetHex;

    const mHalf = $('resMixedHalf');
    mHalf.style.background = mixedHex;
    mHalf.style.color = CE.getContrastTextColor(mixedHex);
    $('resMixedName').textContent = `${closest.zh} ${closest.en}`;
    $('resMixedHex').textContent = mixedHex;

    $('resScoreBig').textContent = `${accuracy}%`;
    $('resScoreSub').textContent = tierText;
    $('resColorDetails').textContent = `RGB ${rgb.r}, ${rgb.g}, ${rgb.b} · HSB ${hsb.h}°, ${hsb.s}%, ${hsb.b}% · ${season.icon} ${season.zh} (${season.en}) · ΔE ${deltaE}`;

    const chips = $('resRecipeChips');
    chips.innerHTML = '';
    recipe.forEach((r) => {
      const span = document.createElement('span');
      span.className = 'recipe-chip';
      span.innerHTML = `<span class="color-dot" style="background:${r.hex};"></span>${escapeHtml(r.name)} ×${CE.formatUnits(r.amount)}`;
      chips.appendChild(span);
    });

    state.lastResult = { accuracy, deltaE, tierText, targetHex, mixedHex, recipe, challengeName: state.challenge.name };
    openModal('resultModal');
  }

  function applyChallenge(challenge) {
    state.challenge = challenge;
    state.maxUnits = challenge.maxUnits || 10;
    state.palette = CE.resolvePalette(challenge);
    state.counts = {};
    state.history = [];
    state.tossAvailable = false;
    state.locked = false;
    state.dish.setLocked(false);

    const box = $('targetSwatchBox');
    box.style.background = challenge.hex;
    const contrast = CE.getContrastTextColor(challenge.hex);
    const badge = $('targetHexBadge');
    badge.style.color = contrast;
    badge.style.background = contrast === '#FFFFFF' ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.52)';
    badge.textContent = challenge.showHexToPlayer ? challenge.hex : '目標色票';

    $('targetName').textContent = challenge.name || '神秘調色挑戰';
    document.title = `${challenge.name || '調色挑戰'} — ColorMatch Studio`;

    const best = getBestScore(challenge.hex);
    $('statBest').textContent = best ? `🏆 ${best}%` : '🏆 --%';

    renderPalette();
    state.dish.setUniformState(null, 0);
    updateControlsUI();
  }

  function parseChallengeFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const hex = CE.normalizeHex(params.get('c') || params.get('hex'));
    if (!hex) return null;

    const closest = CE.findClosestColorName(hex);
    const pRaw = (params.get('p') || params.get('preset') || 's').trim();
    let palettePreset = 'standard';
    let customPalette = [];
    if (pRaw === 'e' || pRaw === 'earth') palettePreset = 'earth';
    else if (pRaw === 'm' || pRaw === 'pastel') palettePreset = 'pastel';
    else if (pRaw.includes(',')) {
      const list = pRaw.split(',').map((x) => CE.normalizeHex(x)).filter(Boolean);
      if (list.length >= 3) {
        palettePreset = 'custom';
        customPalette = list;
      }
    }

    return {
      hex,
      name: (params.get('n') || params.get('name') || '').trim() || `${closest.zh} ${closest.en}`,
      showHexToPlayer: params.get('h') === '1' || params.get('showHex') === '1',
      palettePreset,
      customPalette,
      maxUnits: 10,
      fromQr: true,
    };
  }

  function renderSwatchBook(filter) {
    const grid = $('swatchGrid');
    const q = (filter || '').trim().toLowerCase();
    const list = loadLocalSwatches().filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.hex.toLowerCase().includes(q)
    );
    grid.innerHTML = '';
    if (list.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--muted);padding:24px;">目前還沒有調色紀錄，快去完成一次調色吧！</div>';
      return;
    }
    list.forEach((s) => {
      const card = document.createElement('div');
      card.className = 'swatch-item';
      const imgUrl = PC.renderDollopDataUrl(s.hex, 96);
      const recipeHtml = (s.recipe || [])
        .map((r) => `<span style="display:inline-flex;align-items:center;gap:3px;font-size:11px;color:var(--muted);"><span class="color-dot" style="width:8px;height:8px;background:${r.hex};"></span>${escapeHtml(r.name)}×${CE.formatUnits(r.amount)}</span>`)
        .join(' ');
      card.innerHTML = `
        <img src="${imgUrl}" alt="${escapeHtml(s.name)}" />
        <div style="font-weight:800;font-size:13.5px;">${escapeHtml(s.name)}</div>
        <div style="font-family:monospace;font-size:12px;font-weight:700;color:var(--accent);">${s.hex}</div>
        <div style="font-size:11px;color:var(--muted);">${escapeHtml(s.season || '')}</div>
        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:4px;margin-top:4px;">${recipeHtml}</div>
      `;
      grid.appendChild(card);
    });
  }

  function init() {
    if (localStorage.getItem(LS_THEME) === 'dark') {
      document.body.classList.add('dark');
      $('btnTheme').textContent = '☀️';
    }
    updateSwatchCount();

    state.dish = new PC.PaintMixingCanvas($('paintCanvas'), {
      sound: state.sound,
      onStateChange: () => updateControlsUI(),
    });

    $('btnUndo').addEventListener('click', onUndo);
    $('btnClear').addEventListener('click', onClear);
    $('btnTossHalf').addEventListener('click', onTossHalf);
    $('btnSubmit').addEventListener('click', onSubmit);

    $('btnPlayAgain').addEventListener('click', () => {
      closeModal('resultModal');
      state.counts = {};
      state.history = [];
      state.tossAvailable = false;
      state.locked = false;
      state.dish.setLocked(false);
      state.dish.setUniformState(null, 0);
      updateControlsUI();
    });

    $('btnDownloadScoreCard').addEventListener('click', () => {
      if (!state.lastResult) return;
      const canvas = QR.renderScoreCard(state.lastResult);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `colormatch-score-${state.lastResult.accuracy}.png`;
      a.click();
      showToast('已下載調色成績圖卡！');
    });

    $('btnCopyShare').addEventListener('click', () => {
      if (!state.lastResult) return;
      const r = state.lastResult;
      const recipeStr = r.recipe.map((x) => `${x.name}×${CE.formatUnits(x.amount)}`).join(' + ');
      const text = `🎨 我挑戰「${r.challengeName}」拿到 ${r.accuracy}% 相似度！\n目標色 ${r.targetHex} vs 我的調色 ${r.mixedHex}\n配方：${recipeStr}\n快來試試：${window.location.href}`;
      navigator.clipboard.writeText(text).then(
        () => showToast('已複製成績與挑戰連結！'),
        () => showToast('複製失敗，請手動複製網址')
      );
    });

    $('btnSwatchBook').addEventListener('click', () => {
      $('swatchSearch').value = '';
      renderSwatchBook('');
      openModal('swatchModal');
    });

    $('swatchSearch').addEventListener('input', (e) => renderSwatchBook(e.target.value));
    $('btnClearSwatches').addEventListener('click', () => {
      if (!confirm('確定要清空所有本地色票本紀錄嗎？')) return;
      localStorage.removeItem(LS_SWATCHES);
      updateSwatchCount();
      renderSwatchBook('');
    });

    $('btnSound').addEventListener('click', () => {
      state.sound.enabled = !state.sound.enabled;
      $('btnSound').textContent = state.sound.enabled ? '🔊' : '🔇';
    });

    $('btnTheme').addEventListener('click', () => {
      const dark = document.body.classList.toggle('dark');
      localStorage.setItem(LS_THEME, dark ? 'dark' : 'light');
      $('btnTheme').textContent = dark ? '☀️' : '🌙';
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (bd.dataset.locked === 'true') return;
        if (e.target === bd) bd.classList.remove('open');
      });
    });

    const fromUrl = parseChallengeFromUrl();
    if (fromUrl) {
      applyChallenge(fromUrl);
      return;
    }

    try {
      const saved = JSON.parse(localStorage.getItem(LS_ADMIN_LIST) || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        applyChallenge({ ...saved[0], fromQr: false });
        return;
      }
    } catch {}

    applyChallenge({
      hex: '#889BC9',
      name: '長春花藍 Periwinkle',
      showHexToPlayer: false,
      palettePreset: 'standard',
      maxUnits: 10,
      fromQr: false,
    });
  }

  init();
})();
