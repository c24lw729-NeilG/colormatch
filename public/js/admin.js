(function () {
  'use strict';

  const CE = window.ColorEngine;
  const QR = window.QRCodeGen;
  const LS_THEME = 'cms_theme_v1';

  const QUICK_HEXES = [
    '#889BC9', '#C88A92', '#DCB676', '#7C9B8E', '#C46444',
    '#E89B72', '#5A6E8C', '#A68DB8', '#879F5B', '#D8B99B',
    '#2E8CE6', '#DC3E42',
  ];

  const state = {
    info: null,
    challenges: [],
    currentQrChallenge: null,
  };

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function openModal(id) {
    $(id).classList.add('open');
  }

  function closeModal(id) {
    $(id).classList.remove('open');
  }

  function updateLivePreview(rawHex) {
    const hex = CE.normalizeHex(rawHex);
    const errEl = $('hexError');
    if (!hex) {
      errEl.textContent = '請輸入有效的 6 碼 HEX 色號（例如 #889BC9 或 #C88A92）';
      errEl.style.display = 'block';
      return null;
    }
    errEl.style.display = 'none';
    $('colorPicker').value = hex;

    const closest = CE.findClosestColorName(hex);
    const season = CE.classifySeason(hex);
    const rgb = CE.hexToRgb(hex);
    const hsb = CE.rgbToHsb(rgb.r, rgb.g, rgb.b);
    const contrast = CE.getContrastTextColor(hex);

    const preview = $('livePreview');
    preview.style.background = hex;
    preview.style.color = contrast;

    $('previewHexText').textContent = hex;
    $('previewSeason').textContent = `${season.icon} ${season.zh} ${season.en}`;
    const typedName = $('nameInput').value.trim();
    $('previewNameText').textContent = typedName || `${closest.zh} ${closest.en}`;
    $('previewRgbText').textContent = `RGB ${rgb.r}, ${rgb.g}, ${rgb.b} · HSB ${hsb.h}°, ${hsb.s}%, ${hsb.b}%`;
    return hex;
  }

  function initCustomPaletteInputs(hexList) {
    const defaults = CE.PALETTE_PRESETS.standard.paints.map((p) => p.hex);
    const vals = Array.isArray(hexList) && hexList.length >= 3 ? hexList : defaults;
    const grid = $('customPaletteGrid');
    grid.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const h = CE.normalizeHex(vals[i]) || defaults[i];
      const item = document.createElement('div');
      item.className = 'custom-pal-item';
      item.innerHTML = `
        <input type="color" value="${h}" data-cidx="${i}" />
        <input type="text" value="${h}" maxlength="7" data-tidx="${i}" />
      `;
      const cp = item.querySelector('input[type="color"]');
      const tp = item.querySelector('input[type="text"]');
      cp.addEventListener('input', () => {
        tp.value = cp.value.toUpperCase();
      });
      tp.addEventListener('input', () => {
        const nh = CE.normalizeHex(tp.value);
        if (nh) cp.value = nh;
      });
      grid.appendChild(item);
    }
  }

  function readCustomPaletteInputs() {
    const inputs = $('customPaletteGrid').querySelectorAll('input[type="text"]');
    const out = [];
    inputs.forEach((inp) => {
      const nh = CE.normalizeHex(inp.value);
      if (nh) out.push(nh);
    });
    return out;
  }

  function getEffectiveBaseUrl() {
    const custom = state.info && state.info.settings && state.info.settings.shareBaseUrl;
    if (custom) return custom.replace(/\/+$/, '');
    if (state.info && state.info.lanBound && state.info.lanIps && state.info.lanIps.length > 0) {
      return `http://${state.info.lanIps[0]}:${state.info.port}`;
    }
    return window.location.origin;
  }

  function buildShareUrl(challenge, overrideBase, standalone) {
    const base = (overrideBase || getEffectiveBaseUrl()).replace(/\/+$/, '');
    if (standalone) {
      const p = new URLSearchParams();
      p.set('hex', challenge.hex.replace('#', ''));
      if (challenge.name) p.set('name', challenge.name);
      if (challenge.description) p.set('desc', challenge.description);
      if (challenge.showHexToPlayer) p.set('showHex', '1');
      if (challenge.palettePreset && challenge.palettePreset !== 'standard') {
        p.set('preset', challenge.palettePreset);
      }
      return `${base}/?${p.toString()}`;
    }
    return `${base}/play?id=${encodeURIComponent(challenge.id)}`;
  }

  function renderQrModalContent() {
    const ch = state.currentQrChallenge;
    if (!ch) return;
    const baseOverride = $('qrBaseUrlInput').value.trim();
    const standalone = $('qrStandaloneCheck').checked;
    const url = buildShareUrl(ch, baseOverride, standalone);

    $('qrSwatchChip').style.background = ch.hex;
    $('qrChName').textContent = ch.name;
    $('qrChHex').textContent = `${ch.hex} · ${ch.showHexToPlayer ? '玩家可見色號' : '隱藏色號挑戰'}`;
    $('qrUrlInput').value = url;

    try {
      $('qrSvgContainer').innerHTML = QR.toSvg(url, { size: 230, margin: 3, dark: '#1B1D24', light: '#FFFFFF' });
      const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(url);
      $('qrScanHint').textContent = isLocalhost
        ? '⚠️ 目前網址為 localhost（僅限本機瀏覽器開啟）；若要手機掃描，請改填區網 IP 或公開網址！'
        : '📱 讓其他玩家用手機相機掃描上方 QR Code 即可直接進入挑戰！';
    } catch (e) {
      $('qrSvgContainer').innerHTML = `<div style="padding:20px;color:var(--danger);font-size:13px;">${escapeHtml(e.message)}</div>`;
    }
  }

  function openQrModal(challenge) {
    state.currentQrChallenge = challenge;
    $('qrBaseUrlInput').value = getEffectiveBaseUrl();
    $('qrStandaloneCheck').checked = false;
    renderQrModalContent();
    openModal('qrModal');
  }

  async function openAttemptsModal(challenge) {
    $('attModalTitle').textContent = `📊「${challenge.name}」挑戰紀錄`;
    $('adminAttemptsList').innerHTML = '<div style="text-align:center;color:var(--muted);padding:16px;">載入中...</div>';
    openModal('attemptsModal');

    try {
      const res = await fetch(`/api/challenges/${encodeURIComponent(challenge.id)}/attempts`);
      const data = await res.json();
      const box = $('adminAttemptsList');
      box.innerHTML = '';
      if (!data.ok || !data.attempts || data.attempts.length === 0) {
        box.innerHTML = '<div style="text-align:center;color:var(--muted);padding:20px;">還沒有玩家提交這題的調色結果，快分享 QR Code 邀請朋友挑戰吧！</div>';
        return;
      }
      data.attempts.forEach((a, i) => {
        const row = document.createElement('div');
        row.className = 'lb-row';
        const recipeStr = (a.recipe || []).map((r) => `${r.name}×${CE.formatUnits(r.amount)}`).join('、');
        const timeStr = a.createdAt ? new Date(a.createdAt).toLocaleString('zh-TW', { hour12: false }) : '';
        row.innerHTML = `
          <div class="lb-left">
            <span class="lb-rank">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
            <span class="lb-swatch" style="background:${a.mixedHex};"></span>
            <div>
              <div style="font-weight:700;">${escapeHtml(a.playerName)} <span style="font-family:monospace;font-size:11.5px;color:var(--muted);">${a.mixedHex}</span></div>
              <div style="font-size:11px;color:var(--muted);">${escapeHtml(recipeStr || '無配方資料')} · ${timeStr}</div>
            </div>
          </div>
          <div style="font-weight:800;font-size:15px;color:var(--accent);">${Number(a.accuracy).toFixed(1)}%</div>
        `;
        box.appendChild(row);
      });
    } catch {
      $('adminAttemptsList').innerHTML = '<div style="color:var(--danger);padding:12px;">讀取失敗</div>';
    }
  }

  function startEditChallenge(ch) {
    $('editingId').value = ch.id;
    $('formHeading').textContent = `✏️ 編輯挑戰色票（${ch.hex}）`;
    $('hexInput').value = ch.hex;
    $('nameInput').value = ch.name;
    $('descInput').value = ch.description || '';
    $('palettePreset').value = ch.palettePreset || 'standard';
    $('showHexCheck').checked = Boolean(ch.showHexToPlayer);
    $('activeCheck').checked = Boolean(ch.active);

    const isCustom = ch.palettePreset === 'custom';
    $('customPaletteWrap').style.display = isCustom ? 'block' : 'none';
    if (isCustom) initCustomPaletteInputs(ch.customPalette);

    $('btnSaveChallenge').textContent = '💾 儲存修改';
    $('btnCancelEdit').style.display = 'inline-flex';
    updateLivePreview(ch.hex);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetForm() {
    $('editingId').value = '';
    $('formHeading').textContent = '🎨 新增挑戰色票（色號設定）';
    $('nameInput').value = '';
    $('descInput').value = '';
    $('palettePreset').value = 'standard';
    $('customPaletteWrap').style.display = 'none';
    $('showHexCheck').checked = false;
    $('activeCheck').checked = true;
    $('btnSaveChallenge').textContent = '✨ 建立色票並產生 QR Code';
    $('btnCancelEdit').style.display = 'none';
    updateLivePreview($('hexInput').value);
  }

  function renderChallenges() {
    $('challengeCount').textContent = String(state.challenges.length);
    const listEl = $('challengeList');
    listEl.innerHTML = '';

    if (state.challenges.length === 0) {
      listEl.innerHTML = `
        <div class="card" style="grid-column:1/-1;padding:36px;text-align:center;color:var(--muted);">
          <div style="font-size:32px;margin-bottom:8px;">🎨</div>
          <div style="font-weight:700;margin-bottom:4px;">還沒有任何挑戰色票</div>
          <div style="font-size:13px;">在左側輸入 6 碼 HEX 色號（例如 #889BC9）建立第一個調色挑戰！</div>
        </div>
      `;
      return;
    }

    state.challenges.forEach((ch) => {
      const card = document.createElement('article');
      card.className = 'card ch-card';
      const contrast = CE.getContrastTextColor(ch.hex);
      const season = CE.classifySeason(ch.hex);

      card.innerHTML = `
        <div class="ch-card-swatch" style="background:${ch.hex};color:${contrast};">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-family:monospace;font-weight:800;font-size:15px;">${ch.hex}</span>
            <span style="font-size:11.5px;font-weight:700;padding:3px 9px;border-radius:999px;background:${contrast === '#FFFFFF' ? 'rgba(0,0,0,0.26)' : 'rgba(255,255,255,0.52)'};">
              <span class="status-dot ${ch.active ? 'on' : 'off'}"></span> ${ch.active ? '開放挑戰' : '已暫停'}
            </span>
          </div>
          <div style="font-size:11.5px;opacity:0.88;">${season.icon} ${season.zh} ${season.en} · ${ch.showHexToPlayer ? '顯示色號' : '隱藏色號'}</div>
        </div>
        <div class="ch-card-body">
          <div>
            <h3 class="ch-card-title">${escapeHtml(ch.name)}</h3>
            <p class="ch-card-desc">${escapeHtml(ch.description || '無額外提示說明')}</p>
          </div>
          <div class="target-stats-row">
            <span class="pill">👥 ${ch.attemptCount || 0} 次挑戰</span>
            <span class="pill">🏆 最高 ${ch.bestScore ? ch.bestScore + '%' : '--'}</span>
          </div>
          <div class="ch-card-actions">
            <button class="btn btn-primary" data-action="qr">📱 分享 QR Code</button>
            <a class="btn" href="/play?id=${encodeURIComponent(ch.id)}" target="_blank">🎮 試玩</a>
            <button class="btn" data-action="attempts">📊 紀錄</button>
            <button class="btn" data-action="edit">✏️</button>
            <button class="btn btn-danger" data-action="delete">🗑</button>
          </div>
        </div>
      `;

      card.querySelector('[data-action="qr"]').addEventListener('click', () => openQrModal(ch));
      card.querySelector('[data-action="attempts"]').addEventListener('click', () => openAttemptsModal(ch));
      card.querySelector('[data-action="edit"]').addEventListener('click', () => startEditChallenge(ch));
      card.querySelector('[data-action="delete"]').addEventListener('click', async () => {
        if (!confirm(`確定要刪除「${ch.name} (${ch.hex})」及其所有挑戰紀錄嗎？`)) return;
        const res = await fetch(`/api/challenges/${encodeURIComponent(ch.id)}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.ok) {
          showToast('已刪除挑戰色票');
          await loadChallenges();
        }
      });

      listEl.appendChild(card);
    });
  }

  function renderLanBanner() {
    const info = state.info;
    const banner = $('lanBanner');
    if (!info) return;
    const custom = info.settings && info.settings.shareBaseUrl;
    const lanIp = info.lanIps && info.lanIps[0];
    if (custom) {
      banner.innerHTML = `🌐 <strong>已設定公開／自訂分享網址：</strong><code>${escapeHtml(custom)}</code>（所有 QR Code 將使用此網址）`;
    } else if (info.lanBound && lanIp) {
      banner.innerHTML = `📶 <strong>區網掃碼已就緒！</strong>同一個 Wi-Fi 下的手機可直接掃描 QR Code 連線至 <code>http://${lanIp}:${info.port}</code> 挑戰！`;
    } else if (lanIp) {
      banner.innerHTML = `💻 <strong>目前為本機模式</strong>（<code>${window.location.origin}</code>）。若要讓同 Wi-Fi 的手機掃描 QR Code 遊玩，請改執行專案資料夾的 <code>start-lan.bat</code>（區網 IP：<code>http://${lanIp}:${info.port}</code>），或點右上「設定分享網域」填入公開網址。`;
    } else {
      banner.innerHTML = `💻 目前伺服器執行於 <code>${window.location.origin}</code>`;
    }
  }

  async function loadInfo() {
    try {
      const res = await fetch('/api/info');
      const data = await res.json();
      if (data.ok) {
        state.info = data;
        renderLanBanner();
      }
    } catch {}
  }

  async function loadChallenges() {
    const res = await fetch('/api/challenges');
    const data = await res.json();
    if (data.ok) {
      state.challenges = data.challenges || [];
      renderChallenges();
    }
  }

  function downloadCanvasPng(canvas, filename) {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename;
    a.click();
  }

  async function init() {
    if (localStorage.getItem(LS_THEME) === 'dark') {
      document.body.classList.add('dark');
      $('btnTheme').textContent = '☀️';
    }
    $('btnTheme').addEventListener('click', () => {
      const dark = document.body.classList.toggle('dark');
      localStorage.setItem(LS_THEME, dark ? 'dark' : 'light');
      $('btnTheme').textContent = dark ? '☀️' : '🌙';
    });

    // Quick Hex inspiration dots
    const quickRow = $('quickHexRow');
    QUICK_HEXES.forEach((h) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'quick-hex-dot';
      dot.style.background = h;
      dot.title = h;
      dot.addEventListener('click', () => {
        $('hexInput').value = h;
        updateLivePreview(h);
      });
      quickRow.appendChild(dot);
    });

    // Live Hex & Color Picker sync
    $('hexInput').addEventListener('input', (e) => {
      let val = e.target.value.trim().toUpperCase();
      if (val && !val.startsWith('#') && /^[0-9A-F]{1,6}$/.test(val)) {
        val = '#' + val;
      }
      updateLivePreview(val);
    });
    $('hexInput').addEventListener('blur', (e) => {
      const nh = CE.normalizeHex(e.target.value);
      if (nh) {
        e.target.value = nh;
        updateLivePreview(nh);
      }
    });
    $('colorPicker').addEventListener('input', (e) => {
      const h = e.target.value.toUpperCase();
      $('hexInput').value = h;
      updateLivePreview(h);
    });
    $('nameInput').addEventListener('input', () => updateLivePreview($('hexInput').value));

    $('palettePreset').addEventListener('change', (e) => {
      const isCustom = e.target.value === 'custom';
      $('customPaletteWrap').style.display = isCustom ? 'block' : 'none';
      if (isCustom && $('customPaletteGrid').children.length === 0) {
        initCustomPaletteInputs();
      }
    });

    $('btnCancelEdit').addEventListener('click', resetForm);

    // Submit Create / Update Challenge
    $('challengeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const hex = updateLivePreview($('hexInput').value);
      if (!hex) return;

      const closest = CE.findClosestColorName(hex);
      const name = $('nameInput').value.trim() || `${closest.zh} ${closest.en}`;
      const payload = {
        hex,
        name,
        description: $('descInput').value.trim(),
        palettePreset: $('palettePreset').value,
        customPalette: $('palettePreset').value === 'custom' ? readCustomPaletteInputs() : [],
        showHexToPlayer: $('showHexCheck').checked,
        active: $('activeCheck').checked,
      };

      const editId = $('editingId').value.trim();
      const url = editId ? `/api/challenges/${encodeURIComponent(editId)}` : '/api/challenges';
      const method = editId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(data.error || '儲存失敗');
        return;
      }

      await loadChallenges();
      if (editId) {
        showToast('已更新挑戰色票！');
        resetForm();
      } else {
        showToast('已建立挑戰色票並產生 QR Code！');
        resetForm();
        if (data.challenge) openQrModal(data.challenge);
      }
    });

    // QR Modal controls
    $('qrBaseUrlInput').addEventListener('input', renderQrModalContent);
    $('qrStandaloneCheck').addEventListener('change', renderQrModalContent);
    $('btnSaveBaseUrl').addEventListener('click', async () => {
      const val = $('qrBaseUrlInput').value.trim().replace(/\/+$/, '');
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shareBaseUrl: val }),
      });
      const data = await res.json();
      if (data.ok) {
        await loadInfo();
        renderQrModalContent();
        showToast('已套用並儲存分享網址！');
      }
    });

    $('btnCopyQrUrl').addEventListener('click', () => {
      const u = $('qrUrlInput').value;
      navigator.clipboard.writeText(u).then(
        () => showToast('已複製挑戰連結！'),
        () => showToast('複製失敗，請手動選取網址')
      );
    });

    $('btnDownloadQrPng').addEventListener('click', () => {
      if (!state.currentQrChallenge) return;
      const url = $('qrUrlInput').value;
      const canvas = document.createElement('canvas');
      QR.renderToCanvas(canvas, url, { size: 640, margin: 4 });
      downloadCanvasPng(canvas, `qr-${state.currentQrChallenge.id}-${state.currentQrChallenge.hex.slice(1)}.png`);
      showToast('已下載純 QR Code PNG！');
    });

    $('btnDownloadPoster').addEventListener('click', () => {
      if (!state.currentQrChallenge) return;
      const url = $('qrUrlInput').value;
      const canvas = QR.renderPosterCard(state.currentQrChallenge, url);
      downloadCanvasPng(canvas, `colormatch-card-${state.currentQrChallenge.hex.slice(1)}.png`);
      showToast('已下載挑戰邀請圖卡 PNG！');
    });

    // Settings Modal
    $('btnShareSettings').addEventListener('click', () => {
      const s = (state.info && state.info.settings) || {};
      $('studioNameInput').value = s.studioName || 'ColorMatch Studio 調色挑戰';
      $('globalBaseUrlInput').value = s.shareBaseUrl || '';
      openModal('settingsModal');
    });

    $('btnSaveSettings').addEventListener('click', async () => {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studioName: $('studioNameInput').value.trim(),
          shareBaseUrl: $('globalBaseUrlInput').value.trim(),
        }),
      });
      const data = await res.json();
      if (data.ok) {
        await loadInfo();
        closeModal('settingsModal');
        showToast('已儲存設定！');
      }
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.remove('open');
      });
    });

    updateLivePreview('#889BC9');
    await Promise.all([loadInfo(), loadChallenges()]);
  }

  init();
})();
