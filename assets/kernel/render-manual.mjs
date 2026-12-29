#!/usr/bin/env node
/*
 * render-manual.mjs — 确定性手册渲染器（IP-2 Step 2.2，绞杀第一刀）
 * 从产物图确定性生成 SDD 步骤索引手册（图的投影）。AI 不再照散文重渲。
 * 等价替代 tools/build-manual.mjs（原被 6 处引用但不随库分发）的运行时职责。
 * 完整 PROJECT-LIVE.md workflow 区渲染是本渲染器的扩展（骨架逐段绑定）；此处先交付步骤索引证明"代码渲染视图"。
 *
 * 用法：node assets/kernel/render-manual.mjs --project-root <dir> [--out <file>]
 * 退出码：0=成功；2=图校验失败。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const projRoot = path.resolve(argVal('--project-root') || process.cwd());
const out = argVal('--out') || path.join(projRoot, '.qoder', 'views', 'manual.md');
const GRAPH = path.join(projRoot, '.qoder', 'artifact-graph.json');

const KIND_ORDER = ['mrd', 'prd', 'arch', 'spec-be', 'spec-fe', 'spec-api', 'spec-ddl', 'spec-test', 'spec-ui', 'tasks', 'code', 'test-report', 'deploy-record', 'iteration', 'change'];
const STATUS_EMOJI = { draft: '⬜', review: '🔄', approved: '✅', superseded: '⏭️' };

const r = spawnSync(process.execPath, [path.join(__dirname, 'graph-compile.mjs'), '--project-root', projRoot], { encoding: 'utf8' });
if (r.status !== 0) { console.error('[render-manual] 图校验失败:\n' + (r.stdout || '')); process.exit(2); }
const g = JSON.parse(fs.readFileSync(GRAPH, 'utf8'));

const sorted = [...g.nodes].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
const lines = [
  '# SDD 步骤索引手册（内核确定性生成，勿手改）',
  '',
  `> 生成: ${g.compiledAt} ｜ 源: artifact-graph.json sha ${g.sourceSha.slice(0, 12)} ｜ 节点 ${g.nodes.length}`,
  `> 下一步: **${g.ready.join(', ') || '无'}**`,
  '',
];
for (const n of sorted) {
  lines.push(`## ${STATUS_EMOJI[n.status] || '⬜'} ${n.id}（${n.kind}）`);
  lines.push(`- 状态: ${n.status} ｜ 版本: ${n.version} ｜ 负责人: ${n.owner || '待填'}`);
  lines.push(`- 依赖: ${(n.requires || []).join(', ') || '无'} ｜ 覆盖: ${(n.covers || []).join(', ') || '待填'}`);
  lines.push(`- 路径: ${n.path}`);
  lines.push(`- **提示词**: 按 ${n.kind} 模板撰写/更新 ${n.id}；上游已就绪 ${(n.requires || []).join(', ') || '无'}；验收覆盖 ${(n.covers || []).join(', ') || '待填'}；产出落 ${n.path}。`);
  lines.push('');
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, lines.join('\n'));
console.log(`[render-manual] ${sorted.length} 步骤 → ${out}（确定性，AI 未参与）`);
process.exit(0);