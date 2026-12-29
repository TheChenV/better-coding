#!/usr/bin/env node
/*
 * mutation-sample.mjs — 轻量变异采样（IP-4，mutation score 纠偏覆盖率盲区）
 * 对源文件做算子变异，跑测试命令看是否被杀死，算 mutation score。补"AI 测试高覆盖率低有效性"盲区。
 * 安全：try/finally 必还原源文件；变异只在副本逻辑上逐次写入+还原。
 * 用法：node mutation-sample.mjs --source <file> --test-cmd "<cmd>" --project-root <dir> [--max N]
 * 退出码：0=完成（报告 score）；2=用法错。score 低只报告不阻断（辅助指标，非门禁）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const source = argVal('--source'), testCmd = argVal('--test-cmd'), projRoot = path.resolve(argVal('--project-root') || process.cwd());
const max = parseInt(argVal('--max') || '20', 10);
if (!source || !testCmd || !fs.existsSync(source)) { console.error('[mutation] 需 --source <file> --test-cmd "<cmd>"'); process.exit(2); }
const original = fs.readFileSync(source, 'utf8');
// 算子变异规则（每处产生一个变异体）
const RULES = [
  { re: /===/g, to: '!==' }, { re: /!==/g, to: '===' },
  { re: /(?<![=<>!])=(?!=)/g, to: '==' }, // 赋值→相等（谨慎，跳过）
  { re: /\+/g, to: '-' }, { re: /(?<![-])-(?![=-])/g, to: '+' },
  { re: />/g, to: '<' }, { re: /</g, to: '>' },
  { re: /\btrue\b/g, to: 'false' }, { re: /\bfalse\b/g, to: 'true' },
  { re: /&&/g, to: '||' }, { re: /\|\|/g, to: '&&' },
];
// 收集变异点（排除赋值=规则以免破坏语法）
const mutants = [];
for (const rule of RULES) {
  if (rule.to === '==') continue; // 跳过赋值变异（语法风险）
  let m; const re = new RegExp(rule.re.source, rule.re.flags);
  while ((m = re.exec(original)) && mutants.length < max) {
    mutants.push({ index: m.index, len: m[0].length, from: m[0], to: rule.to });
  }
}
function runTest() {
  const r = spawnSync(testCmd, { cwd: projRoot, shell: true, encoding: 'utf8', timeout: 60000 });
  return r.status === 0; // 测试通过=true
}
let killed = 0, survived = 0, errors = 0;
try {
  // 基线：原文件测试须通过，否则变异测试无意义
  if (!runTest()) { console.log('[mutation] 基线测试未通过——先修测试再变异（score 无意义）'); process.exit(0); }
  for (const mu of mutants) {
    const mutated = original.slice(0, mu.index) + mu.to + original.slice(mu.index + mu.len);
    fs.writeFileSync(source, mutated);
    const passes = runTest();
    if (passes) survived++; else killed++; // 测试失败=变异被杀死
    fs.writeFileSync(source, original); // 立即还原
  }
} finally {
  fs.writeFileSync(source, original); // 保障还原
}
const total = killed + survived;
const score = total ? +(killed / total).toFixed(2) : 0;
console.log(`[mutation] 变异体=${total} 杀死=${killed} 存活=${survived} mutation_score=${score}`);
console.log(`[mutation] ${score >= 0.6 ? '有效性达标(>=0.6)' : '⚠️ 有效性偏低——高覆盖率可能假绿，补强测试断言'}`);
process.exit(0);