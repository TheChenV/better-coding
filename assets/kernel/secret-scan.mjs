#!/usr/bin/env node
/*
 * secret-scan.mjs — 密钥扫描守卫（IP-7 安全包）
 * 扫描文件/stdin 的高置信密钥模式，命中即 exit 2（CI 确定性闸 + pre-commit hook）。
 * 用法：node secret-scan.mjs --file <path> | --stdin
 * 退出码：0=净；2=发现密钥；1=用法错。
 */
import fs from 'node:fs';
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
let text = '';
if (argv.includes('--stdin')) { try { text = fs.readFileSync(0, 'utf8'); } catch {} }
else { const f = argVal('--file'); if (!f || !fs.existsSync(f)) { console.error('[secret-scan] 需 --file <path> 或 --stdin'); process.exit(1); } text = fs.readFileSync(f, 'utf8'); }
const PATTERNS = [
  { name: 'AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Private Key', re: /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { name: 'GitHub Token', re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: 'OpenAI Key', re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { name: 'Slack Token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: '硬编码密码赋值', re: /(password|passwd|secret|api_key|apikey|access_token)\s*[:=]\s*['"][^'"]{8,}['"]/i },
];
// 排除明显占位符
const PLACEHOLDER = /(your[-_]|example|placeholder|changeme|xxxx|<.*>|\$\{)/i;
const hits = [];
const lines = text.split(/\r?\n/);
lines.forEach((line, i) => {
  if (PLACEHOLDER.test(line)) return;
  for (const p of PATTERNS) if (p.re.test(line)) hits.push({ line: i + 1, name: p.name, excerpt: line.trim().slice(0, 60) });
});
if (hits.length) {
  console.log('[secret-scan] 发现疑似密钥:');
  for (const h of hits) console.log(`  ✗ L${h.line} ${h.name}: ${h.excerpt}`);
  console.log(`[secret-scan] status: BLOCK (${hits.length} 处)`);
  process.exit(2);
}
console.log('[secret-scan] status: CLEAN');
process.exit(0);