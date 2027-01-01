#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_HTML_PATH = path.join(__dirname, 'tcbui-app.html');
const RESOURCE_URI = 'ui://tcbui/app';
const SERVER_INFO = { name: 'tcbui', version: '1.0.3' };
const ALLOWED_TYPES = new Set(['hero','weather','kpi','metrics','carousel','comparison','chart','table','form','approval','timeline','thinking','list','cards','tabs','grid','alert','callout']);
const ALLOWED_STYLES = new Set(['tcb','native']);
const ALLOWED_THEMES = new Set(['auto','dark','light']);
const ALLOWED_MOODS = new Set(['blue','indigo','emerald','rose','amber','slate']);
const ALLOWED_MODES = new Set(['inline','expanded']);

const TEMPLATES = {
  hero: { type:'hero', title:'本月云端算力支出', subtitle:'缓存命中提升', value:'¥684.50', delta:'环比 -14.2%', trend:'up', spark:[820,760,710,684.5], stats:[{label:'调用',value:'3315次'}] },
  kpi: { type:'kpi', title:'关键指标', items:[{label:'请求量',value:'3315次',delta:'+14.2%',trend:'up',spark:[10,12,15,19]},{label:'吞吐',value:'16.6M',delta:'+21%',trend:'up',spark:[8,11,14,16.6]}] },
  carousel: { type:'carousel', title:'精选推荐', items:[{badge:'必去地标',rating:4.9,title:'新宿御苑',facts:[{label:'门票',value:'¥500'},{label:'停留',value:'2 小时'}],subtitle:'四季皆宜的城市庭园',cta:'加入行程'}] },
  comparison: { type:'comparison', title:'方案对比', items:[{eyebrow:'轻量',accent:'indigo',name:'基础版',price:'¥0',features:['本地渲染 `dist/`'],cta:'选择'},{eyebrow:'推荐',accent:'emerald',name:'专业版',price:'¥99',recommended:true,features:['双皮肤四态','单文件导出'],cta:'推荐'}] },
  chart: { type:'chart', title:'趋势图', kind:'line', data:[{label:'Q1',value:42},{label:'Q2',value:68},{label:'Q3',value:91}] },
  table: { type:'table', title:'服务状态', searchable:true, columns:['服务','延迟','状态'], rows:[['gateway','18ms','正常'],['worker','32ms','正常']], statusCol:2 },
  form: { type:'form', title:'参数配置', fields:[{id:'env',label:'环境',kind:'select',value:'staging',visual:true,options:['staging','prod','canary']},{id:'auto',label:'自动回滚',kind:'toggle',value:true}] },
  approval: { type:'approval', title:'发布审批', risk:'medium', summary:'部署 `v1.0.2` 至生产节点', details:['影响 2 个服务','支持一键回滚'], approveLabel:'确认发布', rejectLabel:'取消' },
  timeline: { type:'timeline', title:'执行链', collapsible:true, steps:[{title:'校验规格',status:'done',time:'0.1s'},{title:'渲染界面',status:'active',time:'0.2s'},{title:'发布完成',status:'pending'}] },
  cards: { type:'cards', title:'亮点特性', layout:'bento', items:[{eyebrow:'架构',accent:'amber',title:'零外部依赖',desc:'纯 Node ESM，清理 `.bak` 冗余',featured:true},{eyebrow:'布局',accent:'emerald',title:'克制留白',desc:'轻分隔线取代嵌套边框与重投影'},{eyebrow:'交互',accent:'indigo',title:'主次动作',desc:'每组仅保留一个主按钮'}] },
  tabs: { type:'tabs', title:'视图切换', tabs:[{id:'overview',label:'概览',blocks:[{type:'alert',tone:'info',title:'提示',message:'切换标签与皮肤不丢失状态'}]},{id:'data',label:'数据',blocks:[{type:'table',columns:['项','值'],rows:[['状态','正常']]}]}] },
  grid: { type:'grid', columns:2, blocks:[{type:'alert',tone:'ok',title:'服务正常',message:'延迟 18ms'},{type:'alert',tone:'warn',title:'内存偏高',message:'当前 78%'}] },
  alert: { type:'alert', tone:'info', title:'语义提示', message:'支持 **加粗** 与 `行内代码` 安全渲染', actions:[{label:'我知道了',primary:true,text:'已确认提示'},{label:'查看规范',text:'打开规范'}] },
};

