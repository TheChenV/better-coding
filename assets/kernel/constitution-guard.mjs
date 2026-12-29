#!/usr/bin/env node
/*
 * constitution-guard.mjs — 宪法守卫（IP-2 Step 2.4）
 * PreToolUse matcher Write|Edit：命中宪法文件 → exit 2 拦截，AI 只提 diff 走人审。
 * 防 evaluator tampering / SPAR 漂移：AI 不得直改校验器/台账/门禁/宪法/守卫自身。
 * 独立可执行；注册进 settings.json hooks 归宪法门人审（IP-2 集成）。
 *
 * stdin: PreToolUse JSON {tool_name, tool_input:{file_path}}
 * 退出码：0=放行；2=拦截（stderr 回喂模型）。
 */
import fs from 'node:fs';

// 宪法文件基名（命中即拦）
const CONSTITUTION_BASENAMES = [
  'harness-verify.mjs', 'harness-selftest.mjs', 'baseline.mjs',
  'migration-map.json', 'manifest.json', 'sdd-gates-checklist.md',
  'constitution.md', 'constitution-guard.mjs', 'artifact-frontmatter.schema.yaml',
];
// 宪法目录段（命中即拦）
const CONSTITUTION_DIRS = ['assets/selftest/'];

let raw = '';
try { raw = fs.readFileSync(0, 'utf8'); } catch { process.exit(0); } // 无 stdin 放行（宁缺毋假）
let payload;
try { payload = JSON.parse(raw); } catch { process.exit(0); }
const fp = payload?.tool_input?.file_path || payload?.tool_input?.path || '';
if (!fp) process.exit(0);
const norm = fp.replace(/\\/g, '/');
const base = norm.split('/').pop();
const hit = CONSTITUTION_BASENAMES.includes(base) || CONSTITUTION_DIRS.some(d => norm.includes(d));
if (hit) {
  process.stderr.write(`[constitution-guard] 拦截对宪法文件的直写: ${fp}\n宪法文件（校验器/台账/门禁/宪法/守卫）AI 只提 diff，须人审合并后生效。请产出修改提案（diff + 理由 + 验证方式），交人类维护者审批。防 evaluator tampering。\n`);
  process.exit(2);
}
process.exit(0);