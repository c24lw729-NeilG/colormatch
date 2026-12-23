(function () {
  'use strict';

  const CE = window.ColorEngine;
  const QR = window.QRCodeGen;

  const DEFAULT_PASSCODE = '0308';
  const SS_UNLOCKED = 'cms_admin_unlocked_v1';
  const LS_CHALLENGES = 'cms_gh_challenges_v1';
  const LS_BASE_URL = 'cms_gh_base_url_v1';
  const LS_THEME = 'cms_theme_v1';

  const QUICK_HEXES = [
    '#889BC9', '#C88A92', '#DCB676', '#7C9B8E', '#C46444',
    '#E89B72', '#5A6E8C', '#A68DB8', '#879F5B', '#D8B99B',
    '#2E8CE6', '#DC3E42',
  ];

  const DEFAULT_SAMPLES = [
    {
      id: 'sample1',
      hex: '#889BC9',
      name: '長春花藍 Periwinkle',
      showHexToPlayer: false,
      palettePreset: 'standard',
      customPalette: [],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'sample2',
      hex: '#C88A92',
      name: '乾燥玫瑰 Dusty Rose',
      showHexToPlayer: false,
      palettePreset: 'standard',
      customPalette: [],
      createdAt: new Date().toISOString(),
    },
  ];

  const state = {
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

  function openModal(id) { $(id).classList.add('open'); }
  function closeModal(id) { $(id).classList.remove('open'); }

  // ===== Passcode Gate (0308) =====
  function setupPasscodeGate() {
    const overlay = $('adminLockOverlay');
    const lockCard = $('lockCard');
    const pinInput = $('pinInput');
    const pinError = $('pinError');

    if (sessionStorage.getItem(SS_UNLOCKED) === '1') {
      overlay.classList.add('unlocked');
    }

    $('lockForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (pinInput.value.trim() === DEFAULT_PASSCODE) {
        sessionStorage.setItem(SS_UNLOCKED, '1');
        overlay.classList.add('unlocked');
        pinInput.value = '';
        pinError.textContent = '';
        showToast('驗證成功，歡迎進入後台！');
      } else {
        pinError.textContent = '密碼錯誤，請重新輸入';
        pinInput.value = '';
        pinInput.focus();
        lockCard.classList.remove('shake');
        void lockCard.offsetWidth;
        lockCard.classList.add('shake');
      }
    });

    $('btnLockAdmin').addEventListener('click', () => {
      sessionStorage.removeItem(SS_UNLOCKED);
      overlay.classList.remove('unlocked');
      pinInput.value = '';
      pinError.textContent = '';
      setTimeout(() => pinInput.focus(), 50);
    });
  }

  function loadChallenges() {
    try {
      const raw = localStorage.getItem(LS_CHALLENGES);
      if (!raw) {
        localStorage.setItem(LS_CHALLENGES, JSON.stringify(DEFAULT_SAMPLES));
        return [...DEFAULT_SAMPLES];
      }
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [...DEFAULT_SAMPLES];
    } catch {
      return [...DEFAULT_SAMPLES];
    }
  }

  function saveChallenges() {
    localStorage.setItem(LS_CHALLENGES, JSON.stringify(state.challenges));
  }

  function shortId() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  }

  function getAutoBaseUrl() {
    try {
      return new URL('./', window.location.href).href;
    } catch {
      return window.location.origin + '/';
    }
  }

  function getEffectiveBaseUrl() {
    const custom = (localStorage.getItem(LS_BASE_URL) || '').trim();
    if (custom) return custom.endsWith('/') ? custom : custom + '/';
    return getAutoBaseUrl();
  }

  function buildShareUrl(ch, useRelative) {
    const p = new URLSearchParams();
    p.set('c', ch.hex.replace('#', ''));
    if (ch.name) p.set('n', ch.name);
    if (ch.showHexToPlayer) p.set('h', '1');
    if (ch.palettePreset === 'earth') p.set('p', 'e');
    else if (ch.palettePreset === 'pastel') p.set('p', 'm');
    else if (ch.palettePreset === 'custom' && Array.isArray(ch.customPalette) && ch.customPalette.length >= 3) {
      p.set('p', ch.customPalette.map((x) => x.replace('#', '')).join(','));
    }

    if (useRelative) return `./index.html?${p.toString()}`;
    const base = getEffectiveBaseUrl();
    if (base.startsWith('file://')) return `${base}index.html?${p.toString()}`;
    return `${base}?${p.toString()}`;
  }

  function renderHostBanner() {
    const banner = $('hostBanner');
    const base = getEffectiveBaseUrl();
    if (/^https:\/\//i.test(base)) {
      banner.innerHTML = `✅ <strong>公開分享已就緒！</strong>目前分享網址為 <code>${escapeHtml(base)}</code>，產生的 QR Code 全球任何手機都能直接掃描挑戰！`;
    } else {
      banner.innerHTML = `🚀 <strong>GitHub Pages 純靜態版</strong>：目前網址為 <code>${escapeHtml(base)}</code>。上傳到 GitHub Pages 後從公開網址開啟，QR Code 會自動帶入公開網址！`;
    }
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
      item.innerHTML = `<input type="color" value="${h}" /><input type="text" value="${h}" maxlength="7" />`;
      const cp = item.querySelector('input[type="color"]');
      const tp = item.querySelector('input[type="text"]');
      cp.addEventListener('input', () => { tp.value = cp.value.toUpperCase(); });
      tp.addEventListener('input', () => {
        const nh = CE.normalizeHex(tp.value);
        if (nh) cp.value = nh;
      });
      grid.appendChild(item);
    }
  }

  function readCustomPaletteInputs() {
    const out = [];
    $('customPaletteGrid').querySelectorAll('input[type="text"]').forEach((inp) => {
      const nh = CE.normalizeHex(inp.value);
      if (nh) out.push(nh);
    });
    return out;
  }

  function openQrModal(ch) {
    state.currentQrChallenge = ch;
    const url = buildShareUrl(ch, false);

    $('qrSwatchChip').style.background = ch.hex;
    $('qrChName').textContent = ch.name;
    $('qrChHex').textContent = `${ch.hex} · ${ch.showHexToPlayer ? '玩家可見色號' : '隱藏色號挑戰'}`;
    $('qrUrlInput').value = url;

    try {
      $('qrSvgContainer').innerHTML = QR.toSvg(url, { size: 228, margin: 3, dark: '#1B1D24', light: '#FFFFFF' });
      const isLocal = /^(file:\/\/|https?:\/\/(localhost|127\.0\.0\.1))/i.test(url);
      $('qrScanHint').textContent = isLocal
        ? '💡 目前為本機預覽網址；上傳 GitHub Pages 後從公開網址開啟即可直接讓手機掃描！'
        : '📱 讓其他玩家用手機相機掃描上方 QR Code 即可直接挑戰！';
    } catch (e) {
      $('qrSvgContainer').innerHTML = `<div style="padding:20px;color:var(--danger);font-size:13px;">${escapeHtml(e.message)}</div>`;
    }
    openModal('qrModal');
  }

  function startEditChallenge(ch) {
    $('editingId').value = ch.id;
    $('formHeading').textContent = `✏️ 編輯挑戰色票（${ch.hex}）`;
    $('hexInput').value = ch.hex;
    $('nameInput').value = ch.name;
    $('palettePreset').value = ch.palettePreset || 'standard';
    $('showHexCheck').checked = Boolean(ch.showHexToPlayer);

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
    $('palettePreset').value = 'standard';
    $('customPaletteWrap').style.display = 'none';
    $('showHexCheck').checked = false;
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
      const playHref = buildShareUrl(ch, true);
      const presetLabel =
        ch.palettePreset === 'custom'
          ? '自訂顏料'
          : (CE.PALETTE_PRESETS[ch.palettePreset] && CE.PALETTE_PRESETS[ch.palettePreset].label) || '標準 9 色';

      card.innerHTML = `
        <div class="ch-card-swatch" style="background:${ch.hex};color:${contrast};">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-family:monospace;font-weight:800;font-size:15px;">${ch.hex}</span>
            <span style="font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:${contrast === '#FFFFFF' ? 'rgba(0,0,0,0.26)' : 'rgba(255,255,255,0.52)'};">
              ${escapeHtml(presetLabel)}
            </span>
          </div>
          <div style="font-size:11.5px;opacity:0.88;">${season.icon} ${season.zh} ${season.en} · ${ch.showHexToPlayer ? '顯示色號' : '隱藏色號'}</div>
        </div>
        <div class="ch-card-body">
          <h3 class="ch-card-title">${escapeHtml(ch.name)}</h3>
          <div class="ch-card-actions">
            <button class="btn btn-primary" data-action="qr">📱 分享 QR Code</button>
            <a class="btn" href="${escapeHtml(playHref)}" target="_blank">🎮 試玩</a>
            <button class="btn" data-action="edit" title="編輯">✏️</button>
            <button class="btn btn-danger" data-action="delete" title="刪除">🗑</button>
          </div>
        </div>
      `;

      card.querySelector('[data-action="qr"]').addEventListener('click', () => openQrModal(ch));
      card.querySelector('[data-action="edit"]').addEventListener('click', () => startEditChallenge(ch));
      card.querySelector('[data-action="delete"]').addEventListener('click', () => {
        if (!confirm(`確定要刪除「${ch.name} (${ch.hex})」嗎？`)) return;
        state.challenges = state.challenges.filter((x) => x.id !== ch.id);
        saveChallenges();
        renderChallenges();
        showToast('已刪除挑戰色票');
      });

      listEl.appendChild(card);
    });
  }

  function downloadCanvasPng(canvas, filename) {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename;
    a.click();
  }

  function init() {
    setupPasscodeGate();

    if (localStorage.getItem(LS_THEME) === 'dark') {
      document.body.classList.add('dark');
      $('btnTheme').textContent = '☀️';
    }
    $('btnTheme').addEventListener('click', () => {
      const dark = document.body.classList.toggle('dark');
      localStorage.setItem(LS_THEME, dark ? 'dark' : 'light');
      $('btnTheme').textContent = dark ? '☀️' : '🌙';
    });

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

    $('hexInput').addEventListener('input', (e) => {
      let val = e.target.value.trim().toUpperCase();
      if (val && !val.startsWith('#') && /^[0-9A-F]{1,6}$/.test(val)) val = '#' + val;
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
      if (isCustom && $('customPaletteGrid').children.length === 0) initCustomPaletteInputs();
    });

    $('btnCancelEdit').addEventListener('click', resetForm);

    $('challengeForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const hex = updateLivePreview($('hexInput').value);
      if (!hex) return;

      const closest = CE.findClosestColorName(hex);
      const name = $('nameInput').value.trim() || `${closest.zh} ${closest.en}`;
      const editId = $('editingId').value.trim();
      const item = {
        id: editId || shortId(),
        hex,
        name,
        palettePreset: $('palettePreset').value,
        customPalette: $('palettePreset').value === 'custom' ? readCustomPaletteInputs() : [],
        showHexToPlayer: $('showHexCheck').checked,
        createdAt: new Date().toISOString(),
      };

      if (editId) {
        state.challenges = state.challenges.map((x) => (x.id === editId ? item : x));
        saveChallenges();
        renderChallenges();
        resetForm();
        showToast('已更新挑戰色票！');
      } else {
        state.challenges.unshift(item);
        saveChallenges();
        renderChallenges();
        resetForm();
        showToast('已建立挑戰色票並產生 QR Code！');
        openQrModal(item);
      }
    });

    $('btnCopyQrUrl').addEventListener('click', () => {
      navigator.clipboard.writeText($('qrUrlInput').value).then(
        () => showToast('已複製挑戰連結！'),
        () => showToast('複製失敗，請手動選取網址')
      );
    });

    $('btnDownloadQrPng').addEventListener('click', () => {
      if (!state.currentQrChallenge) return;
      const canvas = document.createElement('canvas');
      QR.renderToCanvas(canvas, $('qrUrlInput').value, { size: 640, margin: 4 });
      downloadCanvasPng(canvas, `qr-${state.currentQrChallenge.hex.slice(1)}.png`);
      showToast('已下載純 QR Code PNG！');
    });

    $('btnDownloadPoster').addEventListener('click', () => {
      if (!state.currentQrChallenge) return;
      const canvas = QR.renderPosterCard(state.currentQrChallenge, $('qrUrlInput').value);
      downloadCanvasPng(canvas, `colormatch-card-${state.currentQrChallenge.hex.slice(1)}.png`);
      showToast('已下載挑戰邀請圖卡 PNG！');
    });

    $('btnBaseUrlModal').addEventListener('click', () => {
      $('customBaseInput').value = localStorage.getItem(LS_BASE_URL) || '';
      openModal('baseUrlModal');
    });
    $('btnSaveBaseUrl').addEventListener('click', () => {
      const val = $('customBaseInput').value.trim();
      if (val) localStorage.setItem(LS_BASE_URL, val);
      else localStorage.removeItem(LS_BASE_URL);
      renderHostBanner();
      closeModal('baseUrlModal');
      showToast('已儲存分享網址設定！');
    });
    $('btnResetBaseUrl').addEventListener('click', () => {
      localStorage.removeItem(LS_BASE_URL);
      $('customBaseInput').value = '';
      renderHostBanner();
      closeModal('baseUrlModal');
      showToast('已恢復自動偵測目前網址');
    });

    $('btnExportJson').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.challenges, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `colormatch-swatches-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('已匯出色票清單備份檔！');
    });

    $('btnImportJson').addEventListener('click', () => $('importFileInput').click());
    $('importFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!Array.isArray(parsed)) throw new Error('格式錯誤');
          const valid = parsed.filter((x) => x && CE.normalizeHex(x.hex)).map((x) => ({
            id: x.id || shortId(),
            hex: CE.normalizeHex(x.hex),
            name: String(x.name || `挑戰色 ${x.hex}`),
            palettePreset: x.palettePreset || 'standard',
            customPalette: Array.isArray(x.customPalette) ? x.customPalette : [],
            showHexToPlayer: Boolean(x.showHexToPlayer),
            createdAt: x.createdAt || new Date().toISOString(),
          }));
          if (valid.length === 0) throw new Error('沒有有效的色票');
          state.challenges = valid;
          saveChallenges();
          renderChallenges();
          showToast(`成功匯入 ${valid.length} 個挑戰色票！`);
        } catch {
          showToast('匯入失敗：請選擇正確的 JSON 備份檔');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.remove('open');
      });
    });

    state.challenges = loadChallenges();
    renderHostBanner();
    updateLivePreview('#889BC9');
    renderChallenges();
  }

  init();
})();