const SAFE_IMG_RE = /^(https:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i;
function isSafeImageUrl(u) { return typeof u === 'string' && SAFE_IMG_RE.test(u.trim()); }
function validateBlocks(blocks, prefix, errors, hints) {
  blocks.forEach((b, i) => {
    const loc = `${prefix}[${i}]`;
    if (!b || typeof b !== 'object' || Array.isArray(b)) { errors.push(`${loc} 必须是对象`); return; }
    if (typeof b.type !== 'string' || !ALLOWED_TYPES.has(b.type)) { errors.push(`${loc}.type "${String(b.type)}" 不在 Catalog 内`); hints.push(`允许类型：${[...ALLOWED_TYPES].join(', ')}`); }
    if (['kpi','metrics','carousel','comparison','cards','list'].includes(b.type) && !Array.isArray(b.items)) errors.push(`${loc}.items 必须是数组`);
    if ((b.type === 'kpi' || b.type === 'metrics') && Array.isArray(b.items)) {
      b.items.forEach((it, ii) => {
        if (!it || typeof it !== 'object' || it.label === undefined || it.value === undefined) errors.push(`${loc}.items[${ii}] 需要 label 与 value`);
      });
    }
    if ((b.type === 'cards' || b.type === 'list') && Array.isArray(b.items)) {
      b.items.forEach((it, ii) => {
        if (it && typeof it === 'object' && it.body !== undefined && it.desc === undefined) errors.push(`${loc}.items[${ii}] 使用了无效字段 body，请改用 desc`);
      });
    }
    if (b.type === 'alert' || b.type === 'callout') {
      if (b.level !== undefined && b.tone === undefined) errors.push(`${loc} 使用了无效字段 level，请改用 tone (info|ok|warn|danger)`);
      if (b.text !== undefined && b.message === undefined && b.desc === undefined) errors.push(`${loc} 使用了无效字段 text，请改用 message`);
    }
    if (b.type === 'chart') {
      if (!Array.isArray(b.data)) errors.push(`${loc}.data 必须是数组`);
      else b.data.forEach((d, di) => {
        if (!d || typeof d !== 'object' || d.label === undefined || !Number.isFinite(Number(d.value))) errors.push(`${loc}.data[${di}] 需要 label 与数值 value`);
      });
    }
    if (b.type === 'table') {
      if (!Array.isArray(b.columns) || !b.columns.length) {
        errors.push(`${loc} 需要非空 columns 字符串数组`);
        hints.push('table.columns 须为字符串数组，例如 ["项","值"]，不要传 {key,label} 对象');
      } else {
        b.columns.forEach((c, ci) => {
          if (typeof c !== 'string') {
            errors.push(`${loc}.columns[${ci}] 必须是字符串`);
            if (!hints.includes('table.columns 须为字符串数组，例如 ["项","值"]，不要传 {key,label} 对象')) hints.push('table.columns 须为字符串数组，例如 ["项","值"]，不要传 {key,label} 对象');
          }
        });
      }
      if (!Array.isArray(b.rows)) {
        errors.push(`${loc} 需要 rows 二维数组`);
        hints.push('table.rows 须为二维数组，例如 [["项1","值1"]]');
      } else {
        b.rows.forEach((r, ri) => {
          if (!Array.isArray(r)) {
            errors.push(`${loc}.rows[${ri}] 必须是数组（二维数组），不要传对象`);
            if (!hints.includes('table.rows 须为二维数组，例如 [["项1","值1"]]')) hints.push('table.rows 须为二维数组，例如 [["项1","值1"]]');
          }
        });
      }
    }
    if (b.type === 'form') {
      if (!Array.isArray(b.fields)) errors.push(`${loc}.fields 必须是数组`);
      else b.fields.forEach((f, fi) => {
        if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !f.id.trim()) errors.push(`${loc}.fields[${fi}] 需要非空字符串 id`);
      });
    }
    if (b.type === 'timeline' || b.type === 'thinking') {
      if (!Array.isArray(b.steps)) errors.push(`${loc}.steps 必须是数组`);
      else b.steps.forEach((s, si) => {
        if (!s || typeof s !== 'object' || typeof s.title !== 'string') errors.push(`${loc}.steps[${si}] 需要字符串 title`);
      });
    }
    if (b.type === 'tabs') {
      if (!Array.isArray(b.tabs) || !b.tabs.length) errors.push(`${loc}.tabs 必须是非空数组`);
      else b.tabs.forEach((t, ti) => { if (Array.isArray(t?.blocks)) validateBlocks(t.blocks, `${loc}.tabs[${ti}].blocks`, errors, hints); });
    }
    if (b.type === 'grid') {
      const children = Array.isArray(b.blocks) ? b.blocks : (Array.isArray(b.items) ? b.items : null);
      if (!children) errors.push(`${loc} 需要 blocks 或 items 数组`);
      else validateBlocks(children, `${loc}.blocks`, errors, hints);
    }
    if (b.image !== undefined && !isSafeImageUrl(b.image)) errors.push(`${loc}.image 仅允许 https:// 或 data:image/(png|jpeg|webp|gif);base64,`);
    if (b.avatar !== undefined && !isSafeImageUrl(b.avatar)) errors.push(`${loc}.avatar 仅允许 https:// 或 data:image/(png|jpeg|webp|gif);base64,`);
    if (Array.isArray(b.items)) {
      b.items.forEach((it, ii) => {
        if (it && typeof it === 'object') {
          if (it.image !== undefined && !isSafeImageUrl(it.image)) errors.push(`${loc}.items[${ii}].image URL 不安全`);
          if (it.avatar !== undefined && !isSafeImageUrl(it.avatar)) errors.push(`${loc}.items[${ii}].avatar URL 不安全`);
        }
      });
    }
    if (/<script\b|javascript:/i.test(JSON.stringify(b))) errors.push(`${loc} 含危险脚本模式，已拒绝`);
  });
}

