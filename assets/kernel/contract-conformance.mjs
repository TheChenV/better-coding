#!/usr/bin/env node
/*
 * contract-conformance.mjs — 运行时契约一致性（IP-4 契约三层第三层）
 * 拿真实 API 响应对照 OpenAPI 契约：状态码须在声明内 + 响应体类型合 schema。抓实现偏离契约。
 * 用法：node contract-conformance.mjs --spec <openapi.json> --base-url <url> [--json]
 * 退出码：0=一致；1=有偏离；2=用法/连接错。
 */
import fs from 'node:fs';
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const specPath = argVal('--spec'), baseUrl = (argVal('--base-url') || '').replace(/\/$/, '');
if (!specPath || !baseUrl) { console.error('[conformance] 需 --spec <json> --base-url <url>'); process.exit(2); }
let spec; try { spec = JSON.parse(fs.readFileSync(specPath, 'utf8')); } catch (e) { console.error('[conformance] spec 解析失败: ' + e.message); process.exit(2); }

function typeOf(v) { return Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v; }
function checkSchema(value, schema, trail) {
  const errs = [];
  if (!schema) return errs;
  if (schema.type) {
    const t = typeOf(value);
    const ok = schema.type === 'integer' ? (t === 'number' && Number.isInteger(value)) : schema.type === 'number' ? t === 'number' : t === schema.type;
    if (!ok) errs.push(`${trail}: 期望 ${schema.type} 实得 ${t}`);
  }
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${trail}: 值 ${JSON.stringify(value)} 不在枚举 ${JSON.stringify(schema.enum)}`);
  if (schema.type === 'object' && schema.properties && typeOf(value) === 'object') {
    for (const req of (schema.required || [])) if (!(req in value)) errs.push(`${trail}: 缺必填字段 ${req}`);
    for (const [k, sub] of Object.entries(schema.properties)) if (k in value) errs.push(...checkSchema(value[k], sub, `${trail}.${k}`));
  }
  if (schema.type === 'array' && schema.items && typeOf(value) === 'array') {
    value.forEach((it, i) => errs.push(...checkSchema(it, schema.items, `${trail}[${i}]`)));
  }
  return errs;
}

const violations = [];
const paths = spec.paths || {};
const ops = [];
for (const [p, methods] of Object.entries(paths)) {
  for (const [m, op] of Object.entries(methods)) {
    if (m === 'get' && op.responses) ops.push({ p, m, op });
  }
}
(async () => {
  for (const { p, op } of ops) {
    const url = baseUrl + p.replace(/\{[^}]+\}/g, '1'); // 路径参数填样例值
    let resp;
    try { resp = await fetch(url, { signal: AbortSignal.timeout(10000) }); }
    catch (e) { violations.push({ path: p, kind: 'connect_error', detail: String(e.message || e) }); continue; }
    const declared = Object.keys(op.responses || {});
    const statusOk = declared.includes(String(resp.status)) || declared.includes('default');
    if (!statusOk) violations.push({ path: p, kind: 'undeclared_status', detail: `实得 ${resp.status} 声明 ${declared.join(',')}` });
    const respSpec = op.responses[String(resp.status)] || op.responses['default'];
    const schema = respSpec?.content?.['application/json']?.schema;
    if (schema) {
      let body; try { body = await resp.json(); } catch { violations.push({ path: p, kind: 'non_json', detail: '响应非 JSON 但契约声明 application/json' }); continue; }
      const errs = checkSchema(body, schema, p);
      for (const e of errs) violations.push({ path: p, kind: 'schema_violation', detail: e });
    }
  }
  if (argv.includes('--json')) console.log(JSON.stringify({ violations, count: violations.length, checked: ops.length }, null, 2));
  else {
    if (violations.length) { console.log('[conformance] 契约偏离:'); for (const v of violations) console.log(`  ✗ ${v.path} ${v.kind}: ${v.detail}`); }
    console.log(`[conformance] status: ${violations.length ? 'DRIFT' : 'CONFORMANT'}（检 ${ops.length} 操作，${violations.length} 偏离）`);
  }
  process.exit(violations.length ? 1 : 0);
})();