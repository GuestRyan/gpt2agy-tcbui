#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const template = fs.readFileSync(path.join(rootDir, 'src', 'template.html'), 'utf8');
const css = fs.readFileSync(path.join(rootDir, 'src', 'styles.css'), 'utf8');
const js = fs.readFileSync(path.join(rootDir, 'src', 'app.js'), 'utf8');
const html = template.replace('/*__TCBUI_CSS__*/', () => css).replace('/*__TCBUI_SPEC__*/', () => 'null').replace('/*__TCBUI_JS__*/', () => js);
fs.mkdirSync(path.join(rootDir, 'dist'), { recursive: true });
const outPath = path.join(rootDir, 'dist', 'tcbui-app.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`[tcbui build] wrote ${path.relative(rootDir, outPath)} (${Buffer.byteLength(html, 'utf8')} bytes)`);
