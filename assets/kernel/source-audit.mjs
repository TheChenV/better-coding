#!/usr/bin/env node
/*
 * source-audit.mjs — 来源锁与上游资产一致性审计（v9.14.0，WP-1）
 * 离线模式（默认）：校验 sources.lock.json 结构/新鲜度/覆盖 + ui-ux-pro-max 数据台账与磁盘一致。
 * 在线模式（--check-upstream）：用 git ls-remote 对比锁定 main commit 与上游当前 main，只报告不阻断。
 *
 * 用法：
 *   node source-audit.mjs --check [--section all|provenance|uiux] [--skill-root <dir>] [--json]
 *   node source-audit.mjs --check-upstream [--fail-on-drift] [--skill-root <dir>]
 * 退出码：0=通过；1=校验失败/（--fail-on-drift 时）漂移；2=用法/环境/网络错误
 */
import fs from 'node:fs';
import path from 'node:path';
import cp from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const checkUpstream = argv.includes('--check-upstream');
const doCheck = argv.includes('--check') || !checkUpstream;
const failOnDrift = argv.includes('--fail-on-drift');
const asJson = argv.includes('--json');
const section = argVal('--section') || 'all';
const skillRoot = path.resolve(argVal('--skill-root') || path.resolve(__dirname, '..', '..'));

const problems = [];
const details = [];
function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); }
  catch (e) { problems.push(`JSON 读取失败 ${p}: ${e.message}`); return null; }
}
function readText(p) { try { return fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''); } catch { return null; } }
function walkFiles(dir) {
  const out = [];
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...walkFiles(p)); else if (e.isFile()) out.push(p);
    }
  } catch { /* 空/缺失目录 */ }
  return out;
}
function parseCsv(text) {
  const rows = []; let row = [], field = '', inQ = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); field = ''; rows.push(row); row = []; }
    else if (ch !== '\r') field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => !(r.length === 1 && r[0] === ''));
}
function daysSince(dateStr) {
  const t = Date.parse(String(dateStr) + 'T00:00:00Z');
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86400000);
}

const lockPath = path.join(skillRoot, 'sources.lock.json');
const manifestPath = path.join(skillRoot, 'manifest.json');

function checkProvenance() {
  if (!fs.existsSync(lockPath)) { problems.push(`缺少 sources.lock.json（${lockPath}）`); return; }
  const lock = readJson(lockPath); if (!lock) return;
  const manifest = fs.existsSync(manifestPath) ? readJson(manifestPath) : null;
  if (!manifest) { problems.push('无法读取 manifest.json（来源覆盖对账需要）'); return; }
  const maxAge = lock.policy?.maxReviewAgeDays ?? 180;
  const sources = lock.sources || {};
  let oldest = 0, oldestId = '';
  for (const [id, s] of Object.entries(sources)) {
    const days = daysSince(s?.reviewedAt);
    if (days === null) { problems.push(`source ${id}: reviewedAt 缺失/非法`); continue; }
    if (days > maxAge || days < -1) problems.push(`source ${id}: reviewedAt=${s.reviewedAt} 过期（${days} 天 > ${maxAge}）`);
    if (!oldestId || days > oldest) { oldest = days; oldestId = id; }
    if (id === 'original') continue;
    if (s.status === 'unverifiable') {
      if (!s.note || typeof s.note !== 'string') problems.push(`source ${id}: status=unverifiable 必须有 note`);
      continue;
    }
    if (!s.repo || typeof s.repo !== 'string') problems.push(`source ${id}: 缺 repo`);
    if (!/^[0-9a-f]{40}$/.test(String(s.commit || ''))) problems.push(`source ${id}: commit 非 40 位十六进制`);
  }
  const expectedRules = [...(manifest.components?.L0?.rules || []), 'harness-continuous-sync'];
  const expectedSkills = manifest.components?.L0?.skills || [];
  const mappedRules = lock.assets?.rules || {};
  const mappedSkills = lock.assets?.skills || {};
  for (const r of expectedRules) if (!(r in mappedRules)) problems.push(`assets.rules 缺 ${r}`);
  for (const r of Object.keys(mappedRules)) if (!expectedRules.includes(r)) problems.push(`assets.rules 多余 ${r}`);
  for (const s of expectedSkills) if (!(s in mappedSkills)) problems.push(`assets.skills 缺 ${s}`);
  for (const s of Object.keys(mappedSkills)) if (!expectedSkills.includes(s)) problems.push(`assets.skills 多余 ${s}`);
  for (const [group, map] of [['rules', mappedRules], ['skills', mappedSkills]]) {
    for (const [name, refs] of Object.entries(map)) {
      for (const ref of [].concat(refs)) if (!(ref in sources)) problems.push(`assets.${group}.${name} 引用未知 source: ${ref}`);
    }
  }
  for (const [dep, ref] of Object.entries(lock.assets?.dependencies || {})) {
    if (!(dep in (manifest.dependencies || {}))) problems.push(`assets.dependencies.${dep} 不在 manifest.dependencies`);
    if (typeof ref !== 'string' || !(ref in sources)) problems.push(`assets.dependencies.${dep} 引用未知 source: ${ref}`);
  }
  details.push(`sources=${Object.keys(sources).length}, rules=${Object.keys(mappedRules).length}/${expectedRules.length}, skills=${Object.keys(mappedSkills).length}/${expectedSkills.length}, oldestReview=${oldestId}:${oldest}d`);
}

