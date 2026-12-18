(function () {
  'use strict';

  // ---- State (IIFE closure, tab lifetime only; nothing persisted) ----
  const WIDGET_ID = 'oi-sentiment-widget';
  const GRADIENT_ID = 'oi-sentiment-glow'; // fixed id: no per-render defs leak
  const DEBUG = false;
  const PATH_MATCH = '/open-interest/oi-change-vs-strike';
  let retryTimer = null;
  let refreshTimer = null;
  let lastUrl = location.href;
  let navDebounce = null;

  const log = (...a) => { if (DEBUG) console.log('[OI Sentiment]', ...a); };

  // ---- SVG discovery: three ordered strategies ----
  function findChartSVG() {
    // (A) rect whose fill contains the put-bar pattern names
    const rectA = document.querySelector(
      'rect[fill*="PutOiSolidBar"], rect[fill*="put-oi-slanted-lines"]'
    );
    if (rectA) {
      const svg = rectA.closest('svg');
      if (svg) return svg;
    }
    // (B) Radix tabs panel with dynamic session id
    const panel = document.querySelector('[id*="-content-oi-change-vs-strike"]');
    if (panel) {
      const svg = panel.querySelector('svg');
      if (svg) return svg;
    }
    // (C) first SVG with 20+ visx bars
    const svgs = document.querySelectorAll('svg');
    for (const svg of svgs) {
      if (svg.querySelectorAll('rect.visx-bar').length >= 20) return svg;
    }
    return null;
  }

  // ---- OI extraction (attribute substring matches, not computed style) ----
  function extractOIData(svg) {
    const d = {
      putSolid: 0, putIncrease: 0, putDecrease: 0,
      callSolid: 0, callIncrease: 0, callDecrease: 0
    };
    svg.querySelectorAll('rect.visx-bar').forEach((r) => {
      const fill = r.getAttribute('fill') || '';
      const stroke = r.getAttribute('stroke') || '';
      const h = parseFloat(r.getAttribute('height')) || 0;
      if (!(h > 0)) return;

      if (fill === 'none') {
        if (stroke.includes('PutOiSolidBar')) d.putDecrease += h;
        else if (stroke.includes('CallOiSolidBar')) d.callDecrease += h;
      } else if (fill.includes('PutOiSolidBar')) {
        d.putSolid += h;
      } else if (fill.includes('put-oi-slanted-lines')) {
        d.putIncrease += h;
      } else if (fill.includes('CallOiSolidBar')) {
        d.callSolid += h;
      } else if (fill.includes('call-oi-slanted-lines')) {
        d.callIncrease += h;
      }
    });
    d.totalPut = d.putSolid + d.putIncrease;
    d.totalCall = d.callSolid + d.callIncrease;
    d.netPut = d.putIncrease - d.putDecrease;
    d.netCall = d.callIncrease - d.callDecrease;
    return d;
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---- Sentiment ----
  function calcSentiment(d) {
    const pcr = d.totalCall > 0 ? d.totalPut / d.totalCall : 0;
    let pcrOIChange;
    if (d.netCall === 0) pcrOIChange = d.netPut > 0 ? 999 : -999;
    else pcrOIChange = d.netPut / d.netCall;

    const totalNet = d.netPut + d.netCall;
    let direction = 'neutral';
    let pct = 50;

    if (Number.isFinite(pcrOIChange) && totalNet !== 0) {
      if (pcrOIChange < 0.9) {
        direction = 'bearish';
        pct = clamp((1 - pcrOIChange) * 100, 10, 90);
      } else if (pcrOIChange > 1.1) {
        direction = 'bullish';
        pct = clamp((1 - 1 / pcrOIChange) * 100, 10, 90);
      }
    } else {
      // Flat-day fallback: total PCR
      if (pcr > 1.1) {
        direction = 'bullish';
        pct = clamp(50 + (pcr - 1) * 25, 50, 75);
      } else if (pcr < 0.9) {
        direction = 'bearish';
        pct = clamp(50 + (1 - pcr) * 25, 50, 75);
      }
    }

    let label = 'Neutral';
    if (direction === 'bullish') label = pct >= 65 ? 'Bullish' : 'Mildly Bullish';
    if (direction === 'bearish') label = pct >= 65 ? 'Bearish' : 'Mildly Bearish';

    return { direction, pct: Math.round(pct), label, pcr, pcrOIChange };
  }

  const COLORS = { bearish: '#EF4444', bullish: '#22C55E', neutral: '#9CA3AF' };
  const DESCS = {
    bearish: 'Call OI building up',
    bullish: 'Put OI building up',
    neutral: 'OI is balanced'
  };

  // ---- Widget DOM ----
  function buildWidget(s) {
    const color = COLORS[s.direction];
    const r = 68;
    const circ = 2 * Math.PI * r;
    const arc = (circ * s.pct) / 100;
    const font =
      '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
    const pcrChange =
      Math.abs(s.pcrOIChange) >= 999 ? 'N/A' : s.pcrOIChange.toFixed(2);

    const el = document.createElement('div');
    el.id = WIDGET_ID;
    el.style.cssText =
      'background:#fff;border-radius:12px;padding:16px 20px 18px;' +
      'box-shadow:0 1px 4px rgba(0,0,0,.1),inset 0 0 0 1px rgba(0,0,0,.1);' +
      'max-width:310px;position:relative;z-index:10;margin:16px 0 0;' +
      'font-family:' + font + ';box-sizing:border-box;';

    el.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;padding-bottom:12px;' +
      'border-bottom:1px solid #E9ECF0;margin-bottom:12px;">' +
      '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">' +
      '<rect x="1" y="9" width="4" height="8" rx="1" fill="#2563EB"/>' +
      '<rect x="7" y="2" width="4" height="15" rx="1" fill="#2563EB"/>' +
      '<rect x="13" y="6" width="4" height="11" rx="1" fill="#2563EB"/></svg>' +
      '<span style="font-weight:700;font-size:14px;color:#111827;">Market Sentiment</span>' +
      '<span style="font-size:12px;color:#6B7280;">(based on OI)</span></div>' +

      '<div style="position:relative;width:200px;height:200px;margin:0 auto;">' +
      '<svg width="200" height="200" viewBox="0 0 200 200">' +
      '<defs><radialGradient id="' + GRADIENT_ID + '">' +
      '<stop offset="0%" stop-color="' + color + '" stop-opacity="0.3"/>' +
      '<stop offset="100%" stop-color="' + color + '" stop-opacity="0"/>' +
      '</radialGradient></defs>' +
      '<circle cx="100" cy="100" r="88" fill="url(#' + GRADIENT_ID + ')"/>' +
      '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="#E9ECF0" stroke-width="20"/>' +
      '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="' + color + '"' +
      ' stroke-width="20" stroke-linecap="round"' +
      ' stroke-dasharray="' + arc.toFixed(2) + ' ' + circ.toFixed(2) + '"' +
      ' transform="rotate(-90 100 100)"/></svg>' +
      '<div style="position:absolute;inset:0;display:flex;flex-direction:column;' +
      'align-items:center;justify-content:center;text-align:center;">' +
      '<div style="font-size:18px;font-weight:700;color:' + color + ';">' + s.label + '</div>' +
      '<div style="font-size:11px;color:#6B7280;margin:2px 0;">' + DESCS[s.direction] + '</div>' +
      '<div style="font-size:17px;font-weight:700;color:' + color + ';">' + s.pct + '%</div>' +
      '</div></div>' +

      '<div style="background:#F9FAFB;border:1px solid #E9ECF0;border-radius:8px;' +
      'padding:8px 12px;margin-top:12px;text-align:center;font-size:13px;color:#374151;">' +
      '<div>PCR: ' + s.pcr.toFixed(2) + '</div>' +
      '<div>PCR OI Change: ' + pcrChange + '</div></div>';
    return el;
  }

  // ---- Insertion ----
  function removeWidget() {
    const old = document.getElementById(WIDGET_ID);
    if (old) old.remove();
  }

  function inject() {
    const svg = findChartSVG();
    if (!svg) { log('svg not found'); return false; }
    const data = extractOIData(svg);
    if (data.totalPut + data.totalCall <= 0) { log('no OI data'); return false; }

    const sentiment = calcSentiment(data);
    log('sentiment', sentiment, data);
    const widget = buildWidget(sentiment);

    removeWidget();

    // Up to 6 ancestors walking up from svg.parentElement
    const levels = [];
    let node = svg.parentElement;
    while (node && levels.length < 6) { levels.push(node); node = node.parentElement; }
    const anchor = levels[1] || levels[0];
    if (!anchor) return false;
    anchor.insertAdjacentElement('afterend', widget);

    // If collapsed (height < 10) after one frame, retry one level higher
    requestAnimationFrame(() => {
      const w = document.getElementById(WIDGET_ID);
      if (!w) return;
      if (w.getBoundingClientRect().height < 10 && levels[2]) {
        w.remove();
        levels[2].insertAdjacentElement('afterend', widget);
      }
    });
    return true;
  }

  // ---- Lifecycle ----
  function stopRetry() {
    if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
  }
  function stopRefresh() {
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  }

  function startRefresh() {
    stopRefresh();
    refreshTimer = setInterval(inject, 30000); // inject() already replaces the widget
  }

  function startRetry() {
    stopRetry();
    stopRefresh(); // prevent retry/refresh overlap
    const started = Date.now();
    const attempt = () => {
      if (inject()) {
        stopRetry();
        startRefresh();
      } else if (Date.now() - started > 180000) {
        stopRetry();
      }
    };
    attempt();
    if (!retryTimer && !refreshTimer) retryTimer = setInterval(attempt, 2000);
  }

  function onNavigate() {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    stopRetry();
    stopRefresh();
    removeWidget();
    if (location.pathname.indexOf(PATH_MATCH) !== -1) startRetry();
  }

  // Debounced SPA navigation detection
  new MutationObserver(() => {
    if (navDebounce) clearTimeout(navDebounce);
    navDebounce = setTimeout(onNavigate, 300);
  }).observe(document, { subtree: true, childList: true });

  startRetry();
})();
