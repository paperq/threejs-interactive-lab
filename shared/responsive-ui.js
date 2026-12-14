// ==========================================
// 共用電腦＋手機自適應控制與雙指縮放模組 (Demos 01-07)
// 用法：<body data-rui-panels=".panel,.hero" data-rui-centered=".dock" data-rui-pinch="true">
// ==========================================
(function () {
  const body = document.body;
  const panelSel = body.dataset.ruiPanels || '';
  const centeredSel = body.dataset.ruiCentered || '';
  const enablePinch = body.dataset.ruiPinch !== 'false';
  const pageSize = body.dataset.ruiSize || '';
  const pageSizeTip = body.dataset.ruiSizeTip || '包含本頁程式碼、3D 資源與 Three.js 引擎（gzipped ~0.16 MB）';

  if (pageSize) {
    const badge = document.createElement('div');
    badge.className = 'rui-size-badge';
    badge.title = pageSizeTip;
    badge.innerHTML = `<span class="rui-bolt">⚡</span><span>${pageSize}</span>`;
    document.body.appendChild(badge);
  }

  // 一鍵隱藏 / 顯示全部 UI 按鈕（全網頁適用，快捷鍵 H）
  const hideBtn = document.createElement('button');
  hideBtn.type = 'button';
  hideBtn.className = 'rui-hide-ui-btn';
  hideBtn.title = '隱藏或顯示全部介面 (快捷鍵 H)';
  hideBtn.textContent = '👁 隱藏 UI';
  document.body.appendChild(hideBtn);

  function setUiHidden(hidden) {
    body.classList.toggle('rui-ui-hidden', hidden);
    hideBtn.textContent = hidden ? '👁 顯示 UI' : '👁 隱藏 UI';
  }

  hideBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setUiHidden(!body.classList.contains('rui-ui-hidden'));
  });

  window.addEventListener('keydown', (e) => {
    if (e.key && e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      setUiHidden(!body.classList.contains('rui-ui-hidden'));
    }
  });

  if (enablePinch) {
    body.classList.add('rui-touch-3d');
  }

  // 1. 標記可收合面板並加入手機版懸浮開關
  if (panelSel) {
    const panels = document.querySelectorAll(panelSel);
    panels.forEach((el) => el.classList.add('rui-collapsible'));

    if (centeredSel) {
      document.querySelectorAll(centeredSel).forEach((el) => {
        el.classList.add('rui-centered');
      });
    }

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'rui-fab';
    fab.textContent = '⚙ 控制面板 ▲';
    document.body.appendChild(fab);

    function setOpen(open) {
      body.classList.toggle('rui-open', open);
      fab.textContent = open ? '收起面板 ▼' : '⚙ 控制面板 ▲';
    }

    fab.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!body.classList.contains('rui-open'));
    });

    // 手機點擊 3D 畫布時自動收起面板
    const canvasWrap = document.getElementById('canvas-container');
    if (canvasWrap) {
      canvasWrap.addEventListener('pointerdown', () => {
        if (window.innerWidth <= 820 && body.classList.contains('rui-open')) {
          setOpen(false);
        }
      });
    }
  }

  // 2. 通用手機雙指縮放（Pinch-to-Zoom -> 轉發平滑 wheel 事件給 Three.js 相機）
  if (enablePinch) {
    const pointers = new Map();
    let lastDist = null;

    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target && e.target.tagName === 'CANVAS') {
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
      },
      { passive: true }
    );

    window.addEventListener(
      'pointermove',
      (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 2) {
          const pts = Array.from(pointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (lastDist !== null) {
            const deltaY = (lastDist - dist) * 3.2;
            const canvas = document.querySelector('#canvas-container canvas');
            if (canvas) {
              canvas.dispatchEvent(
                new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })
              );
            }
          }
          lastDist = dist;
        }
      },
      { passive: true }
    );

    function endPtr(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastDist = null;
    }
    window.addEventListener('pointerup', endPtr);
    window.addEventListener('pointercancel', endPtr);
  }
})();
