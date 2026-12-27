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
    assert.equal(init.result.serverInfo.version, '1.0.1');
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