const readAppHtml = () => fs.readFileSync(APP_HTML_PATH, 'utf8');
function validateSpec(spec) {
  const errors = [], hints = [];
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { ok:false, errors:['spec 必须是合法 JSON 对象'], hints:['传入 { "title": "...", "blocks": [] }'] };
  if (!Array.isArray(spec.blocks) || !spec.blocks.length) { errors.push('spec.blocks 必须是非空数组'); hints.push('至少包含 1 个组件对象'); }
  else validateBlocks(spec.blocks, 'blocks', errors, hints);
  return { ok: errors.length === 0, errors, hints };
}
function buildStandaloneHtml(spec, opts = {}) {
  const style = ALLOWED_STYLES.has(opts.style) ? opts.style : 'tcb';
  const theme = opts.theme === 'light' || opts.theme === 'dark' ? opts.theme : (style === 'native' ? 'light' : 'dark');
  const mood = ALLOWED_MOODS.has(opts.mood) ? opts.mood : 'blue';
  const mode = ALLOWED_MODES.has(opts.displayMode) ? opts.displayMode : 'inline';
  const safeSpecJson = JSON.stringify(spec).replace(/</g, '\\u003c');
  return readAppHtml()
    .replace(/<html\b[^>]*>/i, `<html lang="zh-CN" data-style="${style}" data-theme="${theme}" data-motion="full" data-mood="${mood}" data-display="${mode}">`)
    .replace(/<script id="tcbui-initial-spec" type="application\/json">[\s\S]*?<\/script>/i, () => `<script id="tcbui-initial-spec" type="application/json">${safeSpecJson}</script>`);
}
const TOOLS = [
  { name:'render_tcbui', description:'渲染多样式声明式 TCBUI 卡片（默认 TCB Style S2，支持与 Native 四态切换）。', inputSchema:{ type:'object', required:['spec'], properties:{ spec:{type:'object'}, style:{type:'string',enum:['tcb','native']}, theme:{type:'string',enum:['auto','dark','light']}, mood:{type:'string',enum:['blue','indigo','emerald','rose','amber','slate']}, displayMode:{type:'string',enum:['inline','expanded']} } }, _meta:{ ui:{ resourceUri:RESOURCE_URI, prefersBorder:false } } },
  { name:'validate_tcbui', description:'基于声明式 Catalog 校验 TCBUI spec JSON 并返回修复提示。', inputSchema:{ type:'object', required:['spec'], properties:{ spec:{type:'object'} } } },
  { name:'list_tcbui_templates', description:'返回全部内置 TCBUI 组件类型与精简 JSON 示例。', inputSchema:{ type:'object', properties:{} } },
  { name:'export_tcbui_html', description:'导出自包含离线 HTML（保留 TCB S2 / Native × 亮 / 暗 4 态切换）。', inputSchema:{ type:'object', required:['spec'], properties:{ spec:{type:'object'}, style:{type:'string',enum:['tcb','native']}, theme:{type:'string',enum:['auto','dark','light']}, mood:{type:'string',enum:['blue','indigo','emerald','rose','amber','slate']}, outputPath:{type:'string'} } } },
];

