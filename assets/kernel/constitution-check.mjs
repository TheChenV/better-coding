#!/usr/bin/env node
/*
 * constitution-check.mjs — 宪法对账校验器（IP-3 Step 3.2）
 * 验证 constitution.md 每条原则都有机器检查对应（无不可勾选项）。
 * 用法：node assets/kernel/constitution-check.mjs --file <constitution.md>
 * 退出码：0=对账过；2=有原则缺机检/格式错。
 */
import fs from 'node:fs';
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const file = argVal('--file');
if (!file || !fs.existsSync(file)) { console.error('[constitution-check] 缺 --file <constitution.md>'); process.exit(2); }
const text = fs.readFileSync(file, 'utf8');
const lines = text.split(/\r?\n/);
const principles = [];
const errors = [];
for (const line of lines) {
  const m = line.match(/^\|\s*(C\d+)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*$/);
  if (m) {
    const [, id, principle, check] = m;
    principles.push(id);
    if (!check || check === '—' || check === '待补') errors.push(`${id} 缺机检对应（原则: ${principle}）`);
  }
}
if (principles.length === 0) errors.push('未找到任何原则↔机检映射行（| C# | 原则 | 机检 |）');
const dup = principles.filter((p, i) => principles.indexOf(p) !== i);
if (dup.length) errors.push(`原则 id 重复: ${dup.join(',')}`);
if (errors.length) {
  console.log('[constitution-check] 对账失败:');
  for (const e of errors) console.log('  ✗ ' + e);
  console.log(`[constitution-check] status: INVALID (${errors.length} 项)`);
  process.exit(2);
}
console.log(`[constitution-check] status: VALID (${principles.length} 条原则全部有机器检查对应)`);
process.exit(0);