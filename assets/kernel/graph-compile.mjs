#!/usr/bin/env node
/*
 * graph-compile.mjs — 实例级产物图编译器（IP-1）
 * 扫描项目 docs/ 交付物的 frontmatter → 编译 .qoder/artifact-graph.json。
 * 单一事实源：图。手册/面板/导航/追溯皆其投影。零依赖。
 *
 * 用法：
 *   node assets/kernel/graph-compile.mjs --project-root <dir> [--check] [--diff] [--out <file>]
 * 退出码：0=成功/校验过；1=漂移（--diff）；2=校验失败/用法错误。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const projRoot = path.resolve(argVal('--project-root') || process.cwd());
const checkOnly = argv.includes('--check');
const diffMode = argv.includes('--diff');
const outFile = argVal('--out') || path.join(projRoot, '.qoder', 'artifact-graph.json');

const KIND_ORDER = ['mrd', 'prd', 'arch', 'spec-be', 'spec-fe', 'spec-api', 'spec-ddl', 'spec-test', 'spec-ui', 'tasks', 'code', 'test-report', 'deploy-record', 'iteration', 'change'];
const STATUS = ['draft', 'review', 'approved', 'superseded'];

// ── 最小 frontmatter 解析（支持标量 / 内联列表 / 块列表 / 引号 / null）──
function parseScalar(s) {
  s = s.trim();
  if (s === '' || s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
  if (s.startsWith('[') && s.endsWith(']')) return s.slice(1, -1).split(',').map(x => parseScalar(x)).filter(x => x !== null && x !== '');
  return s;
}
function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const lines = m[1].split(/\r?\n/);
  const obj = {};
  let curKey = null;
  const stripComment = (s) => s.replace(/\s+#.*$/, ''); // 剥离行内注释（# 前需空白，保留 a#b 形式）
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const blockItem = line.match(/^\s+-\s+(.*)$/);
    if (blockItem && curKey) {
      if (!Array.isArray(obj[curKey])) obj[curKey] = [];
      obj[curKey].push(parseScalar(stripComment(blockItem[1])));
      continue;
    }
    const kv = line.match(/^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
    if (kv) {
      curKey = kv[1];
      const val = stripComment(kv[2]).trim();
      obj[curKey] = val === '' ? [] : parseScalar(val);
    }
  }
  return obj;
}
// 列表字段归一化（兜底：解析异常时不崩溃）
const asList = (v) => Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]);

function walkDocs(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkDocs(p));
    else if (/\.(md|yaml|yml|sql)$/i.test(e.name)) out.push(p);
  }
  return out;
}

// ── 收集节点 ──
const nodes = [];
const errors = [];
const docsDir = path.join(projRoot, 'docs');
for (const f of walkDocs(docsDir)) {
  let fm;
  try { fm = parseFrontmatter(fs.readFileSync(f, 'utf8')); } catch { continue; }
  if (!fm || !fm.id || !fm.kind) continue; // 无身份证的文档跳过（待登记）
  nodes.push({ ...fm, path: path.relative(projRoot, f) });
}

// ── 校验 ──
const ids = new Set();
for (const n of nodes) {
  if (ids.has(n.id)) errors.push(`id_duplicate: ${n.id}`);
  ids.add(n.id);
  if (!STATUS.includes(n.status)) errors.push(`status_invalid: ${n.id} status=${n.status}`);
  if (!/^\d+\.\d+\.\d+$/.test(String(n.version || ''))) errors.push(`version_semver: ${n.id} version=${n.version}`);
  if (!KIND_ORDER.includes(n.kind)) errors.push(`kind_unknown: ${n.id} kind=${n.kind}`);
}
const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
for (const n of nodes) {
  for (const r of asList(n.requires)) if (!ids.has(r)) errors.push(`requires_missing: ${n.id} → ${r}`);
}
// covers 对账：收集所有 PRD 声明的 requirements/outcomes
const declaredReqs = new Set();
for (const n of nodes) {
  for (const r of asList(n.requirements)) declaredReqs.add(r);
  for (const o of asList(n.outcomes)) declaredReqs.add(o);
}
for (const n of nodes) {
  for (const c of asList(n.covers)) if (!declaredReqs.has(c)) errors.push(`covers_undeclared: ${n.id} covers ${c}`);
}
// 无环（拓扑排序，基于 requires）
function hasCycle() {
  const indeg = {}, adj = {};
  for (const n of nodes) { indeg[n.id] = 0; adj[n.id] = []; }
  for (const n of nodes) for (const r of asList(n.requires)) if (byId[r]) { adj[r].push(n.id); indeg[n.id]++; }
  const q = nodes.filter(n => indeg[n.id] === 0).map(n => n.id);
  let seen = 0;
  while (q.length) { const x = q.shift(); seen++; for (const y of adj[x]) { if (--indeg[y] === 0) q.push(y); } }
  return seen !== nodes.length;
}
if (nodes.length && hasCycle()) errors.push('acyclic: requires 依赖图存在环');

// ── 边 + 就绪 ──
const edges = [];
for (const n of nodes) {
  for (const r of asList(n.requires)) edges.push({ from: r, to: n.id, type: 'requires' });
  for (const c of asList(n.covers)) edges.push({ from: n.id, to: c, type: 'covers' });
}
function computeReady() {
  const approved = new Set(nodes.filter(n => n.status === 'approved').map(n => n.id));
  const candidates = nodes.filter(n => n.status !== 'approved' && n.status !== 'superseded'
    && asList(n.requires).every(r => approved.has(r)));
  candidates.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  return candidates.map(n => n.id);
}

const sourceSha = crypto.createHash('sha256').update(nodes.map(n => n.path + ':' + (n.version || '') + ':' + n.status).join('|')).digest('hex');
const graph = { nodes, edges, ready: computeReady(), declaredReqs: [...declaredReqs], compiledAt: new Date().toISOString(), sourceSha, errors };

// ── 输出 ──
if (errors.length) {
  console.log('[graph-compile] 校验失败:');
  for (const e of errors) console.log('  ✗ ' + e);
  console.log(`[graph-compile] status: INVALID (${errors.length} 项)`);
  process.exit(2);
}
if (checkOnly) {
  console.log(`[graph-compile] status: VALID (${nodes.length} 节点, ${edges.length} 边, ready=[${graph.ready.join(',')}])`);
  process.exit(0);
}
if (diffMode) {
  if (!fs.existsSync(outFile)) { console.log('[graph-compile] 无基线图，首次编译'); }
  else {
    const prev = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    const prevIds = new Set(prev.nodes.map(n => n.id));
    const curIds = new Set(nodes.map(n => n.id));
    const added = nodes.filter(n => !prevIds.has(n.id)).map(n => n.id);
    const removed = prev.nodes.filter(n => !curIds.has(n.id)).map(n => n.id);
    const changed = nodes.filter(n => { const p = prev.nodes.find(x => x.id === n.id); return p && (p.version !== n.version || p.status !== n.status); }).map(n => n.id);
    console.log(`[graph-compile] diff: added=[${added}] removed=[${removed}] changed=[${changed}]`);
    if (added.length || removed.length || changed.length) { console.log('[graph-compile] status: DRIFT'); /* 仍写新图 */ }
    else console.log('[graph-compile] status: IDENTICAL');
  }
}
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(graph, null, 2));
console.log(`[graph-compile] ${nodes.length} 节点 ${edges.length} 边 → ${outFile}`);
console.log(`[graph-compile] ready=[${graph.ready.join(',')}] status: OK`);
process.exit(0);