let useContentLength = false;
function writeMessage(msg) {
  const json = JSON.stringify(msg);
  if (useContentLength) { const buf = Buffer.from(json, 'utf8'); process.stdout.write(`Content-Length: ${buf.length}\r\n\r\n`); process.stdout.write(buf); }
  else process.stdout.write(json + '\n');
}
async function handleRequest(msg) {
  const { id, method, params } = msg;
  if (method === 'notifications/initialized' || method === 'notifications/cancelled' || id === undefined) return;
  if (method === 'initialize') { writeMessage({ jsonrpc:'2.0', id, result:{ protocolVersion: params?.protocolVersion || '2024-11-05', capabilities:{ tools:{}, resources:{} }, serverInfo:SERVER_INFO } }); return; }
  if (method === 'tools/list') { writeMessage({ jsonrpc:'2.0', id, result:{ tools:TOOLS } }); return; }
  if (method === 'resources/list') { writeMessage({ jsonrpc:'2.0', id, result:{ resources:[{ uri:RESOURCE_URI, name:'TCBUI Interactive App', mimeType:'text/html;profile=mcp-app', _meta:{ ui:{ prefersBorder:false } } }] } }); return; }
  if (method === 'resources/read') {
    if (params?.uri !== RESOURCE_URI) { writeMessage({ jsonrpc:'2.0', id, error:{ code:-32002, message:`Unknown resource: ${params?.uri}` } }); return; }
    writeMessage({ jsonrpc:'2.0', id, result:{ contents:[{ uri:RESOURCE_URI, mimeType:'text/html;profile=mcp-app', _meta:{ ui:{ prefersBorder:false } }, text:readAppHtml() }] } }); return;
  }
  if (method === 'tools/call') {
    const name = params?.name, args = params?.arguments || {};
    if (name === 'list_tcbui_templates') { writeMessage({ jsonrpc:'2.0', id, result:{ content:[{ type:'text', text:JSON.stringify({ types:Object.keys(TEMPLATES), templates:TEMPLATES }, null, 2) }], structuredContent:{ types:Object.keys(TEMPLATES), templates:TEMPLATES } } }); return; }
    if (name === 'validate_tcbui') { const c = validateSpec(args.spec); writeMessage({ jsonrpc:'2.0', id, result:{ isError:!c.ok, content:[{ type:'text', text:JSON.stringify(c, null, 2) }], structuredContent:c } }); return; }
    if (name === 'render_tcbui') {
      const c = validateSpec(args.spec);
      if (!c.ok) { writeMessage({ jsonrpc:'2.0', id, result:{ isError:true, content:[{ type:'text', text:`TCBUI 校验失败：${c.errors.join('; ')}` }], structuredContent:c } }); return; }
      const style = ALLOWED_STYLES.has(args.style) ? args.style : 'tcb';
      const theme = ALLOWED_THEMES.has(args.theme) ? args.theme : (style === 'native' ? 'light' : 'dark');
      const mood = ALLOWED_MOODS.has(args.mood) ? args.mood : 'blue';
      const displayMode = ALLOWED_MODES.has(args.displayMode) ? args.displayMode : 'inline';
      writeMessage({ jsonrpc:'2.0', id, result:{ content:[{ type:'text', text:`已渲染 TCBUI：${args.spec.title || 'Untitled'}（${style}/${theme}/${mood}，${args.spec.blocks.length} 个区块）` }], structuredContent:{ spec:args.spec, style, theme, mood, displayMode, resourceUri:RESOURCE_URI }, _meta:{ ui:{ resourceUri:RESOURCE_URI, prefersBorder:false } } } }); return;
    }
    if (name === 'export_tcbui_html') {
      const c = validateSpec(args.spec);
      if (!c.ok) { writeMessage({ jsonrpc:'2.0', id, result:{ isError:true, content:[{ type:'text', text:`导出校验失败：${c.errors.join('; ')}` }], structuredContent:c } }); return; }
      const html = buildStandaloneHtml(args.spec, args);
      const outPath = typeof args.outputPath === 'string' && args.outputPath.trim() ? path.resolve(args.outputPath.trim()) : path.join(os.tmpdir(), `tcbui-export-${Date.now()}.html`);
      fs.mkdirSync(path.dirname(outPath), { recursive:true }); fs.writeFileSync(outPath, html, 'utf8');
      writeMessage({ jsonrpc:'2.0', id, result:{ content:[{ type:'text', text:`已导出离线 HTML：${outPath}（${Buffer.byteLength(html,'utf8')} bytes）` }], structuredContent:{ ok:true, outputPath:outPath, bytes:Buffer.byteLength(html,'utf8') } } }); return;
    }
    writeMessage({ jsonrpc:'2.0', id, error:{ code:-32601, message:`Unknown tool: ${name}` } }); return;
  }
  writeMessage({ jsonrpc:'2.0', id, error:{ code:-32601, message:`Unknown method: ${method}` } });
}
let rawBuf = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  rawBuf = Buffer.concat([rawBuf, chunk]);
  while (rawBuf.length > 0) {
    const str = rawBuf.toString('utf8');
    if (str.startsWith('Content-Length:')) {
      useContentLength = true;
      const headerEnd = rawBuf.indexOf('\r\n\r\n'); if (headerEnd === -1) return;
      const m = /Content-Length:\s*(\d+)/i.exec(rawBuf.subarray(0, headerEnd).toString('utf8'));
      if (!m) { rawBuf = rawBuf.subarray(headerEnd + 4); continue; }
      const len = Number(m[1]), start = headerEnd + 4; if (rawBuf.length < start + len) return;
      const body = rawBuf.subarray(start, start + len).toString('utf8'); rawBuf = rawBuf.subarray(start + len);
      try { handleRequest(JSON.parse(body)); } catch {}
    } else {
      const nl = rawBuf.indexOf('\n'); if (nl === -1) return;
      const line = rawBuf.subarray(0, nl).toString('utf8').trim(); rawBuf = rawBuf.subarray(nl + 1);
      if (!line) continue;
      try { handleRequest(JSON.parse(line)); } catch {}
    }
  }
});
