(() => {
  'use strict';
  const html = document.documentElement;
  const app = document.getElementById('tcbui-app');
  const toastEl = document.getElementById('tcbui-toast');
  const ACCENT_CYCLE = ['indigo', 'emerald', 'amber'];
  let toastTimer = null, activeVt = null, sparkSeq = 0;
  let topbarRefs = null;
  let isCollapsed = false;
  const SAFE_IMG_RE = /^(https:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i;
  const isSafeImageUrl = (u) => typeof u === 'string' && SAFE_IMG_RE.test(u.trim());

  const DEFAULT_SPEC = {
    title: 'TCBUI 智能交互界面',
    subtitle: 'TCB Style S2 / Native 双皮肤四态 · SEP-1865 双向握手',
    badge: 'v1.0.3',
    blocks: [
      { type: 'hero', title: '本月云端算力支出', subtitle: '较上月优化了空闲实例调度与缓存命中率', value: '¥684.50', delta: '环比 -14.2%', trend: 'up', spark: [820, 790, 745, 760, 710, 684.5], stats: [{ label: '调用次数', value: '3315次' }, { label: 'P95 延迟', value: '1.24s' }, { label: '缓存命中', value: '74.2%' }] },
      { type: 'kpi', title: '核心指标总览', items: [
        { label: '总请求数', value: '3315次', delta: '+18.4%', trend: 'up', spark: [12, 16, 18, 21, 25, 29] },
        { label: 'Token 吞吐', value: '16.6M', delta: '+24.1%', trend: 'up', spark: [8, 10, 11, 13, 15, 16.6] },
        { label: '平均响应', value: '1.24s', delta: '-9.3%', trend: 'up', spark: [1.8, 1.65, 1.5, 1.42, 1.31, 1.24] },
        { label: '命中率', value: '74.2%', delta: '+6.1%', trend: 'up', spark: [61, 64, 67, 70, 72, 74.2] },
      ] },
      { type: 'timeline', title: '构建与发布链路', steps: [
        { title: '目录与规范校验', desc: '确认零外部依赖与 `dist/` 产物体积达标', status: 'done', time: '0.1s' },
        { title: '双皮肤渲染自检', desc: '正在核对 TCB S2 与 Native 四态对比度', status: 'active', time: '0.2s' },
        { title: '写入插件目录', desc: '同步部署并更新本地清单', status: 'pending' },
      ] },
    ],
    promptChips: ['生成方案对比卡', '渲染精选横滑轮播', '导出离线 HTML'],
  };

  let currentSpec = DEFAULT_SPEC;
  let hasExplicitSpec = false;
  const inHostFrame = (() => { try { return Boolean(window.parent && window.parent !== window); } catch { return true; } })();
  if (inHostFrame) html.setAttribute('data-host', 'true');
  function syncHostBg(hc) {
    const bg = hc?.styles?.variables?.['--color-background-primary'];
    if (typeof bg === 'string' && bg.trim() && html.style && typeof html.style.setProperty === 'function') {
      html.style.setProperty('--host-bg', bg.trim());
    }
  }
  try {
    const raw = document.getElementById('tcbui-initial-spec')?.textContent?.trim();
    if (raw && raw !== 'null') { currentSpec = JSON.parse(raw); hasExplicitSpec = true; }
  } catch { /* ignore */ }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2200);
  }
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, String(v));
      }
    }
    for (const c of children) {
      if (c == null || c === false) continue;
      node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return node;
  }
  function svgEl(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null) node.setAttribute(k, String(v));
    return node;
  }
  function appendRichText(target, text) {
    const str = String(text ?? ''); const re = /`([^`]+)`|\*\*([^*]+)\*\*/g; let last = 0, m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) target.appendChild(document.createTextNode(str.slice(last, m.index)));
      if (m[1] !== undefined) target.appendChild(el('code', { class: 'tcb-inline-code', text: m[1] }));
      else target.appendChild(el('strong', { text: m[2] }));
      last = re.lastIndex;
    }
    if (last < str.length) target.appendChild(document.createTextNode(str.slice(last)));
    return target;
  }
  function createSafeImage(src, alt, cls) {
    if (!isSafeImageUrl(src)) return null;
    const img = el('img', { src: src.trim(), alt: alt || '', class: cls, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => { img.style.display = 'none'; });
    return img;
  }
  function normalizeOpt(o) {
    return (o && typeof o === 'object') ? { label: String(o.label ?? o.value ?? ''), value: String(o.value ?? o.label ?? '') } : { label: String(o), value: String(o) };
  }
  function reportSize(force) {
    const rect = app && typeof app.getBoundingClientRect === 'function' ? app.getBoundingClientRect() : null;
    const w = Math.ceil(Math.max(app?.scrollWidth || 0, rect?.width || 0, document.documentElement?.scrollWidth || 0));
    const h = Math.ceil(Math.max(rect?.height || 0, app?.scrollHeight || 0));
    if (force || (w > 0 && h > 0)) postHost('ui/notifications/size-changed', { width: w, height: h });
  }
  function emitAction(action, payload) {
    if (payload?.contextOnly === true) {
      callHost('ui/update-model-context', { content: [{ type: 'text', text: JSON.stringify({ action, ...(payload || {}) }), _meta: { 'com.google.antigravity/ui': { label: payload?.label || String(action) } } }] }, (err) => showToast(`附加上下文失败：${err?.message || '宿主拒绝'}`));
      return;
    }
    callHost('ui/message', { role: 'user', content: [{ type: 'text', text: payload?.text || payload?.label || String(action) }] }, (err) => showToast(`发送失败：${err?.message || '宿主拒绝'}`));
  }
  function isFeatured(item) {
    return Boolean(item && (item.featured === true || Number(item.span) >= 2));
  }
  function markFeatured(node, item) {
    if (node && isFeatured(item)) node.className = (node.className || '') + ' is-featured';
    return node;
  }
  function actionButtons(actions) {
    const list = Array.isArray(actions) ? actions : [];
    const primaryIdx = list.findIndex((a) => a && a.primary);
    const lead = primaryIdx >= 0 ? primaryIdx : 0;
    return list.map((a, i) => el('button', {
      type: 'button',
      class: 'tcb-btn' + (i === lead ? ' is-primary' : ' is-quiet'),
      text: a.label,
      onclick: () => { emitAction(a.action || 'card_action', a); showToast(`已触发：${a.label}`); },
    }));
  }
  function syncTopbarState() {
    if (!topbarRefs) return;
    const style = html.getAttribute('data-style') || 'tcb';
    const theme = html.getAttribute('data-theme') || 'dark';
    topbarRefs.btnTcb.className = 'tcb-seg-btn' + (style === 'tcb' ? ' is-active' : '');
    topbarRefs.btnNative.className = 'tcb-seg-btn' + (style === 'native' ? ' is-active' : '');
    topbarRefs.btnTheme.textContent = theme === 'dark' ? '亮色' : '暗色';
    topbarRefs.btnDisplay.textContent = isCollapsed ? '展开' : '收起';
    topbarRefs.btnDisplay.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
  }
  function splitValueUnit(rawVal, explicitUnit) {
    const str = String(rawVal ?? '');
    if (explicitUnit) return { num: str, unit: String(explicitUnit) };
    const m = /^([¥$€£+\-]?[\d,]+(?:\.\d+)?)\s*(次|M|K|B|GB|MB|KB|ms|s|%|小时|天|个|条|份)?$/.exec(str.trim());
    return (m && m[2]) ? { num: m[1], unit: m[2] } : { num: str, unit: '' };
  }
  const deltaBadgeClass = (t) => t === 'up' ? 'is-ok' : (t === 'down' ? 'is-danger' : 'is-flat');
  function buildAreaSpark(values, colorVar, clsName, heightPx) {
    const arr = Array.isArray(values) && values.length >= 2 ? values.map(Number) : [1, 2, 1.5, 3];
    const min = Math.min(...arr), max = Math.max(...arr), span = max - min || 1;
    const w = 160, h = heightPx || 36, padY = 5, gradId = `tcb_sp_${++sparkSeq}`, color = colorVar || 'var(--accent)';
    const pts = arr.map((v, i) => ({ x: (i / (arr.length - 1)) * (w - 8) + 2, y: h - padY - ((v - min) / span) * (h - padY * 2) }));
    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const lastPt = pts[pts.length - 1];
    const areaD = `${lineD} L${lastPt.x.toFixed(1)},${h} L${pts[0].x.toFixed(1)},${h} Z`;
    const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none', class: clsName || 'tcb-kpi-spark' });
    const defs = svgEl('defs'), lg = svgEl('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' });
    lg.appendChild(svgEl('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': '0.34' }));
    lg.appendChild(svgEl('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': '0.02' }));
    defs.appendChild(lg); svg.appendChild(defs);
    svg.appendChild(svgEl('path', { d: areaD, fill: `url(#${gradId})` }));
    svg.appendChild(svgEl('path', { d: lineD, fill: 'none', stroke: color, 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    svg.appendChild(svgEl('circle', { cx: lastPt.x.toFixed(1), cy: lastPt.y.toFixed(1), r: '5', fill: color, 'fill-opacity': '0.28' }));
    svg.appendChild(svgEl('circle', { cx: lastPt.x.toFixed(1), cy: lastPt.y.toFixed(1), r: '2.6', fill: color }));
    return svg;
  }
  let nextReqId = 2;
  const pendingHostReqs = new Map();
  const postHost = (method, params) => { try { window.parent?.postMessage({ jsonrpc: '2.0', method, params }, '*'); } catch {} };
  const postHostRequest = (id, method, params) => { try { window.parent?.postMessage({ jsonrpc: '2.0', id, method, params }, '*'); } catch {} };
  const callHost = (method, params, onError) => {
    const id = nextReqId++;
    if (onError) pendingHostReqs.set(id, onError);
    postHostRequest(id, method, params);
    return id;
  };
  function switchTheme(nextTheme, triggerEl) {
    const normalized = nextTheme === 'light' ? 'light' : 'dark';
    const motion = html.getAttribute('data-motion') || 'full';
    const apply = () => { html.setAttribute('data-theme', normalized); syncTopbarState(); };
    if (activeVt && typeof activeVt.skipTransition === 'function') { try { activeVt.skipTransition(); } catch {} activeVt = null; }
    if (motion === 'off' || typeof document.startViewTransition !== 'function') { apply(); return; }
    let x = window.innerWidth / 2, y = window.innerHeight / 2;
    if (triggerEl && typeof triggerEl.getBoundingClientRect === 'function') { const r = triggerEl.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    const maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    html.setAttribute('data-theme-switching', 'true');
    const vt = document.startViewTransition(apply); activeVt = vt;
    vt.ready.then(() => {
      const anim = motion === 'subtle'
        ? html.animate({ opacity: [0.65, 1] }, { duration: 220, easing: 'cubic-bezier(0.22,1,0.36,1)', pseudoElement: '::view-transition-new(root)' })
        : html.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxR}px at ${x}px ${y}px)`] }, { duration: 340, easing: 'cubic-bezier(0.22,1,0.36,1)', pseudoElement: '::view-transition-new(root)' });
      return anim.finished;
    }).catch(() => {}).finally(() => { html.removeAttribute('data-theme-switching'); if (activeVt === vt) activeVt = null; });
  }
  function exportCurrentHtml() {
    const clone = document.documentElement.cloneNode(true);
    clone.removeAttribute('data-host');
    clone.removeAttribute('data-collapsed');
    clone.style?.removeProperty?.('--host-bg');
    const specNode = clone.querySelector('#tcbui-initial-spec');
    if (specNode) specNode.textContent = JSON.stringify(currentSpec);
    const blob = new Blob(['<!doctype html>\n' + clone.outerHTML], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `${(currentSpec.title || 'tcbui').replace(/[^\w\u4e00-\u9fa5-]+/g, '-').slice(0, 32) || 'tcbui'}.html`;
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); showToast('已导出单文件离线 HTML');
  }
  function renderHero(b) {
    const stats = Array.isArray(b.stats) && b.stats.length ? el('div', { class: 'tcb-hero-stats' }, ...b.stats.map((s) => el('div', { class: 'tcb-hero-stat' }, el('span', { text: s.label }), el('span', { text: s.value })))) : null;
    const tags = Array.isArray(b.tags) && b.tags.length ? el('div', { class: 'tcb-chips', style: 'margin-top:8px' }, ...b.tags.map((t) => el('span', { class: 'tcb-badge', text: t }))) : null;
    const valRow = b.value != null ? el('div', { class: 'tcb-hero-val-row' }, el('div', { class: 'tcb-hero-val', text: b.value }), b.delta ? el('span', { class: `tcb-badge ${deltaBadgeClass(b.trend)}`, text: b.delta }) : null) : null;
    const spark = Array.isArray(b.spark) && b.spark.length >= 2 ? buildAreaSpark(b.spark, 'var(--accent)', 'tcb-hero-spark', 58) : null;
    const avatar = createSafeImage(b.avatar, b.title, 'tcb-avatar');
    const heroImg = createSafeImage(b.image, b.title, 'tcb-media-img');
    const titleLine = el('div', { style: 'display:flex;align-items:center;gap:10px' }, avatar, el('div', null, el('h2', { class: 'tcb-card-title', style: 'font-size:16.5px', text: (b.icon ? b.icon + ' ' : '') + (b.title || '') }), b.subtitle ? appendRichText(el('div', { class: 'tcb-subtitle', style: 'margin-top:2px' }), b.subtitle) : null));
    const heroActions = Array.isArray(b.actions) && b.actions.length ? el('div', { class: 'tcb-alert-actions', style: 'margin-top:10px' }, ...actionButtons(b.actions)) : null;
    return el('section', { class: 'tcb-card tcb-hero-card' }, heroImg ? el('div', { style: 'margin-bottom:10px' }, heroImg) : null, el('div', { class: 'tcb-hero' }, el('div', null, titleLine, valRow, tags, stats, heroActions), spark || (b.meta ? el('div', { class: 'tcb-subtitle', text: b.meta }) : null)));
  }
  function renderKpi(b) {
    const items = Array.isArray(b.items) ? b.items : [];
    return el('section', { class: 'tcb-card' }, b.title ? el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title })) : null,
      el('div', { class: 'tcb-kpi-grid' }, ...items.map((it) => {
        const parts = splitValueUnit(it.value, it.unit);
        const colorVar = it.trend === 'down' ? 'var(--danger)' : (it.trend === 'up' ? 'var(--ok)' : 'var(--accent)');
        const hasSpark = Array.isArray(it.spark) && it.spark.length >= 2;
        return el('div', { class: 'tcb-kpi', style: hasSpark ? null : 'padding-bottom:12px' }, el('div', { class: 'tcb-kpi-label', text: it.label }),
          el('div', { class: 'tcb-kpi-main' }, el('span', { class: 'tcb-kpi-val', text: parts.num }), parts.unit ? el('span', { class: 'tcb-kpi-unit', text: parts.unit }) : null),
          it.delta ? el('div', null, el('span', { class: `tcb-badge ${deltaBadgeClass(it.trend)}`, text: it.delta })) : null,
          hasSpark ? buildAreaSpark(it.spark, colorVar, 'tcb-kpi-spark', 34) : null);
      })));
  }
  function renderCarousel(b) {
    const items = Array.isArray(b.items) ? b.items : [];
    if (!items.length) {
      return el('section', { class: 'tcb-card' }, b.title ? el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title })) : null, el('div', { class: 'tcb-empty', text: '暂无可展示卡片' }));
    }
    const track = el('div', { class: 'tcb-carousel-track' }, ...items.map((it) => {
      const facts = Array.isArray(it.facts) && it.facts.length ? it.facts : [...(it.price ? [{ label: '参考价格', value: it.price }] : []), ...(Array.isArray(it.meta) ? it.meta.map((m, i) => ({ label: `要点 ${i + 1}`, value: m })) : [])];
      const topLeft = [it.badge || '', it.rating != null ? `★ ${it.rating}` : ''].filter(Boolean).join(' · ');
      const coverImg = createSafeImage(it.image, it.title, 'tcb-media-img');
      return el('article', { class: 'tcb-carousel-item' },
        coverImg,
        topLeft ? el('div', { class: 'tcb-carousel-eyebrow' }, el('span', { text: topLeft })) : null,
        el('div', { style: 'font-weight:700;font-size:14.5px;line-height:1.25', text: it.title }),
        facts.length ? el('div', { class: 'tcb-carousel-facts' }, ...facts.map((f) => el('div', { class: 'tcb-fact-row' }, el('span', { text: f.label }), el('span', { text: f.value })))) : null,
        it.subtitle ? appendRichText(el('div', { class: 'tcb-subtitle' }), it.subtitle) : null,
        it.cta ? el('button', { type: 'button', class: 'tcb-btn is-primary', style: 'margin-top:auto', text: it.cta, onclick: () => { callHost('ui/message', { role: 'user', content: [{ type: 'text', text: `选择：${it.title}` }] }, (err) => showToast(`发送失败：${err?.message || '宿主拒绝'}`)); showToast(`已选择：${it.title}`); } }) : null);
    }));
    return el('section', { class: 'tcb-card' },
      el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title || '精选推荐' }),
        el('div', { style: 'display:flex;gap:6px' },
          el('button', { type: 'button', class: 'tcb-circle-nav', 'aria-label': '上一页', text: '←', onclick: () => track.scrollBy({ left: -260, behavior: 'smooth' }) }),
          el('button', { type: 'button', class: 'tcb-circle-nav', 'aria-label': '下一页', text: '→', onclick: () => track.scrollBy({ left: 260, behavior: 'smooth' }) }))),
      el('div', { class: 'tcb-carousel-outer' }, track));
  }
  function renderComparison(b) {
    const items = Array.isArray(b.items) ? b.items : [];
    return el('section', { class: 'tcb-card' }, b.title ? el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title })) : null,
      el('div', { class: 'tcb-comp-grid' }, ...items.map((it, idx) => {
        const accent = it.accent || ACCENT_CYCLE[idx % ACCENT_CYCLE.length];
        return el('div', { class: 'tcb-comp-col' + (it.recommended ? ' is-rec' : '') },
          it.eyebrow ? el('span', { class: 'tcb-eyebrow', text: it.eyebrow }) : null,
          el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:6px' }, el('h4', { class: `tcb-accent-title tcb-accent-${accent}`, text: it.name || it.title }), (it.badge || it.recommended) ? el('span', { class: 'tcb-badge' + (it.recommended ? ' is-ok' : ''), text: it.badge || '推荐' }) : null),
          it.price ? el('div', { class: 'tcb-comp-price', text: it.price }) : null,
          it.summary ? appendRichText(el('div', { class: 'tcb-subtitle' }), it.summary) : null,
          el('ul', { class: 'tcb-comp-list' }, ...(Array.isArray(it.features) ? it.features.map((f) => appendRichText(el('li'), f)) : [])),
          it.cta ? el('button', { type: 'button', class: 'tcb-btn' + (it.recommended ? ' is-primary' : ''), style: 'margin-top:auto', text: it.cta, onclick: () => { callHost('ui/message', { role: 'user', content: [{ type: 'text', text: `选择方案：${it.name || it.title}` }] }, (err) => showToast(`发送失败：${err?.message || '宿主拒绝'}`)); showToast(`已选方案：${it.name || it.title}`); } }) : null);
      })));
  }
  function renderCards(b) {
    const items = Array.isArray(b.items) ? b.items : []; const isList = b.type === 'list' || b.layout === 'list';
    if (!items.length) {
      return el('section', { class: 'tcb-card' }, b.title ? el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title })) : null, el('div', { class: 'tcb-empty', text: '暂无条目' }));
    }
    return el('section', { class: 'tcb-card' }, b.title ? el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title })) : null,
      el('div', { class: isList ? 'tcb-list' : 'tcb-bento' }, ...items.map((it, idx) => {
        const accent = it.accent || ACCENT_CYCLE[idx % ACCENT_CYCLE.length];
        const avatar = createSafeImage(it.avatar, it.title, 'tcb-avatar');
        const cover = createSafeImage(it.image, it.title, 'tcb-media-img');
        const descText = it.desc ?? it.body ?? it.summary ?? '';
        return markFeatured(el('div', { class: 'tcb-subcard' }, cover, it.eyebrow ? el('span', { class: 'tcb-eyebrow', text: it.eyebrow }) : null,
          el('div', { style: 'display:flex;justify-content:space-between;gap:8px;align-items:center' },
            el('div', { style: 'display:flex;align-items:center;gap:8px;min-width:0' }, avatar, el('h4', { class: `tcb-accent-title tcb-accent-${accent}`, style: 'font-size:14.5px', text: it.title || String(it) })),
            it.badge ? el('span', { class: 'tcb-badge', text: it.badge }) : null),
          descText ? appendRichText(el('div', { class: 'tcb-subtitle' }), descText) : null,
          it.meta ? el('div', { class: 'tcb-subtitle tcb-num', text: it.meta }) : null), it);
      })));
  }
  function renderChart(b) {
    const data = Array.isArray(b.data) ? b.data : [], kind = b.kind || 'bar';
    const colors = ['#60a5fa', '#57B87A', '#fb923c', '#ff859d', '#818cf8', '#22d3ee'];
    const tip = el('div', { class: 'tcb-chart-tip' }), box = el('div', { class: 'tcb-chart-box' });
    const showTip = (text, ev) => { const r = box.getBoundingClientRect(); tip.textContent = text; tip.style.left = Math.min(r.width - 110, Math.max(4, ev.clientX - r.left + 8)) + 'px'; tip.style.top = Math.max(4, ev.clientY - r.top - 28) + 'px'; tip.classList.add('is-show'); };
    const hideTip = () => tip.classList.remove('is-show');
    const w = 520, h = 180, svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, class: 'tcb-chart-svg' }), maxV = Math.max(1, ...data.map((d) => Number(d.value) || 0));
    if (kind === 'donut') {
      const total = data.reduce((s, d) => s + Math.max(0, Number(d.value) || 0), 0) || 1, cx = 110, cy = 90, r = 60, circ = 2 * Math.PI * r; let offset = 0;
      data.forEach((d, i) => {
        const val = Math.max(0, Number(d.value) || 0), seg = (val / total) * circ;
        const c = svgEl('circle', { cx, cy, r, fill: 'none', stroke: d.color || colors[i % colors.length], 'stroke-width': 22, 'stroke-dasharray': `${seg} ${circ}`, 'stroke-dashoffset': -offset, transform: `rotate(-90 ${cx} ${cy})` });
        c.addEventListener('mousemove', (ev) => showTip(`${d.label}: ${val} (${((val / total) * 100).toFixed(1)}%)`, ev)); c.addEventListener('mouseleave', hideTip); svg.appendChild(c); offset += seg;
        const ly = 36 + i * 22; svg.appendChild(svgEl('rect', { x: 215, y: ly - 9, width: 10, height: 10, rx: 3, fill: d.color || colors[i % colors.length] }));
        const t = svgEl('text', { x: 232, y: ly, fill: 'var(--text)', 'font-size': 12 }); t.textContent = `${d.label} · ${val}`; svg.appendChild(t);
      });
    } else if (kind === 'line') {
      const padL = 36, padR = 20, padT = 18, padB = 30, iw = w - padL - padR, ih = h - padT - padB;
      const pts = data.map((d, i) => ({ x: padL + (data.length > 1 ? (i / (data.length - 1)) * iw : iw / 2), y: padT + ih - ((Number(d.value) || 0) / maxV) * ih, d }));
      svg.appendChild(svgEl('path', { d: pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2.5, class: 'tcb-line-path', style: `--len:${w * 1.5}` }));
      pts.forEach((p) => { const dot = svgEl('circle', { cx: p.x, cy: p.y, r: 4.5, fill: 'var(--accent)' }); dot.addEventListener('mousemove', (ev) => showTip(`${p.d.label}: ${p.d.value}`, ev)); dot.addEventListener('mouseleave', hideTip); svg.appendChild(dot); const t = svgEl('text', { x: p.x, y: h - 10, 'text-anchor': 'middle', fill: 'var(--muted)', 'font-size': 11 }); t.textContent = p.d.label; svg.appendChild(t); });
    } else {
      const padL = 24, padR = 20, padT = 18, padB = 30, iw = w - padL - padR, ih = h - padT - padB, bw = Math.max(18, iw / Math.max(1, data.length) * 0.62), step = iw / Math.max(1, data.length);
      data.forEach((d, i) => { const val = Math.max(0, Number(d.value) || 0), bh = (val / maxV) * ih, x = padL + i * step + (step - bw) / 2, y = padT + ih - bh; const rect = svgEl('rect', { x, y, width: bw, height: Math.max(2, bh), rx: 6, fill: d.color || colors[i % colors.length] }); rect.addEventListener('mousemove', (ev) => showTip(`${d.label}: ${val}`, ev)); rect.addEventListener('mouseleave', hideTip); svg.appendChild(rect); const t = svgEl('text', { x: x + bw / 2, y: h - 10, 'text-anchor': 'middle', fill: 'var(--muted)', 'font-size': 11 }); t.textContent = d.label; svg.appendChild(t); });
    }
    box.append(svg, tip);
    return el('section', { class: 'tcb-card' }, b.title ? el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title })) : null, box);
  }
  function renderTable(b) {
    const rawCols = Array.isArray(b.columns) ? b.columns : [];
    const cols = rawCols.map((c) => (c && typeof c === 'object') ? String(c.label ?? c.key ?? '') : String(c ?? ''));
    const colKeys = rawCols.map((c) => (c && typeof c === 'object' && c.key != null) ? String(c.key) : null);
    const hasKeys = colKeys.some(Boolean);
    const rawRows = (Array.isArray(b.rows) ? b.rows : []).map((r) => {
      if (Array.isArray(r)) return r;
      if (r && typeof r === 'object') {
        const vals = Object.values(r);
        return hasKeys ? colKeys.map((k, idx) => (k != null ? (r[k] ?? '') : (vals[idx] ?? ''))) : vals;
      }
      return [String(r ?? '')];
    });
    let query = '', sortCol = -1, sortAsc = true; const tbody = el('tbody');
    const drawRows = () => {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      let rows = rawRows.filter((r) => !query || r.some((c) => String(c ?? '').toLowerCase().includes(query)));
      if (sortCol >= 0) rows = [...rows].sort((a, z) => { const av = a[sortCol], zv = z[sortCol], an = Number(av), zn = Number(zv); const cmp = (!Number.isNaN(an) && !Number.isNaN(zn)) ? an - zn : String(av).localeCompare(String(zv)); return sortAsc ? cmp : -cmp; });
      if (!rows.length) {
        tbody.appendChild(el('tr', null, el('td', { colspan: String(Math.max(1, cols.length)), class: 'tcb-empty', text: query ? '未找到匹配记录' : '暂无数据' })));
        return;
      }
      rows.forEach((r) => tbody.appendChild(el('tr', null, ...r.map((cell, ci) => ci === b.statusCol ? el('td', null, el('span', { class: 'tcb-badge is-ok', text: String(cell ?? '') })) : appendRichText(el('td'), String(cell ?? ''))))));
    };
    const thead = el('thead', null, el('tr', null, ...cols.map((c, ci) => el('th', { text: c, onclick: () => { if (sortCol === ci) sortAsc = !sortAsc; else { sortCol = ci; sortAsc = true; } drawRows(); } }))));
    drawRows();
    const searchInput = b.searchable !== false ? el('input', { class: 'tcb-input', placeholder: '搜索过滤…', style: 'max-width:190px', oninput: (ev) => { query = String(ev.target.value || '').trim().toLowerCase(); drawRows(); } }) : null;
    return el('section', { class: 'tcb-card' }, el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title || '数据表' }), searchInput), el('div', { class: 'tcb-table-wrap' }, el('table', { class: 'tcb-table' }, thead, tbody)));
  }
  function renderForm(b) {
    const fields = Array.isArray(b.fields) ? b.fields : [], values = {}, grid = el('div', { class: 'tcb-form-grid' });
    fields.forEach((f) => {
      const opts = Array.isArray(f.options) ? f.options.map(normalizeOpt) : [];
      values[f.id] = f.value ?? (f.kind === 'checkbox' || f.kind === 'toggle' ? (opts.length ? [] : false) : (f.kind === 'tags' ? [] : ''));
      let input;
      if ((f.kind === 'select' || f.kind === 'radio') && (f.visual === true || (f.visual !== false && opts.length > 0 && opts.length <= 5))) {
        const seg = el('div', { class: 'tcb-segmented', role: 'group', 'aria-label': f.label || f.id });
        const drawSeg = () => {
          while (seg.firstChild) seg.removeChild(seg.firstChild);
          opts.forEach((o) => {
            const on = String(values[f.id]) === o.value;
            seg.appendChild(el('button', { type: 'button', class: 'tcb-segment-option' + (on ? ' is-active' : ''), 'aria-pressed': on ? 'true' : 'false', text: o.label, onclick: () => { values[f.id] = o.value; drawSeg(); } }));
          });
        };
        drawSeg(); input = seg;
      } else if (f.kind === 'select') {
        input = el('select', { class: 'tcb-input', onchange: (e) => { values[f.id] = e.target.value; } },
          ...opts.map((o) => el('option', { value: o.value, text: o.label, selected: o.value === String(values[f.id]) })));
      } else if (f.kind === 'radio') {
        input = el('div', { class: 'tcb-radio-row' }, ...opts.map((o) =>
          el('label', { class: 'tcb-radio-opt' },
            el('input', { type: 'radio', name: f.id, value: o.value, checked: o.value === String(values[f.id]), onchange: () => { values[f.id] = o.value; } }),
            el('span', { text: o.label }))));
      } else if (f.kind === 'checkbox' && opts.length) {
        const picked = new Set(Array.isArray(values[f.id]) ? values[f.id].map(String) : []);
        values[f.id] = [...picked];
        input = el('div', { class: 'tcb-radio-row' }, ...opts.map((o) =>
          el('label', { class: 'tcb-radio-opt' },
            el('input', { type: 'checkbox', value: o.value, checked: picked.has(o.value), onchange: (e) => { if (e.target.checked) picked.add(o.value); else picked.delete(o.value); values[f.id] = [...picked]; } }),
            el('span', { text: o.label }))));
      } else if (f.kind === 'checkbox' || f.kind === 'toggle') {
        input = el('input', { type: 'checkbox', checked: Boolean(f.value), onchange: (e) => { values[f.id] = e.target.checked; } });
      } else if (f.kind === 'textarea') {
        input = el('textarea', { class: 'tcb-input tcb-textarea', placeholder: f.placeholder || '', text: String(f.value || ''), oninput: (e) => { values[f.id] = e.target.value; } });
      } else if (f.kind === 'number') {
        input = el('input', { class: 'tcb-input tcb-num', type: 'number', min: f.min, max: f.max, step: f.step, value: f.value ?? '', placeholder: f.placeholder || '', oninput: (e) => { values[f.id] = e.target.value === '' ? '' : Number(e.target.value); } });
      } else if (f.kind === 'date') {
        input = el('input', { class: 'tcb-input tcb-num', type: 'date', value: f.value || '', onchange: (e) => { values[f.id] = e.target.value; } });
      } else if (f.kind === 'tags') {
        const tags = Array.isArray(f.value) ? f.value.map(String) : [];
        values[f.id] = tags;
        const box = el('div', { class: 'tcb-tags-box' });
        const ti = el('input', { class: 'tcb-tags-input', type: 'text', placeholder: f.placeholder || '回车添加标签…' });
        const drawTags = () => {
          while (box.firstChild) box.removeChild(box.firstChild);
          tags.forEach((tg, i) => box.appendChild(el('span', { class: 'tcb-tag-chip' }, el('span', { text: tg }), el('button', { type: 'button', text: '×', onclick: () => { tags.splice(i, 1); drawTags(); } }))));
          box.appendChild(ti);
        };
        ti.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const v = String(ti.value || '').trim();
            if (v && !tags.includes(v)) { tags.push(v); ti.value = ''; drawTags(); }
          }
        });
        drawTags();
        input = box;
      } else if (f.kind === 'range') {
        const lbl = el('span', { class: 'tcb-num', text: String(f.value ?? f.min ?? 0) });
        input = el('div', { style: 'display:flex;align-items:center;gap:8px' }, el('input', { type: 'range', min: f.min ?? 0, max: f.max ?? 100, step: f.step ?? 1, value: f.value ?? f.min ?? 0, oninput: (e) => { values[f.id] = Number(e.target.value); lbl.textContent = e.target.value; } }), lbl);
      } else {
        input = el('input', { class: 'tcb-input', type: 'text', value: f.value || '', placeholder: f.placeholder || '', oninput: (e) => { values[f.id] = e.target.value; } });
      }
      grid.appendChild(el('div', { class: 'tcb-field', style: f.kind === 'textarea' || f.kind === 'tags' ? 'grid-column:1 / -1' : null }, el('label', { text: f.label || f.id }), input));
    });
    const out = el('pre', { class: 'tcb-subtitle tcb-num', style: 'display:none;margin:10px 0 0;padding:8px;border-radius:8px;background:var(--input-bg);overflow:auto' });
    return el('section', { class: 'tcb-card' }, b.title ? el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title })) : null, grid,
      el('div', { style: 'margin-top:10px;display:flex;gap:8px' }, el('button', { type: 'button', class: 'tcb-btn is-primary', text: b.submitLabel || '提交并复制结果', onclick: () => { const json = JSON.stringify(values, null, 2); out.textContent = json; out.style.display = 'block'; navigator.clipboard?.writeText(json).catch(() => {}); callHost('ui/update-model-context', { content: [{ type: 'text', text: json, _meta: { 'com.google.antigravity/ui': { label: b.title || '表单结果' } } }] }, (err) => showToast(`附加上下文失败：${err?.message || '宿主拒绝'}`)); showToast('已附加上下文并复制 JSON'); reportSize(true); } })), out);
  }
  function renderAlert(b) {
    const rawTone = b.tone ?? b.level;
    const tone = ['info', 'ok', 'warn', 'danger'].includes(rawTone) ? rawTone : 'info';
    const bodyText = b.message ?? b.desc ?? b.text ?? '';
    const actions = Array.isArray(b.actions) && b.actions.length
      ? el('div', { class: 'tcb-alert-actions' }, ...actionButtons(b.actions))
      : null;
    return el('section', { class: `tcb-card tcb-alert is-${tone}` },
      el('div', { class: 'tcb-card-head', style: 'margin-bottom:0' }, el('h3', { class: 'tcb-card-title', text: b.title || '提示' }), tone !== 'info' ? el('span', { class: `tcb-badge is-${tone}`, text: tone.toUpperCase() }) : null),
      bodyText ? appendRichText(el('div', { style: 'font-size:12.5px;color:var(--muted)' }), bodyText) : null,
      actions);
  }
  function renderGrid(b) {
    const cols = Number(b.columns) === 3 ? 3 : 2;
    const children = Array.isArray(b.blocks) ? b.blocks : (Array.isArray(b.items) ? b.items : []);
    return el('div', { class: 'tcb-grid' + (cols === 3 ? ' is-cols-3' : '') }, ...children.map((child) => markFeatured(renderBlock(child), child)).filter(Boolean));
  }
  function renderTabs(b) {
    const tabs = Array.isArray(b.tabs) ? b.tabs : [];
    if (!tabs.length) return el('section', { class: 'tcb-card' }, el('div', { class: 'tcb-empty', text: '暂无标签页' }));
    let activeIdx = Math.max(0, tabs.findIndex((t, i) => (t.id || String(i)) === b.activeId));
    const pill = el('span', { class: 'tcb-tabs-pill' });
    const btns = [];
    const panels = [];
    const bar = el('div', { class: 'tcb-tabs-bar', role: 'tablist' }, pill);
    const syncPill = () => {
      const btn = btns[activeIdx];
      if (!btn || typeof btn.offsetLeft !== 'number') return;
      pill.style.width = `${btn.offsetWidth || 64}px`;
      pill.style.transform = `translate3d(${Math.max(0, btn.offsetLeft - 3)}px,0,0)`;
    };
    const activate = (idx) => {
      activeIdx = idx;
      btns.forEach((btn, i) => { btn.className = 'tcb-tab-btn' + (i === idx ? ' is-active' : ''); btn.setAttribute('aria-selected', i === idx ? 'true' : 'false'); });
      panels.forEach((p, i) => { p.hidden = i !== idx; });
      syncPill();
      reportSize(true);
    };
    tabs.forEach((t, i) => {
      const btn = el('button', { type: 'button', role: 'tab', class: 'tcb-tab-btn' + (i === activeIdx ? ' is-active' : ''), 'aria-selected': i === activeIdx ? 'true' : 'false', onclick: () => activate(i) },
        el('span', { text: t.label || `Tab ${i + 1}` }),
        t.badge ? el('span', { class: 'tcb-badge', text: t.badge }) : null);
      btns.push(btn); bar.appendChild(btn);
      const panel = el('div', { class: 'tcb-tab-panel', role: 'tabpanel' }, ...(Array.isArray(t.blocks) ? t.blocks.map((cb) => renderBlock(cb)).filter(Boolean) : []));
      panel.hidden = i !== activeIdx;
      panels.push(panel);
    });
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(syncPill);
    return el('section', { class: 'tcb-card' }, b.title ? el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title })) : null, bar, ...panels);
  }
  function renderApproval(b) {
    const riskCls = b.risk === 'high' ? 'is-danger' : (b.risk === 'medium' ? 'is-warn' : 'is-ok');
    const stateBadge = el('span', { class: `tcb-badge ${riskCls}`, text: `风险：${b.risk || 'low'}` }), statusText = el('span', { class: 'tcb-subtitle', text: '等待确认' });
    const btnOk = el('button', { type: 'button', class: 'tcb-btn is-primary', text: b.approveLabel || '确认执行' }), btnNo = el('button', { type: 'button', class: 'tcb-btn is-quiet', text: b.rejectLabel || '拒绝' });
    btnOk.addEventListener('click', () => { stateBadge.className = 'tcb-badge is-ok'; stateBadge.textContent = '已批准'; statusText.textContent = '操作已确认'; btnOk.disabled = true; btnNo.disabled = true; callHost('ui/message', { role: 'user', content: [{ type: 'text', text: `已批准：${b.title}` }] }, (err) => showToast(`发送失败：${err?.message || '宿主拒绝'}`)); showToast('已批准操作'); });
    btnNo.addEventListener('click', () => { stateBadge.className = 'tcb-badge is-danger'; stateBadge.textContent = '已拒绝'; statusText.textContent = '已取消执行'; btnOk.disabled = true; btnNo.disabled = true; callHost('ui/message', { role: 'user', content: [{ type: 'text', text: `已拒绝：${b.title}` }] }, (err) => showToast(`发送失败：${err?.message || '宿主拒绝'}`)); showToast('已拒绝操作'); });
    return el('section', { class: 'tcb-card' }, el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title || '操作审批' }), stateBadge), appendRichText(el('div', { style: 'font-size:13px' }), b.summary || ''), Array.isArray(b.details) && b.details.length ? el('ul', { class: 'tcb-approval-details' }, ...b.details.map((d) => appendRichText(el('li'), d))) : null, el('div', { class: 'tcb-approval-actions' }, btnOk, btnNo, statusText));
  }
  function renderTimeline(b) {
    const steps = Array.isArray(b.steps) ? b.steps : [];
    const list = el('div', { class: 'tcb-timeline' }, ...steps.map((s, idx) => {
      const st = s.status === 'done' ? 'done' : (s.status === 'active' ? 'active' : 'pending');
      return el('div', { class: `tcb-step is-${st}` },
        el('div', { class: 'tcb-step-rail' }, el('span', { class: 'tcb-step-node', text: st === 'done' ? '✓' : String(idx + 1) }), el('span', { class: 'tcb-step-line' })),
        el('div', { class: 'tcb-step-body' }, el('div', { class: 'tcb-step-title', text: s.title + (s.time ? ` · ${s.time}` : '') }), s.desc ? appendRichText(el('div', { class: 'tcb-subtitle', style: 'margin-top:2px' }), s.desc) : null));
    }));
    let collapsed = false;
    const toggle = b.collapsible !== false ? el('button', { type: 'button', class: 'tcb-btn', text: '折叠', onclick: (e) => { collapsed = !collapsed; list.style.display = collapsed ? 'none' : 'flex'; e.target.textContent = collapsed ? '展开' : '折叠'; reportSize(true); } }) : null;
    return el('section', { class: 'tcb-card' }, el('div', { class: 'tcb-card-head' }, el('h3', { class: 'tcb-card-title', text: b.title || '执行步骤' }), toggle), list);
  }
  function renderBlock(b) {
    if (!b || typeof b !== 'object') return null;
    try {
      switch (b.type) {
        case 'hero': case 'weather': return renderHero(b);
        case 'kpi': case 'metrics': return renderKpi(b);
        case 'carousel': return renderCarousel(b);
        case 'comparison': return renderComparison(b);
        case 'chart': return renderChart(b);
        case 'table': return renderTable(b);
        case 'form': return renderForm(b);
        case 'approval': return renderApproval(b);
        case 'timeline': case 'thinking': return renderTimeline(b);
        case 'list': case 'cards': return renderCards(b);
        case 'tabs': return renderTabs(b);
        case 'grid': return renderGrid(b);
        case 'alert': case 'callout': return renderAlert(b);
        default: return renderCards({ title: b.type, items: [{ title: b.title || '未知组件', desc: JSON.stringify(b).slice(0, 120) }] });
      }
    } catch (err) {
      return renderAlert({ tone: 'danger', title: `区块渲染异常（${String(b?.type || 'unknown')}）`, message: String(err?.message || err) });
    }
  }
  function render() {
    try {
      while (app.firstChild) app.removeChild(app.firstChild);
      if (inHostFrame && !hasExplicitSpec) {
        topbarRefs = null;
        app.appendChild(el('div', { class: 'tcb-empty', style: 'padding:14px', text: '正在载入界面…' }));
        return;
      }
      const style = html.getAttribute('data-style') || 'tcb', theme = html.getAttribute('data-theme') || 'dark';
      html.setAttribute('data-collapsed', isCollapsed ? 'true' : 'false');
      const btnTcb = el('button', { type: 'button', class: 'tcb-seg-btn' + (style === 'tcb' ? ' is-active' : ''), text: 'TCB S2', onclick: () => { html.setAttribute('data-style', 'tcb'); syncTopbarState(); } });
      const btnNative = el('button', { type: 'button', class: 'tcb-seg-btn' + (style === 'native' ? ' is-active' : ''), text: 'Native', onclick: () => { html.setAttribute('data-style', 'native'); syncTopbarState(); } });
      const btnTheme = el('button', { type: 'button', class: 'tcb-btn', text: theme === 'dark' ? '亮色' : '暗色', onclick: (ev) => switchTheme((html.getAttribute('data-theme') || 'dark') === 'dark' ? 'light' : 'dark', ev.currentTarget) });
      const btnDisplay = el('button', { type: 'button', class: 'tcb-btn', 'aria-expanded': isCollapsed ? 'false' : 'true', text: isCollapsed ? '展开' : '收起', onclick: () => {
        isCollapsed = !isCollapsed;
        html.setAttribute('data-collapsed', isCollapsed ? 'true' : 'false');
        syncTopbarState();
        reportSize(true);
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => reportSize(true));
      } });
      topbarRefs = { btnTcb, btnNative, btnTheme, btnDisplay };
      app.appendChild(el('header', { class: 'tcb-topbar' },
        el('div', { class: 'tcb-brand' }, el('h1', { class: 'tcb-title', text: currentSpec.title || 'TCBUI' }), currentSpec.badge ? el('span', { class: 'tcb-badge', text: currentSpec.badge }) : null),
        el('div', { class: 'tcb-controls' },
          el('div', { class: 'tcb-seg', role: 'group', 'aria-label': '皮肤切换' }, btnTcb, btnNative),
          btnTheme,
          btnDisplay,
          el('button', { type: 'button', class: 'tcb-btn', text: '导出 HTML', onclick: exportCurrentHtml }))));
      const bodyWrap = el('div', { class: 'tcb-body' });
      if (currentSpec.subtitle) bodyWrap.appendChild(appendRichText(el('div', { class: 'tcb-subtitle', style: 'padding:0 4px' }), currentSpec.subtitle));
      (Array.isArray(currentSpec.blocks) ? currentSpec.blocks : []).forEach((b) => { const n = renderBlock(b); if (n) bodyWrap.appendChild(n); });
      if (Array.isArray(currentSpec.promptChips) && currentSpec.promptChips.length) {
        bodyWrap.appendChild(el('div', { class: 'tcb-chips', style: 'margin-top:4px' }, ...currentSpec.promptChips.map((chip) => el('button', { type: 'button', class: 'tcb-chip', text: chip, onclick: () => { navigator.clipboard?.writeText(chip).catch(() => {}); callHost('ui/message', { role: 'user', content: [{ type: 'text', text: chip }] }, (err) => showToast(`发送失败：${err?.message || '宿主拒绝'}`)); showToast(`已复制跟进建议：${chip}`); } }))));
      }
      app.appendChild(bodyWrap);
    } catch (err) {
      while (app.firstChild) app.removeChild(app.firstChild);
      app.appendChild(renderAlert({ tone: 'danger', title: '界面渲染异常', message: String(err?.message || err) }));
    } finally {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => reportSize(true));
      else reportSize(true);
    }
  }
  const INIT_REQ_ID = 1;
  window.addEventListener('message', (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.id === INIT_REQ_ID && msg.result) {
      postHost('ui/notifications/initialized', {});
      const hc = msg.result.hostContext;
      if (hc && (hc.theme === 'dark' || hc.theme === 'light')) html.setAttribute('data-theme', hc.theme);
      syncHostBg(hc);
      syncTopbarState(); return;
    }
    if (msg.id !== undefined && pendingHostReqs.has(msg.id)) {
      const cb = pendingHostReqs.get(msg.id);
      pendingHostReqs.delete(msg.id);
      if (msg.error) cb(msg.error);
      return;
    }
    if (msg.method === 'ping') { try { window.parent?.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*'); } catch {} return; }
    if (msg.method === 'ui/notifications/host-context-changed') {
      const p = msg.params || {};
      if (p.theme === 'dark' || p.theme === 'light') html.setAttribute('data-theme', p.theme);
      if (p.mood) html.setAttribute('data-mood', p.mood);
      if (p.style === 'tcb' || p.style === 'native') html.setAttribute('data-style', p.style);
      if (p.displayMode === 'inline' || p.displayMode === 'expanded') html.setAttribute('data-display', p.displayMode);
      syncHostBg(p);
      syncTopbarState(); return;
    }
    if (msg.method === 'ui/notifications/tool-input') {
      const args = msg.params?.arguments || {};
      if (args.spec) { currentSpec = args.spec; hasExplicitSpec = true; isCollapsed = false; html.setAttribute('data-collapsed', 'false'); if (args.style === 'tcb' || args.style === 'native') html.setAttribute('data-style', args.style); if (args.theme === 'dark' || args.theme === 'light') html.setAttribute('data-theme', args.theme); if (args.mood) html.setAttribute('data-mood', args.mood); render(); }
      return;
    }
    if (msg.method === 'ui/notifications/tool-result' && msg.params?.structuredContent?.spec) {
      const sc = msg.params.structuredContent; currentSpec = sc.spec; hasExplicitSpec = true; isCollapsed = false; html.setAttribute('data-collapsed', 'false');
      if (sc.style === 'tcb' || sc.style === 'native') html.setAttribute('data-style', sc.style);
      if (sc.theme === 'dark' || sc.theme === 'light') html.setAttribute('data-theme', sc.theme);
      if (sc.mood) html.setAttribute('data-mood', sc.mood);
      if (sc.displayMode === 'inline' || sc.displayMode === 'expanded') html.setAttribute('data-display', sc.displayMode);
      render();
    }
  });
  postHostRequest(INIT_REQ_ID, 'ui/initialize', { appInfo: { name: 'tcbui', version: '1.0.3' }, protocolVersion: '2026-01-26', appCapabilities: {} });
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => reportSize());
    ro.observe(app);
  }
  window.tcbuiRender = (spec, opts = {}) => { if (spec) { currentSpec = spec; hasExplicitSpec = true; isCollapsed = false; html.setAttribute('data-collapsed', 'false'); } if (opts.style) html.setAttribute('data-style', opts.style); if (opts.theme === 'dark' || opts.theme === 'light') html.setAttribute('data-theme', opts.theme); if (opts.mood) html.setAttribute('data-mood', opts.mood); if (opts.displayMode) html.setAttribute('data-display', opts.displayMode); render(); };
  render();
})();
