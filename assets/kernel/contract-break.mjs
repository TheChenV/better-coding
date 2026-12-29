#!/usr/bin/env node
/*
 * contract-break.mjs — OpenAPI 破坏性差异检测（IP-4 契约三层第二层）
 * 补 semver 声明层查不出的隐式 breaking：删路径/删操作/新增必填参数/删枚举值/删成功响应码。
 * 对比 base/head 两份 OpenAPI（JSON）。退出码：0=无破坏；1=有破坏；2=用法/解析错。
 * 用法：node contract-break.mjs --base <base.json> --head <head.json> [--json]
 * 注：YAML 契约需先转 JSON（或经 contract-drift 集成调用）；本件聚焦结构差异判定。
 */
import fs from 'node:fs';
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const basePath = argVal('--base'), headPath = argVal('--head');
if (!basePath || !headPath) { console.error('[contract-break] 需 --base <json> --head <json>'); process.exit(2); }
let base, head;
try { base = JSON.parse(fs.readFileSync(basePath, 'utf8')); head = JSON.parse(fs.readFileSync(headPath, 'utf8')); }
catch (e) { console.error('[contract-break] 解析失败: ' + e.message); process.exit(2); }

const breaking = [];
const bp = base.paths || {}, hp = head.paths || {};
const METHODS = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options'];
for (const p of Object.keys(bp)) {
  if (!(p in hp)) { breaking.push({ kind: 'path_removed', path: p }); continue; }
  for (const m of METHODS) {
    const bo = bp[p][m], ho = hp[p][m];
    if (bo && !ho) { breaking.push({ kind: 'operation_removed', path: p, method: m }); continue; }
    if (!bo || !ho) continue;
    // 新增必填参数
    const bParams = bo.parameters || [], hParams = ho.parameters || [];
    for (const hp2 of hParams) {
      if (hp2.required && !bParams.some(x => x.name === hp2.name && x.in === hp2.in)) {
        breaking.push({ kind: 'required_param_added', path: p, method: m, param: hp2.name });
      }
    }
    // 删成功响应码
    const bResp = Object.keys(bo.responses || {}).filter(c => /^2/.test(c));
    const hResp = new Set(Object.keys(ho.responses || {}));
    for (const c of bResp) if (!hResp.has(c)) breaking.push({ kind: 'success_response_removed', path: p, method: m, code: c });
  }
}
// 删枚举值（components.schemas 递归）
function walkEnum(b, h, trail) {
  if (!b || typeof b !== 'object' || !h || typeof h !== 'object') return;
  if (Array.isArray(b.enum) && Array.isArray(h.enum)) {
    for (const v of b.enum) if (!h.enum.includes(v)) breaking.push({ kind: 'enum_value_removed', schema: trail, value: v });
  }
  for (const k of Object.keys(b)) if (k in h) walkEnum(b[k], h[k], trail ? `${trail}.${k}` : k);
}
walkEnum(base.components?.schemas, head.components?.schemas, 'components.schemas');

if (argv.includes('--json')) { console.log(JSON.stringify({ breaking, count: breaking.length }, null, 2)); }
else {
  if (breaking.length) { console.log('[contract-break] 破坏性变更:'); for (const b of breaking) console.log('  ✗ ' + JSON.stringify(b)); }
  console.log(`[contract-break] status: ${breaking.length ? 'BREAKING' : 'COMPATIBLE'} (${breaking.length} 处)`);
}
process.exit(breaking.length ? 1 : 0);