function checkUiux() {
  const uiRel = 'assets/library/L0-universal/skills/ui-ux-pro-max';
  const uiDir = path.join(skillRoot, ...uiRel.split('/'));
  if (!fs.existsSync(uiDir)) { problems.push(`缺少 ui-ux-pro-max skill 目录: ${uiDir}`); return; }
  const provPath = path.join(uiDir, 'data-provenance.json');
  const prov = readJson(provPath); if (!prov) return;
  const manifest = fs.existsSync(manifestPath) ? readJson(manifestPath) : null;
  const lock = fs.existsSync(lockPath) ? readJson(lockPath) : null;

  const absorbed = Array.isArray(prov.absorbedFiles) ? prov.absorbedFiles : [];
  const diskFiles = walkFiles(uiDir).map(p => path.relative(uiDir, p).split(path.sep).join('/'));
  const diskSet = new Set(diskFiles);
  const expectedDisk = new Set([...absorbed, 'data-provenance.json']);
  const missing = [...expectedDisk].filter(f => !diskSet.has(f));
  const extra = [...diskSet].filter(f => !expectedDisk.has(f));
  if (missing.length) problems.push(`磁盘缺少 absorbedFiles: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}`);
  if (extra.length) problems.push(`磁盘多出未登记文件: ${extra.slice(0, 5).join(', ')}${extra.length > 5 ? '…' : ''}`);

  const mA = manifest?.absorbedFrom?.['ui-ux-pro-max']?.absorbedFiles;
  if (!Array.isArray(mA)) problems.push('manifest.absorbedFrom.ui-ux-pro-max.absorbedFiles 缺失');
  else {
    const sA = new Set(mA), sP = new Set(absorbed);
    const onlyM = [...sA].filter(x => !sP.has(x)), onlyP = [...sP].filter(x => !sA.has(x));
    if (onlyM.length || onlyP.length) problems.push(`manifest 与 data-provenance 的 absorbedFiles 不一致（仅 manifest: ${onlyM.slice(0, 3)}；仅 provenance: ${onlyP.slice(0, 3)}）`);
  }

  const ver = prov.verification || {};
  const dataDir = path.join(uiDir, 'data');
  const topEntries = fs.existsSync(dataDir) ? fs.readdirSync(dataDir, { withFileTypes: true }) : [];
  const topFiles = topEntries.filter(e => e.isFile()).map(e => e.name);
  const hasStacksDir = topEntries.some(e => e.isDirectory() && e.name === 'stacks');
  if (ver.dataTopLevelFiles !== topFiles.length) problems.push(`verification.dataTopLevelFiles=${ver.dataTopLevelFiles} ≠ 磁盘 ${topFiles.length}`);
  if (ver.dataTopLevelEntriesIncludingStacksDir !== (topFiles.length + (hasStacksDir ? 1 : 0))) problems.push(`verification.dataTopLevelEntriesIncludingStacksDir=${ver.dataTopLevelEntriesIncludingStacksDir} ≠ 磁盘 ${topFiles.length + (hasStacksDir ? 1 : 0)}`);
  const deriv = Array.isArray(ver.dataTopLevelLocalDerivativeFiles) ? ver.dataTopLevelLocalDerivativeFiles : [];
  for (const f of deriv) if (!fs.existsSync(path.join(uiDir, ...f.split('/')))) problems.push(`派生文件不存在: ${f}`);
  if (typeof ver.dataTopLevelFilesFromUpstreamVerbatim === 'number' && ver.dataTopLevelFilesFromUpstreamVerbatim !== topFiles.length - deriv.length) {
    problems.push(`verification.dataTopLevelFilesFromUpstreamVerbatim=${ver.dataTopLevelFilesFromUpstreamVerbatim} ≠ ${topFiles.length - deriv.length}`);
  }
  const stacks = fs.existsSync(path.join(dataDir, 'stacks')) ? fs.readdirSync(path.join(dataDir, 'stacks')).filter(f => f.endsWith('.csv')) : [];
  if (ver.dataStacksCount !== stacks.length) problems.push(`verification.dataStacksCount=${ver.dataStacksCount} ≠ 磁盘 ${stacks.length}`);

  for (const [name, expectedN] of Object.entries(ver.csvDataRows || {})) {
    const fp = path.join(dataDir, name);
    if (!fs.existsSync(fp)) { problems.push(`csvDataRows 指向的文件不存在: data/${name}`); continue; }
    const rows = parseCsv(readText(fp) || '');
    const n = Math.max(0, rows.length - 1);
    if (n !== expectedN) problems.push(`csvDataRows ${name}: 记 ${expectedN} ≠ 实际 ${n}`);
  }
  const stylePath = path.join(dataDir, 'styles.csv');
  if (fs.existsSync(stylePath)) {
    const rows = parseCsv(readText(stylePath) || '');
    const header = rows[0] || [];
    const idx = header.indexOf('Status');
    if (idx < 0) problems.push('styles.csv 缺 Status 列');
    else {
      const cnt = { active: 0, supplemental: 0, deprecated: 0 };
      for (const r of rows.slice(1)) { const v = (r[idx] || '').trim(); if (v in cnt) cnt[v]++; }
      const want = ver.stylesStatusBreakdown || {};
      for (const k of ['active', 'supplemental', 'deprecated']) if (cnt[k] !== want[k]) problems.push(`stylesStatusBreakdown.${k}: 记 ${want[k]} ≠ 实际 ${cnt[k]}`);
    }
  }
  const lockCommit = lock?.sources?.['ui-ux-pro-max']?.commit;
  if (lockCommit && prov.upstreamCommit !== lockCommit) problems.push(`upstreamCommit=${prov.upstreamCommit} ≠ sources.lock ${lockCommit}`);
  details.push(`files=${diskFiles.length}, absorbed=${absorbed.length}, stacks=${stacks.length}, upstreamCommit=${String(prov.upstreamCommit || '').slice(0, 10)}`);
}

