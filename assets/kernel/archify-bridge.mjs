#!/usr/bin/env node
/*
 * archify-bridge.mjs — better-coding 内核 ↔ archify 集成适配层（IP-6）
 * 内核喂 archify Typed JSON IR（产物图的投影）；archify 负责校验/渲染/原子交付。
 * 单一事实源仍是产物图；archify 只是渲染端。取代自建 Mermaid+ELK 面板。
 *
 * 子命令：
 *   ir-from-graph --project-root <dir> --out <candidate.json> [--title T] [--locale zh-CN]
 *       读产物图 → 生成 archify architecture candidate.json（schema_version 1）
 *   deliver --candidate <json> --archify-root <dir> --workdir <dir>
 *       调 archify finalize（原子校验+交付+回执）
 *   compare --base <json> --head <json> --archify-root <dir> --workdir <dir> --out <html>
 *       调 archify compare architecture（Before/Delta/After）
 * 退出码：0=成功；2=用法/图校验错；透传 archify 退出码。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const cmd = argv[0];
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const projRoot = path.resolve(argVal('--project-root') || process.cwd());

// kind → archify componentType（按职责选类型，非一律 backend）
const TYPE_MAP = {
  mrd: 'cloud', prd: 'cloud', arch: 'cloud',
  'spec-be': 'backend', 'spec-api': 'backend', tasks: 'backend', code: 'backend', 'test-report': 'backend', iteration: 'backend', change: 'backend',
  'spec-fe': 'frontend', 'spec-ui': 'frontend',
  'spec-ddl': 'database',
  'deploy-record': 'cloud',
};
const safeId = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '_');

function loadGraph() {
  const GRAPH = path.join(projRoot, '.qoder', 'artifact-graph.json');
  if (!fs.existsSync(GRAPH)) {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'graph-compile.mjs'), '--project-root', projRoot], { encoding: 'utf8' });
    if (r.status !== 0) { console.error('[archify-bridge] 图校验失败:\n' + (r.stdout || '')); process.exit(2); }
  }
  return JSON.parse(fs.readFileSync(GRAPH, 'utf8'));
}

if (cmd === 'ir-from-graph') {
  const g = loadGraph();
  const out = argVal('--out') || path.join(projRoot, '.archify', 'architecture-candidate.json');
  const title = argVal('--title') || '项目架构（产物图投影）';
  const locale = argVal('--locale') || 'zh-CN';
  const components = g.nodes.map(n => ({
    id: safeId(n.id),
    type: TYPE_MAP[n.kind] || 'backend',
    label: n.id,
    sublabel: `${n.kind} · ${n.status}`,
    ...(n.covers && n.covers.length ? { detail: `覆盖: ${n.covers.join(', ')}` } : {}),
  }));
  const connections = [];
  for (const n of g.nodes) for (const r of (n.requires || [])) {
    connections.push({ from: safeId(r), to: safeId(n.id), label: 'requires' });
  }
  const candidate = {
    schema_version: 1,
    diagram_type: 'architecture',
    layout: { mode: 'auto' },
    meta: { title, output: 'architecture.html', locale, quality_profile: 'showcase' },
    components,
    connections,
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(candidate, null, 2));
  console.log(`[archify-bridge] IR: ${components.length} 组件 ${connections.length} 连接 → ${out}`);
  process.exit(0);
}

if (cmd === 'deliver' || cmd === 'compare') {
  const archifyRoot = argVal('--archify-root');
  const workdir = argVal('--workdir') || process.cwd();
  if (!archifyRoot) { console.error('[archify-bridge] 需 --archify-root <archify 安装目录>'); process.exit(2); }
  const cli = path.join(archifyRoot, 'bin', 'archify.mjs');
  if (!fs.existsSync(cli)) { console.error(`[archify-bridge] archify CLI 不存在: ${cli}（先安装 archify）`); process.exit(2); }
  let args;
  if (cmd === 'deliver') {
    const candidate = argVal('--candidate');
    if (!candidate) { console.error('[archify-bridge] deliver 需 --candidate'); process.exit(2); }
    const outHtml = argVal('--out') || path.join(workdir, 'architecture.html');
    args = ['finalize', 'architecture', candidate, outHtml, '--json'];
  } else {
    const base = argVal('--base'), head = argVal('--head'), out = argVal('--out') || 'architecture-delta.html';
    if (!base || !head) { console.error('[archify-bridge] compare 需 --base --head'); process.exit(2); }
    args = ['compare', 'architecture', base, head, out, '--json'];
  }
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: workdir, encoding: 'utf8', timeout: 180000 });
  process.stdout.write(r.stdout || '');
  process.stderr.write(r.stderr || '');
  process.exit(r.status ?? 1);
}

console.error('用法: archify-bridge.mjs ir-from-graph|deliver|compare ...');
process.exit(2);