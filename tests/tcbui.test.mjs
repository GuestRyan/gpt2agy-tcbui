import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverPath = path.join(rootDir, 'dist', 'mcp-server.mjs');
const appHtmlPath = path.join(rootDir, 'dist', 'tcbui-app.html');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules' || e.name === 'tests' || e.name === '.mcp-trash') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
function createMcpClient() {
  const child = spawn(process.execPath, [serverPath], { stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = ''; const pending = new Map(); let nextId = 1;
  child.stdout.on('data', (d) => {
    buf += d.toString(); const lines = buf.split('\n'); buf = lines.pop() || '';
    for (const line of lines) { const t = line.trim(); if (!t) continue; const msg = JSON.parse(t); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } }
  });
  return {
    call(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timeout: ${method}`)), 8000);
        pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      });
    },
    close() { child.kill(); },
  };
}

test('zero legacy references in repository files', () => {
  const forbidden = /\b(dsh|deepseek|dsh2agy|gptui)\b/i;
  for (const file of walk(rootDir)) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), forbidden, `Found legacy reference in ${path.relative(rootDir, file)}`);
  }
});

test('dist/tcbui-app.html complies with TCB Style S2, dual skins, and 4 visual refinements', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  for (const m of ['data-style="tcb"','data-style="native"','#0b0f17','#f1f5fb','#212121','#f7f7f8','@property --mood-beam-x','@property --mood-orb-1','data-motion="full"','startViewTransition','data-theme-switching']) assert.ok(html.includes(m), `missing ${m}`);
  assert.ok(html.includes('linearGradient') && html.includes('tcb-hero-spark') && html.includes('tcb-kpi-spark'));
  assert.ok(html.includes('tcb-carousel-facts') && html.includes('tcb-fact-row') && html.includes('tcb-circle-nav'));
  assert.ok(html.includes('tcb-accent-indigo') && html.includes('tcb-accent-emerald') && html.includes('tcb-accent-amber') && html.includes('tcb-inline-code'));
  assert.ok(html.includes('tcb-step-rail') && html.includes('tcb-step-node') && html.includes('tcb-step-line'));
  assert.ok(!html.includes('innerHTML'));
  const css = /<style id="tcbui-styles">([\s\S]*?)<\/style>/.exec(html)[1];
  assert.doesNotMatch(css, /transition\s*:\s*all\b/i);
  assert.doesNotMatch(css, /scale\(\s*0\s*\)/i);
  assert.doesNotMatch(css, /ease-in\b/i);
  assert.doesNotMatch(css, /prefers-reduced-motion/i);
  assert.doesNotMatch(html, /prefers-reduced-motion/i);
});

test('SEP-1865 bidirectional postMessage handshake sequence', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  const js = /<script id="tcbui-runtime">([\s\S]*?)<\/script>/.exec(html)[1];
  assert.ok(js.indexOf("window.addEventListener('message'") < js.indexOf("'ui/initialize'"));
  for (const m of ['ui/notifications/initialized','ui/notifications/host-context-changed','ui/notifications/tool-input','ui/notifications/tool-result','ui/notifications/size-changed','ui/message','ui/update-model-context']) assert.ok(js.includes(m));
  const sent = []; let handler = null;
  const makeNode = (tag) => ({ tagName:tag, className:'', textContent:'', style:{}, children:[], attrs:{}, appendChild(c){this.children.push(c);return c;}, removeChild(c){const i=this.children.indexOf(c);if(i>=0)this.children.splice(i,1);}, setAttribute(k,v){this.attrs[k]=v;}, getAttribute(k){return this.attrs[k]??null;}, removeAttribute(k){delete this.attrs[k];}, addEventListener(){}, get firstChild(){return this.children[0]||null;}, getBoundingClientRect(){return{left:0,top:0,width:100,height:40};}, classList:{add(){},remove(){}} });
  const docEl = makeNode('html'); docEl.setAttribute('data-style','tcb'); docEl.setAttribute('data-theme','dark'); docEl.setAttribute('data-motion','full');
  const appNode = makeNode('main'), toastNode = makeNode('div'), specNode = makeNode('script'); specNode.textContent = 'null';
  const ctx = { document:{ documentElement:docEl, getElementById:(id)=>id==='tcbui-app'?appNode:id==='tcbui-toast'?toastNode:id==='tcbui-initial-spec'?specNode:null, createElement:makeNode, createElementNS:(_ns,t)=>makeNode(t), createTextNode:(t)=>({textContent:t}) }, window:{ innerWidth:1024, innerHeight:768, addEventListener:(ev,fn)=>{if(ev==='message')handler=fn;}, parent:{ postMessage:(m)=>sent.push(m) } }, navigator:{}, ResizeObserver:class{observe(){}}, setTimeout:()=>1, clearTimeout:()=>{} };
  ctx.window.document = ctx.document;
  vm.runInNewContext(js, ctx);
  assert.equal(sent[0].method, 'ui/initialize');
  handler({ data:{ jsonrpc:'2.0', id:sent[0].id, result:{ hostContext:{ theme:'light' } } } });
  assert.ok(sent.some((m) => m.method === 'ui/notifications/initialized'));
  assert.equal(docEl.getAttribute('data-theme'), 'light');
  handler({ data:{ jsonrpc:'2.0', id:99, method:'ping' } });
  assert.ok(sent.some((m) => m.id === 99 && m.result));

  // Bug 1: host-context-changed must NOT clear/rebuild #tcbui-app child nodes
  const initialFirstChild = appNode.children[0];
  handler({ data:{ jsonrpc:'2.0', method:'ui/notifications/host-context-changed', params:{ theme:'dark', style:'native', displayMode:'expanded' } } });
  assert.equal(appNode.children[0], initialFirstChild, 'host-context-changed must preserve existing DOM');
  assert.equal(docEl.getAttribute('data-theme'), 'dark');
  assert.equal(docEl.getAttribute('data-style'), 'native');
  assert.equal(docEl.getAttribute('data-display'), 'expanded');
});

test('v1.0.1 enhancements: KPI no fake spark, tabs/grid/alert/form, safe image filter, bold rich text', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  assert.ok(!html.includes('[1, 2, 1.8, 3]'), 'kpi must not render fake sparkline when spark omitted');
  for (const marker of ['tcb-tabs-bar','tcb-tabs-pill','tcb-grid','tcb-alert','tcb-textarea','tcb-tags-box','tcb-media-img','tcb-avatar','tcb-empty','syncTopbarState']) {
    assert.ok(html.includes(marker), `missing v1.0.1 marker: ${marker}`);
  }
  const js = /<script id="tcbui-runtime">([\s\S]*?)<\/script>/.exec(html)[1];
  assert.ok(js.includes("el('strong'"), 'appendRichText must support safe **bold** via createElement');
  assert.ok(js.includes('data:image\\/(png|jpeg|webp|gif);base64,'), 'must enforce strict image URL allowlist');
  assert.ok(!js.includes('svg+xml'), 'must not allow svg+xml data URIs');
});

test('MCP stdio initialize, tools/list, resources/read, and all 4 tools work end-to-end', async () => {
  const client = createMcpClient();
  try {
    const init = await client.call('initialize', { protocolVersion:'2024-11-05', capabilities:{}, clientInfo:{ name:'test', version:'1.0' } });
    assert.equal(init.result.serverInfo.name, 'tcbui');
    assert.equal(init.result.serverInfo.version, '1.0.3');
    assert.deepEqual((await client.call('tools/list')).result.tools.map((t)=>t.name).sort(), ['export_tcbui_html','list_tcbui_templates','render_tcbui','validate_tcbui']);
    const readRes = await client.call('resources/read', { uri:'ui://tcbui/app' });
    assert.equal(readRes.result.contents[0].mimeType, 'text/html;profile=mcp-app');
    assert.equal(readRes.result.contents[0]._meta.ui.prefersBorder, false);
    const tpls = await client.call('tools/call', { name:'list_tcbui_templates', arguments:{} });
    assert.ok(tpls.result.structuredContent.types.includes('tabs'));
    assert.ok(tpls.result.structuredContent.types.includes('grid'));
    assert.ok(tpls.result.structuredContent.types.includes('alert'));
    assert.equal((await client.call('tools/call', { name:'validate_tcbui', arguments:{ spec:{ blocks:[{ type:'bad_type' }] } } })).result.isError, true);
    // Reject unsafe image URIs (svg+xml & javascript:)
    assert.equal((await client.call('tools/call', { name:'validate_tcbui', arguments:{ spec:{ blocks:[{ type:'hero', title:'x', image:'data:image/svg+xml;base64,PHN2Zz4=' }] } } })).result.isError, true);
    assert.equal((await client.call('tools/call', { name:'validate_tcbui', arguments:{ spec:{ blocks:[{ type:'cards', items:[{ title:'x', avatar:'javascript:alert(1)' }] }] } } })).result.isError, true);
    // Accept valid v1.0.1 blocks including tabs/grid/alert/extended form
    const spec = {
      title:'季度总览',
      blocks:[
        tpls.result.structuredContent.templates.hero,
        { type:'kpi', title:'无火花线', items:[{ label:'稳定性', value:'99.9%', trend:'up' }] },
        tpls.result.structuredContent.templates.tabs,
        tpls.result.structuredContent.templates.grid,
        tpls.result.structuredContent.templates.alert,
        { type:'form', title:'扩展表单', fields:[
          { id:'note', label:'备注', kind:'textarea', value:'hello' },
          { id:'env', label:'环境', kind:'select', value:'prod', options:[{ label:'生产', value:'prod' }, { label:'预发', value:'staging' }] },
          { id:'date', label:'日期', kind:'date', value:'2026-12-28' },
          { id:'tags', label:'标签', kind:'tags', value:['v1.0.1'] },
        ] },
      ],
    };
    const rendered = await client.call('tools/call', { name:'render_tcbui', arguments:{ spec } });
    assert.equal(rendered.result.structuredContent.style, 'tcb');
    assert.equal(rendered.result._meta.ui.prefersBorder, false);
    const outPath = path.join(os.tmpdir(), `tcbui-export-test-${Date.now()}.html`);
    const exported = await client.call('tools/call', { name:'export_tcbui_html', arguments:{ spec, style:'native', theme:'light', outputPath:outPath } });
    assert.equal(exported.result.structuredContent.ok, true);
    const outHtml = fs.readFileSync(outPath, 'utf8');
    assert.ok(outHtml.includes('季度总览') && outHtml.includes('data-style="native"'));
    fs.rmSync(outPath, { force:true });
  } finally { client.close(); }
});

test('rules/AGENTS.md stays compact (< 1.5 KB)', () => {
  assert.ok(fs.statSync(path.join(rootDir, 'rules', 'AGENTS.md')).size < 1536);
});

test('v1.0.2 de-AI-slop: asymmetric featured, single primary action, segmented picker', async () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  const css = /<style id="tcbui-styles">([\s\S]*?)<\/style>/.exec(html)[1];
  for (const m of ['is-featured','tcb-btn.is-quiet','tcb-segmented','tcb-segment-option','tcb-eyebrow:empty','tcb-badge:empty','border-left:1px solid var(--border)']) assert.ok(css.includes(m), `missing CSS ${m}`);
  const client = createMcpClient();
  try {
    const tpls = await client.call('tools/call', { name:'list_tcbui_templates', arguments:{} });
    const t = tpls.result.structuredContent.templates;
    assert.equal(t.cards.items[0].featured, true);
    assert.equal(t.form.fields[0].visual, true);
    assert.equal(t.alert.actions.filter((a) => a.primary).length, 1);
  } finally { client.close(); }
  const js = /<script id="tcbui-runtime">([\s\S]*?)<\/script>/.exec(html)[1];
  let handler = null;
  const makeNode = (tag) => ({ tagName:tag, className:'', textContent:'', style:{}, children:[], attrs:{}, appendChild(c){this.children.push(c);return c;}, removeChild(c){const i=this.children.indexOf(c);if(i>=0)this.children.splice(i,1);}, setAttribute(k,v){this.attrs[k]=v;}, getAttribute(k){return this.attrs[k]??null;}, removeAttribute(k){delete this.attrs[k];}, addEventListener(){}, get firstChild(){return this.children[0]||null;}, getBoundingClientRect(){return{left:0,top:0,width:100,height:40};}, classList:{add(){},remove(){}} });
  const docEl = makeNode('html'); docEl.setAttribute('data-style','tcb'); docEl.setAttribute('data-theme','dark'); docEl.setAttribute('data-motion','full');
  const appNode = makeNode('main'), toastNode = makeNode('div'), specNode = makeNode('script'); specNode.textContent = 'null';
  const ctx = { document:{ documentElement:docEl, getElementById:(id)=>id==='tcbui-app'?appNode:id==='tcbui-toast'?toastNode:id==='tcbui-initial-spec'?specNode:null, createElement:makeNode, createElementNS:(_ns,t)=>makeNode(t), createTextNode:(t)=>({textContent:t}) }, window:{ innerWidth:1024, innerHeight:768, addEventListener:(ev,fn)=>{if(ev==='message')handler=fn;}, parent:{ postMessage:()=>{} } }, navigator:{}, ResizeObserver:class{observe(){}}, setTimeout:()=>1, clearTimeout:()=>{} };
  ctx.window.document = ctx.document;
  vm.runInNewContext(js, ctx);
  const spec = {
    title:'v1.0.2 验证',
    blocks:[
      { type:'cards', title:'重点分层', layout:'bento', items:[{title:'重点',desc:'主卡',featured:true},{title:'常规',desc:'次卡'}] },
      { type:'alert', tone:'info', title:'信息提示', message:'无空徽标', actions:[{label:'确认',primary:true},{label:'稍后'}] },
      { type:'form', title:'分段', fields:[{id:'env',label:'环境',kind:'select',value:'staging',options:[{label:'预发',value:'staging'},{label:'生产',value:'prod'},{label:'灰度',value:'canary'}]}] },
    ],
  };
  handler({ data:{ jsonrpc:'2.0', method:'ui/notifications/tool-input', params:{ arguments:{ spec } } } });
  const all = [];
  const walkNodes = (n) => { all.push(n); for (const c of n.children || []) walkNodes(c); };
  walkNodes(appNode);
  const subcards = all.filter((n) => String(n.className).includes('tcb-subcard'));
  assert.equal(subcards.length, 2);
  assert.ok(subcards[0].className.includes('is-featured') && !subcards[1].className.includes('is-featured'));
  const seg = all.find((n) => String(n.className).includes('tcb-segmented'));
  assert.ok(seg, 'missing segmented picker');
  assert.equal(seg.children.filter((n) => String(n.className).includes('tcb-segment-option')).length, 3);
  assert.ok(seg.children[0].className.includes('is-active'));
  const alertActions = all.filter((n) => String(n.className).includes('tcb-alert-actions'));
  assert.ok(alertActions.length >= 1);
  const btns = alertActions[0].children;
  assert.equal(btns.filter((n) => String(n.className).includes('is-primary')).length, 1);
  assert.ok(btns[1].className.includes('is-quiet'));
  assert.equal(all.filter((n) => String(n.className).includes('tcb-badge')).length, 0, 'info alert must not render an empty tone badge');
});

test('SEP-1865 interactive requests carry unique numeric ids while notifications omit id', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  const js = /<script id="tcbui-runtime">([\s\S]*?)<\/script>/.exec(html)[1];
  const sent = [];
  let handler = null;
  let roCb = null;
  const makeNode = (tag) => {
    const node = {
      tagName: tag,
      className: '',
      textContent: '',
      style: {},
      children: [],
      attrs: {},
      listeners: {},
      appendChild(c) { this.children.push(c); return c; },
      removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k] ?? null; },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      click() { for (const fn of this.listeners.click || []) fn({ currentTarget: this, target: this }); },
      get firstChild() { return this.children[0] || null; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 40 }; },
      classList: { add() {}, remove() {} },
    };
    return node;
  };
  const docEl = makeNode('html'); docEl.setAttribute('data-style', 'tcb'); docEl.setAttribute('data-theme', 'dark'); docEl.setAttribute('data-motion', 'full');
  const appNode = makeNode('main'), toastNode = makeNode('div'), specNode = makeNode('script'); specNode.textContent = 'null';
  const ctx = {
    document: { documentElement: docEl, getElementById: (id) => id === 'tcbui-app' ? appNode : id === 'tcbui-toast' ? toastNode : id === 'tcbui-initial-spec' ? specNode : null, createElement: makeNode, createElementNS: (_ns, t) => makeNode(t), createTextNode: (t) => ({ textContent: t }) },
    window: { innerWidth: 1024, innerHeight: 768, addEventListener: (ev, fn) => { if (ev === 'message') handler = fn; }, parent: { postMessage: (m) => sent.push(m) } },
    navigator: {},
    ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  ctx.window.document = ctx.document;
  vm.runInNewContext(js, ctx);
  handler({ data: { jsonrpc: '2.0', id: sent[0].id, result: { hostContext: { theme: 'dark' } } } });
  if (roCb) roCb();
  const spec = {
    title: '协议 ID 回归',
    blocks: [
      { type: 'alert', tone: 'info', title: '操作', message: '点主按钮', actions: [{ label: '触发消息', primary: true, action: 'ping_msg', text: '测试消息' }] },
      { type: 'approval', title: '审批项', risk: 'low', summary: '测试审批', approveLabel: '同意执行', rejectLabel: '取消' },
      { type: 'form', title: '参数配置', fields: [{ id: 'env', label: '环境', kind: 'text', value: 'prod' }], submitLabel: '提交配置' },
    ],
    promptChips: ['继续检查'],
  };
  handler({ data: { jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: { spec } } } });
  const all = [];
  const walkNodes = (n) => { all.push(n); for (const c of n.children || []) walkNodes(c); };
  walkNodes(appNode);
  const byText = (txt) => all.find((n) => n.tagName === 'button' && n.textContent === txt);
  byText('触发消息').click();
  byText('同意执行').click();
  byText('提交配置').click();
  byText('继续检查').click();
  const reqs = sent.filter((m) => m.method === 'ui/message' || m.method === 'ui/update-model-context');
  assert.equal(reqs.filter((m) => m.method === 'ui/message').length, 3);
  const ctxReqs = reqs.filter((m) => m.method === 'ui/update-model-context');
  assert.equal(ctxReqs.length, 1);
  assert.equal(ctxReqs[0].params.content[0]._meta['com.google.antigravity/ui'].label, '参数配置');
  const ids = reqs.map((m) => m.id);
  for (const id of ids) assert.ok(typeof id === 'number' && id >= 2, `invalid request id: ${id}`);
  assert.equal(new Set(ids).size, ids.length, 'request ids must be unique');
  const notifs = sent.filter((m) => m.method === 'ui/notifications/initialized' || m.method === 'ui/notifications/size-changed');
  assert.ok(notifs.length >= 2);
  for (const n of notifs) assert.equal(n.id, undefined, `notification ${n.method} must omit id`);
});

test('inline height auto-shrinks from #tcbui-app content and omits DEFAULT_SPEC pre-inflation in host iframe', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  const css = /<style id="tcbui-styles">([\s\S]*?)<\/style>/.exec(html)[1];
  assert.ok(!css.includes('html, body { margin:0; min-height:100%'), 'html, body must not enforce min-height:100%');
  assert.ok(css.includes('height:auto; min-height:0;'), 'html, body must allow auto shrinking');
  const js = /<script id="tcbui-runtime">([\s\S]*?)<\/script>/.exec(html)[1];
  const sent = [];
  let handler = null;
  let roCb = null;
  let curH = 60;
  const makeNode = (tag) => ({
    tagName: tag,
    className: '',
    textContent: '',
    style: {},
    children: [],
    attrs: {},
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener() {},
    get firstChild() { return this.children[0] || null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: curH }; },
    classList: { add() {}, remove() {} },
  });
  const docEl = makeNode('html');
  docEl.setAttribute('data-style', 'tcb');
  docEl.setAttribute('data-theme', 'dark');
  docEl.setAttribute('data-motion', 'full');
  docEl.scrollWidth = 640;
  docEl.scrollHeight = 800; // simulate inflated iframe viewport
  const appNode = makeNode('main');
  Object.defineProperty(appNode, 'scrollHeight', { get: () => curH });
  Object.defineProperty(appNode, 'scrollWidth', { get: () => 640 });
  const toastNode = makeNode('div');
  const specNode = makeNode('script');
  specNode.textContent = 'null';
  const ctx = {
    document: { documentElement: docEl, getElementById: (id) => id === 'tcbui-app' ? appNode : id === 'tcbui-toast' ? toastNode : id === 'tcbui-initial-spec' ? specNode : null, createElement: makeNode, createElementNS: (_ns, t) => makeNode(t), createTextNode: (t) => ({ textContent: t }) },
    window: { innerWidth: 640, innerHeight: 800, addEventListener: (ev, fn) => { if (ev === 'message') handler = fn; }, parent: { postMessage: (m) => sent.push(m) } },
    navigator: {},
    ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  ctx.window.document = ctx.document;
  vm.runInNewContext(js, ctx);
  const allInitial = [];
  const walk = (n, acc) => { acc.push(n); for (const c of n.children || []) walk(c, acc); };
  walk(appNode, allInitial);
  assert.ok(!allInitial.some((n) => String(n.className).includes('tcb-hero-card')), 'host iframe must not pre-render DEFAULT_SPEC');
  assert.ok(allInitial.some((n) => String(n.className).includes('tcb-empty')), 'host iframe should render lightweight placeholder initially');

  curH = 720;
  handler({ data: { jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { spec: { title: '高卡', blocks: [{ type: 'alert', title: '高', message: 'A' }] } } } } });
  let sizeEvents = sent.filter((m) => m.method === 'ui/notifications/size-changed');
  assert.equal(sizeEvents[sizeEvents.length - 1].params.height, 720);

  curH = 380; // shorter card while docEl.scrollHeight remains 800
  handler({ data: { jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { spec: { title: '矮卡', blocks: [{ type: 'alert', title: '矮', message: 'B' }] } } } } });
  if (roCb) roCb();
  sizeEvents = sent.filter((m) => m.method === 'ui/notifications/size-changed');
  assert.equal(sizeEvents[sizeEvents.length - 1].params.height, 380, 'height must shrink to #tcbui-app content height despite docEl.scrollHeight=800');
});

test('host iframe edge feathering sets data-host, syncs --host-bg and masks .tcb-aurora', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  const css = /<style id="tcbui-styles">([\s\S]*?)<\/style>/.exec(html)[1];
  for (const m of ['html[data-host="true"]', 'mask-composite:intersect', '-webkit-mask-composite:source-in', 'var(--host-bg, transparent)']) {
    assert.ok(css.includes(m), `missing feathering CSS marker: ${m}`);
  }
  const js = /<script id="tcbui-runtime">([\s\S]*?)<\/script>/.exec(html)[1];
  const sent = [];
  const cssVars = {};
  let handler = null;
  const makeNode = (tag) => ({
    tagName: tag,
    className: '',
    textContent: '',
    style: { setProperty(k, v) { cssVars[k] = v; }, removeProperty(k) { delete cssVars[k]; } },
    children: [],
    attrs: {},
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener() {},
    get firstChild() { return this.children[0] || null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 120 }; },
    classList: { add() {}, remove() {} },
  });
  const docEl = makeNode('html');
  docEl.setAttribute('data-style', 'tcb');
  docEl.setAttribute('data-theme', 'dark');
  docEl.setAttribute('data-motion', 'full');
  const appNode = makeNode('main'), toastNode = makeNode('div'), specNode = makeNode('script'); specNode.textContent = 'null';
  const ctx = {
    document: { documentElement: docEl, getElementById: (id) => id === 'tcbui-app' ? appNode : id === 'tcbui-toast' ? toastNode : id === 'tcbui-initial-spec' ? specNode : null, createElement: makeNode, createElementNS: (_ns, t) => makeNode(t), createTextNode: (t) => ({ textContent: t }) },
    window: { innerWidth: 640, innerHeight: 400, addEventListener: (ev, fn) => { if (ev === 'message') handler = fn; }, parent: { postMessage: (m) => sent.push(m) } },
    navigator: {},
    ResizeObserver: class { observe() {} },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  ctx.window.document = ctx.document;
  vm.runInNewContext(js, ctx);
  assert.equal(docEl.getAttribute('data-host'), 'true');
  handler({ data: { jsonrpc: '2.0', id: sent[0].id, result: { hostContext: { theme: 'dark', styles: { variables: { '--color-background-primary': '#0d0d0d' } } } } } });
  assert.equal(cssVars['--host-bg'], '#0d0d0d');
});

test('topbar collapse/expand button toggles data-collapsed, label and reports resized height', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  const css = /<style id="tcbui-styles">([\s\S]*?)<\/style>/.exec(html)[1];
  for (const m of ['.tcb-body', 'html[data-collapsed="true"] .tcb-body { display:none; }', 'html[data-collapsed="true"] .tcb-topbar { position:static; }']) {
    assert.ok(css.includes(m), `missing collapse CSS: ${m}`);
  }
  const js = /<script id="tcbui-runtime">([\s\S]*?)<\/script>/.exec(html)[1];
  const sent = [];
  let handler = null;
  let curH = 460;
  const makeNode = (tag) => ({
    tagName: tag,
    className: '',
    textContent: '',
    style: { setProperty() {}, removeProperty() {} },
    children: [],
    attrs: {},
    listeners: {},
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
    click() { for (const fn of this.listeners.click || []) fn({ currentTarget: this, target: this }); },
    get firstChild() { return this.children[0] || null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: curH }; },
    classList: { add() {}, remove() {} },
  });
  const docEl = makeNode('html');
  docEl.setAttribute('data-style', 'tcb');
  docEl.setAttribute('data-theme', 'dark');
  docEl.setAttribute('data-motion', 'full');
  const appNode = makeNode('main');
  Object.defineProperty(appNode, 'scrollHeight', { get: () => curH });
  Object.defineProperty(appNode, 'scrollWidth', { get: () => 640 });
  const toastNode = makeNode('div'), specNode = makeNode('script'); specNode.textContent = 'null';
  const ctx = {
    document: { documentElement: docEl, getElementById: (id) => id === 'tcbui-app' ? appNode : id === 'tcbui-toast' ? toastNode : id === 'tcbui-initial-spec' ? specNode : null, createElement: makeNode, createElementNS: (_ns, t) => makeNode(t), createTextNode: (t) => ({ textContent: t }) },
    window: { innerWidth: 640, innerHeight: 500, addEventListener: (ev, fn) => { if (ev === 'message') handler = fn; }, parent: { postMessage: (m) => sent.push(m) } },
    navigator: {},
    ResizeObserver: class { observe() {} },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  ctx.window.document = ctx.document;
  vm.runInNewContext(js, ctx);
  handler({ data: { jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { spec: { title: '折叠实测', blocks: [{ type: 'alert', title: '提示', message: '内容' }] } } } } });
  const all = [];
  const walk = (n) => { all.push(n); for (const c of n.children || []) walk(c); };
  walk(appNode);
  assert.ok(all.some((n) => String(n.className).includes('tcb-body')), 'missing .tcb-body wrapper');
  assert.equal(docEl.getAttribute('data-collapsed'), 'false');
  const btn = all.find((n) => n.tagName === 'button' && n.textContent === '收起');
  assert.ok(btn, 'default topbar button label must be 收起');

  curH = 76;
  btn.click();
  assert.equal(docEl.getAttribute('data-collapsed'), 'true');
  assert.equal(btn.textContent, '展开');
  assert.equal(btn.getAttribute('aria-expanded'), 'false');
  let sizeEvents = sent.filter((m) => m.method === 'ui/notifications/size-changed');
  assert.equal(sizeEvents[sizeEvents.length - 1].params.height, 76);

  curH = 460;
  btn.click();
  assert.equal(docEl.getAttribute('data-collapsed'), 'false');
  assert.equal(btn.textContent, '收起');
  assert.equal(btn.getAttribute('aria-expanded'), 'true');
  sizeEvents = sent.filter((m) => m.method === 'ui/notifications/size-changed');
  assert.equal(sizeEvents[sizeEvents.length - 1].params.height, 460);
});

test('inline code pills and bento/grid containers wrap long unbroken paths cleanly', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  const css = /<style id="tcbui-styles">([\s\S]*?)<\/style>/.exec(html)[1];
  const rule = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css);
    assert.ok(m, `missing CSS rule for ${selector}`);
    return m[1];
  };
  const inlineCode = rule('.tcb-inline-code');
  for (const prop of ['display:inline-block', 'max-width:100%', 'overflow-wrap:anywhere', 'word-break:break-word']) {
    assert.ok(inlineCode.includes(prop), `.tcb-inline-code missing ${prop}`);
  }
  for (const sel of ['.tcb-subcard', '.tcb-subtitle', '.tcb-step-body', '.tcb-comp-col']) {
    const body = rule(sel);
    assert.ok(body.includes('min-width:0'), `${sel} missing min-width:0`);
    assert.ok(body.includes('overflow-wrap:anywhere'), `${sel} missing overflow-wrap:anywhere`);
  }
  assert.ok(rule('.tcb-bento').includes('minmax(min(210px,100%),1fr)'), '.tcb-bento missing safe minmax');
});

test('server validate_tcbui and render_tcbui reject malformed table, cards body, and alert level/text with hints', async () => {
  const client = createMcpClient();
  try {
    const badTable = {
      title: '错误表格',
      blocks: [{ type: 'table', columns: [{ key: 'a', label: 'A' }], rows: [{ a: '1' }] }],
    };
    const vt = await client.call('tools/call', { name: 'validate_tcbui', arguments: { spec: badTable } });
    assert.equal(vt.result.isError, true);
    assert.ok(vt.result.structuredContent.errors.some((e) => e.includes('columns[0]')));
    assert.ok(vt.result.structuredContent.errors.some((e) => e.includes('rows[0]')));
    assert.ok(vt.result.structuredContent.hints.some((h) => h.includes('字符串数组')));
    assert.ok(vt.result.structuredContent.hints.some((h) => h.includes('二维数组')));

    const rt = await client.call('tools/call', { name: 'render_tcbui', arguments: { spec: badTable } });
    assert.equal(rt.result.isError, true);

    const badMisc = {
      title: '错误字段',
      blocks: [
        { type: 'cards', items: [{ title: '卡片', body: '错用 body' }] },
        { type: 'callout', level: 'ok', text: '错用 level/text' },
        { type: 'kpi', items: [{ label: '缺值' }] },
        { type: 'timeline', steps: [{ desc: '缺标题' }] },
        { type: 'chart', data: [{ label: 'Q1', value: 'bad' }] },
        { type: 'form', fields: [{ label: '缺 id' }] },
      ],
    };
    const vmRes = await client.call('tools/call', { name: 'validate_tcbui', arguments: { spec: badMisc } });
    assert.equal(vmRes.result.isError, true);
    const errs = vmRes.result.structuredContent.errors.join(' | ');
    for (const kw of ['body', 'level', 'text', 'label 与 value', 'title', '数值 value', '非空字符串 id']) {
      assert.ok(errs.includes(kw), `missing error keyword ${kw}: ${errs}`);
    }
  } finally { client.close(); }
});

test('client runtime normalizes malformed table/cards/alert and isolates throwing blocks without blank screen', () => {
  const html = fs.readFileSync(appHtmlPath, 'utf8');
  const js = /<script id="tcbui-runtime">([\s\S]*?)<\/script>/.exec(html)[1];
  const sent = [];
  let handler = null;
  const makeNode = (tag) => ({
    tagName: tag,
    className: '',
    textContent: '',
    style: {},
    children: [],
    attrs: {},
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener() {},
    get firstChild() { return this.children[0] || null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 320 }; },
    classList: { add() {}, remove() {} },
  });
  const docEl = makeNode('html'); docEl.setAttribute('data-style', 'tcb'); docEl.setAttribute('data-theme', 'dark'); docEl.setAttribute('data-motion', 'full');
  const appNode = makeNode('main'); Object.defineProperty(appNode, 'scrollHeight', { get: () => 320 }); Object.defineProperty(appNode, 'scrollWidth', { get: () => 640 });
  const toastNode = makeNode('div'), specNode = makeNode('script'); specNode.textContent = 'null';
  const ctx = {
    document: { documentElement: docEl, getElementById: (id) => id === 'tcbui-app' ? appNode : id === 'tcbui-toast' ? toastNode : id === 'tcbui-initial-spec' ? specNode : null, createElement: makeNode, createElementNS: (_ns, t) => makeNode(t), createTextNode: (t) => ({ textContent: t }) },
    window: { innerWidth: 640, innerHeight: 400, addEventListener: (ev, fn) => { if (ev === 'message') handler = fn; }, parent: { postMessage: (m) => sent.push(m) } },
    navigator: {},
    ResizeObserver: class { observe() {} },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  ctx.window.document = ctx.document;
  vm.runInNewContext(js, ctx);
  sent.length = 0;

  const malformed = {
    title: '容错回归',
    blocks: [
      { type: 'table', title: '对象行表', columns: [{ key: 'item', label: '项目' }, { key: 'res', label: '结果' }], rows: [{ item: '实测', res: '通过' }], statusCol: 1 },
      { type: 'cards', title: '兼容正文', items: [{ title: '卡1', body: '来自 `body` 的内容' }] },
      { type: 'callout', level: 'ok', text: '兼容提示正文' },
      { type: 'comparison', items: [{ title: '异常块', get features() { throw new Error('boom-block'); } }] },
    ],
  };
  assert.doesNotThrow(() => {
    handler({ data: { jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { spec: malformed } } } });
  });
  const texts = [];
  const walkText = (n) => {
    if (n && typeof n.textContent === 'string' && n.textContent) texts.push(n.textContent);
    for (const c of n?.children || []) walkText(c);
  };
  walkText(appNode);
  const allText = texts.join(' ');
  for (const kw of ['项目', '实测', '通过', '来自 ', 'body', '兼容提示正文', '区块渲染异常（comparison）', 'boom-block']) {
    assert.ok(allText.includes(kw), `missing rendered fallback text "${kw}" in: ${allText}`);
  }
  assert.ok(sent.some((m) => m.method === 'ui/notifications/size-changed' && m.params.height === 320));
});
