#!/usr/bin/env node
/*
 * baseline.mjs — 承重文件基线快照与漂移比对（IP-0 Step 0.2）
 * 随库分发（assets/selftest/）。零依赖。改前快照、改后比对，删任一承重文件即判红。
 *
 * 用法：
 *   node assets/selftest/baseline.mjs snapshot [--out <file>] [--project-root <dir>]
 *   node assets/selftest/baseline.mjs diff --baseline <file> [--project-root <dir>]
 * 退出码：snapshot 0=成功；diff 0=一致 / 1=漂移 / 2=用法错误。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIB_ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
const cmd = argv[0];
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const projRoot = argVal('--project-root') ? path.resolve(argVal('--project-root')) : null;

function sha(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }
function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, exts));
    else if (!exts || exts.some(x => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

// 承重文件集（库侧宪法 + 脚本 + 模板 + 规则；可选项目侧 loadBearingFiles）
function fileSet() {
  const files = new Set();
  const add = (p) => { if (fs.existsSync(p)) files.add(path.resolve(p)); };
  // 宪法文件
  ['manifest.json', 'migration-map.json',
   'assets/templates/scripts/harness-verify.mjs',
   'references/sdd-gates-checklist.md'].forEach(f => add(path.join(LIB_ROOT, f)));
  // 脚本层
  walk(path.join(LIB_ROOT, 'assets/templates/scripts'), ['.mjs']).forEach(add);
  walk(path.join(LIB_ROOT, 'assets/templates/contract-governance'), ['.mjs']).forEach(add);
  // 回归基建自身（宪法面，IP-0）
  walk(path.join(LIB_ROOT, 'assets/selftest'), ['.mjs']).forEach(add);
  // 规则与模板（定制保护面）
  walk(path.join(LIB_ROOT, 'assets/library/L0-universal/rules'), ['.md']).forEach(add);
  walk(path.join(LIB_ROOT, 'assets/templates/rules'), ['.md']).forEach(add);
  walk(path.join(LIB_ROOT, 'assets/library/L0-universal/spec-templates')).forEach(add);
  // 项目侧承重文件
  if (projRoot) {
    ['AGENTS.md', 'docs/PROJECT-LIVE.md', 'docs/项目交接.md', '.qoder/settings.json',
     '.qoder/techstack-commands.json', '.qoder/briefing-skeletons.md', '.qoder/harness-profile.json']
      .forEach(f => add(path.join(projRoot, f)));
  }
  return [...files].sort();
}

function snapshot() {
  const out = argVal('--out') || path.join(LIB_ROOT, '.qoder', 'logs', 'baseline', 'library-baseline.json');
  const map = {};
  for (const f of fileSet()) map[path.relative(LIB_ROOT, f)] = sha(f);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), libRoot: LIB_ROOT, files: map }, null, 2));
  console.log(`[baseline] snapshot ${Object.keys(map).length} 文件 → ${out}`);
  process.exit(0);
}

function diff() {
  const bf = argVal('--baseline');
  if (!bf || !fs.existsSync(bf)) { console.error('[baseline] 缺 --baseline <file>'); process.exit(2); }
  const base = JSON.parse(fs.readFileSync(bf, 'utf8')).files;
  const cur = {};
  for (const f of fileSet()) cur[path.relative(LIB_ROOT, f)] = sha(f);
  const changed = [], removed = [], added = [];
  for (const k of Object.keys(base)) {
    if (!(k in cur)) removed.push(k);
    else if (cur[k] !== base[k]) changed.push(k);
  }
  for (const k of Object.keys(cur)) if (!(k in base)) added.push(k);
  const drift = changed.length + removed.length; // added 不算漂移（新增合法），changed/removed 算
  console.log(`[baseline] diff: changed=${changed.length} removed=${removed.length} added=${added.length}`);
  for (const k of changed) console.log(`  ~ ${k}`);
  for (const k of removed) console.log(`  - ${k}`);
  for (const k of added) console.log(`  + ${k}`);
  if (drift) { console.log('[baseline] status: DRIFT'); process.exit(1); }
  console.log('[baseline] status: IDENTICAL');
  process.exit(0);
}

if (cmd === 'snapshot') snapshot();
else if (cmd === 'diff') diff();
else { console.error('用法: baseline.mjs snapshot|diff'); process.exit(2); }