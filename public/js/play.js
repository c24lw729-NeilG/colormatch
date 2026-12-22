(function () {
  'use strict';

  const CE = window.ColorEngine;
  const PC = window.PaintCanvas;

  const LS_SWATCHES = 'cms_swatches_v1';
  const LS_PLAYER = 'cms_player_name_v1';
  const LS_THEME = 'cms_theme_v1';

  const state = {
    challenge: null,
    allActiveChallenges: [],
    leaderboard: [],
    isStaticMode: false,
    palette: [],
    counts: {}, // paintId -> float units
    history: [], // snapshots for Undo
    maxUnits: 10,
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
    showToast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function openModal(id) {
    $(id).classList.add('open');
  }

  function closeModal(id) {
    $(id).classList.remove('open');
  }

  function totalUnits() {
    return Object.values(state.counts).reduce((s, v) => s + v, 0);
  }

  function currentMixEntries() {
    return state.palette
      .filter((p) => (state.counts[p.id] || 0) > 0)
      .map((p) => ({
        id: p.id,
        name: p.name,
        hex: p.hex,
        amount: state.counts[p.id],
      }));
  }

  function computeMixedHex() {
    return CE.mixPaints(currentMixEntries());
  }

  function saveSnapshot() {
    state.history.push({
      counts: { ...state.counts },
      mixedHex: computeMixedHex(),
      units: totalUnits(),
    });
    if (state.history.length > 40) state.history.shift();
  }

  function updateControlsUI() {
    const units = totalUnits();
    const roundedUnits = Math.round(units * 100) / 100;
    $('unitCountLabel').textContent = `${CE.formatUnits(roundedUnits)} / ${state.maxUnits}`;
    const pct = Math.min(100, (units / state.maxUnits) * 100);
    const fill = $('capacityFill');
    fill.style.width = pct + '%';
    fill.classList.toggle('full', units >= state.maxUnits - 0.001);

    const hasPaint = units > 0.001;
    const needsStir = state.dish ? state.dish.needsStir : false;

    $('btnUndo').disabled = state.history.length === 0;
    $('btnClear').disabled = !hasPaint;
    $('btnTossHalf').disabled = !hasPaint || needsStir;
    $('btnSubmit').disabled = !hasPaint || needsStir;

    if (!hasPaint) {
      $('dishStatusText').textContent = '調色盤（尚未加入顏料）';
    } else if (needsStir) {
      $('dishStatusText').textContent = `🎨 攪拌中（${Math.round(state.dish.mixProgress * 100)}%）— 用畫刀拌勻`;
    } else {
      $('dishStatusText').textContent = '✨ 顏料已拌勻，可微調或點選完成！';
    }

    // Update palette badges & disabled state when full
    const isFull = units >= state.maxUnits - 0.001;
    state.palette.forEach((p) => {
      const btn = document.querySelector(`.paint-btn[data-pid="${p.id}"]`);
      if (!btn) return;
      btn.disabled = isFull;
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
    const cur = totalUnits();
    if (cur + 1 > state.maxUnits + 0.001) {
      showToast('調色盤已滿！可先點「倒掉一半」騰出空間');
      return;
    }
    saveSnapshot();
    state.counts[paint.id] = (state.counts[paint.id] || 0) + 1;
    const mixedHex = computeMixedHex();
    state.dish.addPaintDollop(paint.hex, mixedHex, totalUnits());
    updateControlsUI();
  }

  function onUndo() {
    if (state.history.length === 0) return;
    const snap = state.history.pop();
    state.counts = { ...snap.counts };
    state.dish.setUniformState(snap.mixedHex, snap.units);
    updateControlsUI();
  }

  function onClear() {
    if (totalUnits() <= 0) return;
    saveSnapshot();
    state.counts = {};
    state.dish.setUniformState(null, 0);
    updateControlsUI();
  }

  function onTossHalf() {
    if (totalUnits() <= 0 || state.dish.needsStir) return;
    saveSnapshot();
    Object.keys(state.counts).forEach((k) => {
      state.counts[k] = Math.round((state.counts[k] / 2) * 1000) / 1000;
      if (state.counts[k] < 0.01) delete state.counts[k];
    });
    const mixedHex = computeMixedHex();
    state.dish.setUniformState(mixedHex, totalUnits());
    showToast('已倒掉一半顏料，可以繼續微調比例！');
    updateControlsUI();
  }

  function getScoreTierText(acc) {
    if (acc >= 98) return '👑 神級調色師！肉眼幾乎分不出來！';
    if (acc >= 94) return '✨ 超級精準！色彩直覺非常敏銳！';
    if (acc >= 88) return '🎨 相當接近！再微調一點就完美了！';
    if (acc >= 78) return '👍 不錯的嘗試，色調方向很正確！';
    return '🧪 繼續實驗看看不同顏料比例吧！';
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

  function loadLocalSwatches() {
    try {
      return JSON.parse(localStorage.getItem(LS_SWATCHES) || '[]');
    } catch {
      return [];
    }
  }

  function updateSwatchCount() {
    $('swatchCount').textContent = String(loadLocalSwatches().length);
  }

  function renderLeaderboardInto(container, list) {
    container.innerHTML = '';
    if (!list || list.length === 0) {
      container.innerHTML = '<div style="font-size:13px;color:var(--muted);text-align:center;padding:12px;">目前還沒有挑戰紀錄，成為第一位上榜的調色師吧！</div>';
      return;
    }
    list.slice(0, 12).forEach((item, i) => {
      const row = document.createElement('div');
      row.className = 'lb-row';
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`;
      row.innerHTML = `
        <div class="lb-left">
          <span class="lb-rank">${medal}</span>
          <span class="lb-swatch" style="background:${item.mixedHex};" title="${item.mixedHex}"></span>
          <div>
            <div style="font-weight:700;">${escapeHtml(item.playerName || '匿名調色師')}</div>
            <div style="font-size:11px;color:var(--muted);font-family:monospace;">${item.mixedHex}</div>
          </div>
        </div>
        <div style="font-weight:800;font-size:15px;color:var(--accent);">${Number(item.accuracy).toFixed(1)}%</div>
      `;
      container.appendChild(row);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function onSubmit() {
    const mixedHex = computeMixedHex();
    if (!mixedHex || state.dish.needsStir) return;

    const targetHex = state.challenge.hex;
    const { accuracy, deltaE } = CE.matchPercentage(targetHex, mixedHex);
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

    // Populate comparison card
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
    $('resScoreSub').textContent = getScoreTierText(accuracy);
    $('resColorDetails').textContent = `RGB ${rgb.r}, ${rgb.g}, ${rgb.b} · HSB ${hsb.h}°, ${hsb.s}%, ${hsb.b}% · ${season.icon} ${season.zh} (${season.en}) · ΔE ${deltaE}`;

    const chips = $('resRecipeChips');
    chips.innerHTML = '';
    recipe.forEach((r) => {
      const span = document.createElement('span');
      span.className = 'recipe-chip';
      span.innerHTML = `<span class="color-dot" style="background:${r.hex};"></span>${escapeHtml(r.name)} ×${CE.formatUnits(r.amount)}`;
      chips.appendChild(span);
    });

    state.lastResult = { accuracy, targetHex, mixedHex, recipe, challengeName: state.challenge.name };

    // Submit to backend if connected
    const playerName = ($('playerNameInput').value || '').trim() || '匿名調色師';
    if ($('playerNameInput').value.trim()) {
      localStorage.setItem(LS_PLAYER, $('playerNameInput').value.trim());
    }

    if (!state.isStaticMode && state.challenge.id) {
      try {
        const res = await fetch(`/api/challenges/${encodeURIComponent(state.challenge.id)}/attempts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerName,
            mixedHex,
            accuracy,
            deltaE,
            recipe,
          }),
        });
        const data = await res.json();
        if (data.ok && Array.isArray(data.leaderboard)) {
          state.leaderboard = data.leaderboard;
          state.challenge.attemptCount = (state.challenge.attemptCount || 0) + 1;
          state.challenge.bestScore = Math.max(state.challenge.bestScore || 0, accuracy);
          updateTargetCardStats();
        }
      } catch {
        // Offline fallback silently ignored
      }
      $('resLeaderboardWrap').style.display = 'block';
      renderLeaderboardInto($('resLeaderboardList'), state.leaderboard);
    } else {
      $('resLeaderboardWrap').style.display = 'none';
    }

    openModal('resultModal');
  }

  function updateTargetCardStats() {
    const c = state.challenge;
    if (state.isStaticMode) {
      $('statAttempts').textContent = '🔗 獨立分享挑戰';
      $('statBest').textContent = '✨ 離線可玩';
      $('btnOpenLeaderboard').style.display = 'none';
    } else {
      $('statAttempts').textContent = `👥 ${c.attemptCount || 0} 次挑戰`;
      $('statBest').textContent = c.bestScore ? `🏆 最高 ${c.bestScore}%` : '🏆 等待首位挑戰者';
      $('btnOpenLeaderboard').style.display = 'inline-flex';
    }
  }

  function applyChallenge(challenge, leaderboard) {
    state.challenge = challenge;
    state.leaderboard = leaderboard || [];
    state.maxUnits = challenge.maxUnits || 10;
    state.palette = CE.resolvePalette(challenge);
    state.counts = {};
    state.history = [];

    const box = $('targetSwatchBox');
    box.style.background = challenge.hex;
    const contrast = CE.getContrastTextColor(challenge.hex);
    const badge = $('targetHexBadge');
    badge.style.color = contrast;
    badge.style.background = contrast === '#FFFFFF' ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.52)';
    badge.textContent = challenge.showHexToPlayer ? challenge.hex : '目標色票';

    $('targetName').textContent = challenge.name || '調色挑戰';
    $('targetDesc').textContent =
      challenge.description || '點擊下方顏料擠到調色盤上，用畫刀攪拌均勻後提交！';
    document.title = `${challenge.name || '調色挑戰'} — ColorMatch Studio`;

    updateTargetCardStats();
    renderPalette();
    state.dish.setUniformState(null, 0);
    updateControlsUI();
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

  function renderSwitchModal() {
    const box = $('switchList');
    box.innerHTML = '';
    state.allActiveChallenges.forEach((ch) => {
      const btn = document.createElement('button');
      btn.className = 'lb-row';
      btn.style.cursor = 'pointer';
      btn.style.width = '100%';
      btn.style.textAlign = 'left';
      btn.style.fontFamily = 'inherit';
      btn.innerHTML = `
        <div class="lb-left">
          <span class="lb-swatch" style="width:32px;height:32px;background:${ch.hex};"></span>
          <div>
            <div style="font-weight:800;">${escapeHtml(ch.name)}</div>
            <div style="font-size:12px;color:var(--muted);">${ch.showHexToPlayer ? ch.hex + ' · ' : ''}${ch.attemptCount || 0} 次挑戰</div>
          </div>
        </div>
        <span style="font-size:12px;font-weight:700;color:var(--accent);">${state.challenge && state.challenge.id === ch.id ? '目前題目' : '前往挑戰 →'}</span>
      `;
      btn.addEventListener('click', () => {
        window.location.href = `/?id=${encodeURIComponent(ch.id)}`;
      });
      box.appendChild(btn);
    });
  }

  async function init() {
    // Theme & Player Name restore
    if (localStorage.getItem(LS_THEME) === 'dark') {
      document.body.classList.add('dark');
      $('btnTheme').textContent = '☀️';
    }
    const savedPlayer = localStorage.getItem(LS_PLAYER);
    if (savedPlayer) $('playerNameInput').value = savedPlayer;
    updateSwatchCount();

    // Init Canvas
    state.dish = new PC.PaintMixingCanvas($('paintCanvas'), {
      sound: state.sound,
      onStateChange: () => updateControlsUI(),
    });

    // Bind UI buttons
    $('btnUndo').addEventListener('click', onUndo);
    $('btnClear').addEventListener('click', onClear);
    $('btnTossHalf').addEventListener('click', onTossHalf);
    $('btnSubmit').addEventListener('click', onSubmit);

    $('btnPlayAgain').addEventListener('click', () => {
      closeModal('resultModal');
      state.counts = {};
      state.history = [];
      state.dish.setUniformState(null, 0);
      updateControlsUI();
    });

    $('btnCopyShare').addEventListener('click', () => {
      if (!state.lastResult) return;
      const r = state.lastResult;
      const text = `🎨 我在 ColorMatch Studio 挑戰「${r.challengeName}」拿到 ${r.accuracy}% 相似度！\n目標色 ${r.targetHex} vs 我的調色 ${r.mixedHex}\n快來挑戰：${window.location.href}`;
      navigator.clipboard.writeText(text).then(
        () => showToast('已複製成績與挑戰連結！'),
        () => showToast('複製失敗，請手動複製網址')
      );
    });

    $('btnOpenLeaderboard').addEventListener('click', () => {
      renderLeaderboardInto($('modalLeaderboardList'), state.leaderboard);
      openModal('leaderboardModal');
    });

    $('btnSwitchChallenge').addEventListener('click', () => {
      renderSwitchModal();
      openModal('switchModal');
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
        if (e.target === bd) bd.classList.remove('open');
      });
    });

    // Load Challenge from URL (?id=... or standalone ?hex=...)
    const params = new URLSearchParams(window.location.search);
    const idParam = params.get('id');
    const hexParam = CE.normalizeHex(params.get('hex'));

    // Fetch studio settings if backend available
    try {
      const infoRes = await fetch('/api/info');
      const info = await infoRes.json();
      if (info.ok && info.settings && info.settings.studioName) {
        $('studioTitle').textContent = info.settings.studioName;
      }
    } catch {}

    // If explicit static hex parameter without id
    if (hexParam && !idParam) {
      state.isStaticMode = true;
      const closest = CE.findClosestColorName(hexParam);
      applyChallenge(
        {
          id: null,
          hex: hexParam,
          name: params.get('name') || `${closest.zh} ${closest.en}`,
          description: params.get('desc') || '透過色票連結分享的專屬調色挑戰！',
          showHexToPlayer: params.get('showHex') === '1',
          palettePreset: params.get('preset') || 'standard',
          maxUnits: Number(params.get('max')) || 10,
          active: true,
        },
        []
      );
      return;
    }

    // Load from Backend API
    try {
      const listRes = await fetch('/api/challenges?active=1');
      const listData = await listRes.json();
      if (listData.ok && Array.isArray(listData.challenges)) {
        state.allActiveChallenges = listData.challenges;
        if (state.allActiveChallenges.length > 1) {
          $('btnSwitchChallenge').style.display = 'inline-flex';
        }
      }

      const targetId = idParam || (state.allActiveChallenges[0] && state.allActiveChallenges[0].id);
      if (targetId) {
        const res = await fetch(`/api/challenges/${encodeURIComponent(targetId)}`);
        const data = await res.json();
        if (data.ok && data.challenge) {
          applyChallenge(data.challenge, data.leaderboard || []);
          return;
        }
      }

      // Fallback if hexParam was also provided alongside a missing id
      if (hexParam) {
        state.isStaticMode = true;
        applyChallenge({
          hex: hexParam,
          name: params.get('name') || `挑戰色 ${hexParam}`,
          description: params.get('desc') || '',
          showHexToPlayer: params.get('showHex') === '1',
          palettePreset: params.get('preset') || 'standard',
          maxUnits: 10,
        });
        return;
      }

      $('targetName').textContent = '目前尚未設定挑戰色票';
      $('targetDesc').textContent = '請前往「後台管理」輸入 HEX 色號建立你的第一個調色挑戰！';
    } catch {
      // Offline / no backend fallback
      state.isStaticMode = true;
      const fallbackHex = hexParam || '#889BC9';
      applyChallenge({
        hex: fallbackHex,
        name: params.get('name') || '長春花藍 Periwinkle',
        description: params.get('desc') || '離線展示模式：試著調出這個溫柔的藍紫色吧！',
        showHexToPlayer: false,
        palettePreset: 'standard',
        maxUnits: 10,
      });
    }
  }

  init();
})();
