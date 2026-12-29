#!/usr/bin/env node
/*
 * ears-lint.mjs — EARS 需求语法校验（IP-4 / SDD 质量）
 * EARS（Easy Approach to Requirements Syntax）五句式，强制"触发条件+系统主语+可观测响应"，天然可测可追溯。
 * 五句式：Ubiquitous(SHALL) / Event(WHEN…SHALL) / State(WHILE…SHALL) / Unwanted(IF…THEN…SHALL) / Optional(WHERE…SHALL)
 * 用法：node ears-lint.mjs --file <requirements.md> [--json]
 * 退出码：0=全 conforming；1=有 non-conforming（建议性，非阻断）；2=用法错。
 */
import fs from 'node:fs';
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const file = argVal('--file');
if (!file || !fs.existsSync(file)) { console.error('[ears] 需 --file <requirements.md>'); process.exit(2); }
const text = fs.readFileSync(file, 'utf8');
const lines = text.split(/\r?\n/);

// 需求行：含 SHALL / 应当 / 必须 / shall 的陈述（去掉 markdown 标记）
const REQ = /\b(SHALL|shall)\b|应当|必须/;
const VAGUE = /尽量|合理|高效|美观|友好|若干|大概|尽可能/; // 模糊用语（对齐库禁词表）→ 非 EARS
function classify(line) {
  const s = line.replace(/^[#*\->\s\d.]+/, '').trim();
  const has = (re) => re.test(s);
  if (VAGUE.test(s)) return 'non-conforming'; // 模糊不可测
  // CJK 字符非 \w，其后不能接 \b（否则中文句式永不命中）；state 先于 event（"当处于"也以"当"开头）
  if (has(/^\s*(IF\b|如果|若)/i) && has(/(\bTHEN\b|则|那么)/i)) return 'unwanted';
  if (has(/^\s*(WHILE\b|在.*期间|当处于)/i)) return 'state';
  if (has(/^\s*(WHEN\b|当)/i)) return 'event';
  if (has(/^\s*(WHERE\b|在.*配置|对于.*选项)/i)) return 'optional';
  if (has(/\b(SHALL|shall)\b|应当|必须/)) return 'ubiquitous';
  return 'non-conforming';
}
const reqs = [];
for (const line of lines) {
  if (!REQ.test(line)) continue;
  if (/^\s*[#>]/.test(line) && !/\bSHALL\b|应当|必须/.test(line)) continue;
  const kind = classify(line);
  reqs.push({ line: line.trim().slice(0, 80), kind });
}
const counts = {};
for (const r of reqs) counts[r.kind] = (counts[r.kind] || 0) + 1;
const nonConforming = reqs.filter(r => r.kind === 'non-conforming');
if (argv.includes('--json')) {
  console.log(JSON.stringify({ total: reqs.length, counts, nonConforming, conforming: reqs.length - nonConforming.length }, null, 2));
} else {
  console.log(`[ears] 需求陈述=${reqs.length} 五句式分布=${JSON.stringify(counts)}`);
  if (nonConforming.length) { console.log('[ears] 非 EARS 句式（建议改写为五句式之一）:'); for (const r of nonConforming) console.log('  ⚠ ' + r.line); }
  console.log(`[ears] status: ${nonConforming.length ? 'NON-CONFORMING(' + nonConforming.length + ')' : 'CONFORMING'}`);
}
process.exit(nonConforming.length ? 1 : 0);