if (doCheck) {
  if (!['all', 'provenance', 'uiux'].includes(section)) {
    console.error(`source-audit: 未知 --section ${section}`);
    process.exit(2);
  }
  if (section === 'all' || section === 'provenance') checkProvenance();
  if (section === 'all' || section === 'uiux') checkUiux();
  const ok = problems.length === 0;
  if (asJson) console.log(JSON.stringify({ ok, section, details, problems }, null, 2));
  else {
    console.log(`[source-audit] ${ok ? 'PASS' : 'FAIL'} (section=${section}) ${details.join(' | ')}`);
    for (const p of problems.slice(0, 20)) console.log(`  - ${p}`);
    if (problems.length > 20) console.log(`  … 共 ${problems.length} 项`);
  }
  process.exit(ok ? 0 : 1);
}

if (checkUpstream) {
  const lock = fs.existsSync(lockPath) ? readJson(lockPath) : null;
  if (!lock) { console.error('[source-audit] 无法读取 sources.lock.json'); process.exit(2); }
  let drift = 0, errs = 0;
  for (const [id, s] of Object.entries(lock.sources || {})) {
    if (!s.repo || s.status === 'unverifiable' || id === 'original') continue;
    if (s.ref && s.ref !== 'main') { console.log(`[source-audit] ${id}: SKIP ref=${s.ref}（非 main 不参与漂移对比）`); continue; }
    const r = cp.spawnSync('git', ['ls-remote', `https://github.com/${s.repo}.git`, 'refs/heads/main'], { encoding: 'utf8', timeout: 30000 });
    if (r.status !== 0) { console.log(`[source-audit] ${id}: ERROR 查询失败`); errs++; continue; }
    const cur = (r.stdout || '').trim().split(/\s+/)[0] || '';
    if (cur === s.commit) console.log(`[source-audit] ${id}: IDENTICAL ${cur.slice(0, 10)}`);
    else { console.log(`[source-audit] ${id}: DRIFT locked=${String(s.commit).slice(0, 10)} current=${cur.slice(0, 10)}`); drift++; }
  }
  process.exit(errs ? 2 : (drift && failOnDrift ? 1 : 0));
}
process.exit(2);
