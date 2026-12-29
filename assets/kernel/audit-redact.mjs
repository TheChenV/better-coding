#!/usr/bin/env node
/*
 * audit-redact.mjs — 审计日志脱敏（IP-7，platform-profile 自警"日志是明敏文内容"落地）
 * 读审计条目 JSON（stdin），脱敏敏感字段后输出。外发/入库前必过。
 * 退出码：0=成功。
 */
import fs from 'node:fs';
let raw = ''; try { raw = fs.readFileSync(0, 'utf8'); } catch { process.exit(0); }
let entry; try { entry = JSON.parse(raw); } catch { process.stdout.write(raw); process.exit(0); }
const SENSITIVE_KEY = /(password|passwd|secret|token|api_key|apikey|authorization|credential)/i;
const SENSITIVE_PATH = /(\.env|\.pem|\.key|id_rsa|credentials)/i;
function redact(obj) {
  if (obj == null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(redact);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY.test(k)) out[k] = '[REDACTED]';
    else if (typeof v === 'string' && SENSITIVE_PATH.test(v)) out[k] = v.replace(/[^/\\]*$/, '[REDACTED-FILE]');
    else if (typeof v === 'string' && /\b(AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36,}|sk-[A-Za-z0-9]{20,})\b/.test(v)) out[k] = '[REDACTED-SECRET]';
    else out[k] = redact(v);
  }
  return out;
}
process.stdout.write(JSON.stringify(redact(entry)) + '\n');
process.exit(0);