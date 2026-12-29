#!/usr/bin/env node
/*
 * kernel.mjs — 确定性内核状态机（IP-2 核心）
 * 机械事务（导航/同步/记账/门禁/偏离）由代码做，AI 只管写内容、永不记账。
 * 读产物图驱动；视图是图的投影；事件台账 append-only。零依赖。
 *
 * 子命令：
 *   kernel next      --project-root <dir>            读图输出下一步 + 最小 scoped prompt 指针
 *   kernel sync      --project-root <dir>            确定性再生视图（不经 AI）+ 记台账
 *   kernel gate <id> --project-root <dir>            跑该节点确定性门禁
 *   kernel record    --project-root <dir> --action <a> --subject <s> --result <r> [--reason <x>]
 *   kernel deviation --project-root <dir> --subject <s> --reason <x>   登记 AI 偏离
 * 退出码：0=成功；1=门禁失败；2=用法/校验错误。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const cmd = argv[0];
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const projRoot = path.resolve(argVal('--project-root') || process.cwd());
const GRAPH = path.join(projRoot, '.qoder', 'artifact-graph.json');
const LEDGER = path.join(projRoot, '.qoder', 'logs', 'event-ledger.jsonl');
const VIEWS = path.join(projRoot, '.qoder', 'views');

function compile() {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'graph-compile.mjs'), '--project-root', projRoot], { encoding: 'utf8' });
  if (r.status !== 0) { console.error('[kernel] 图编译失败:\n' + (r.stdout || '') + (r.stderr || '')); process.exit(2); }
  return JSON.parse(fs.readFileSync(GRAPH, 'utf8'));
}
function ledger(entry) {
  fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
  fs.appendFileSync(LEDGER, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n');
}

// 确定性渲染进度视图（图的投影，代码生成，AI 不参与）
function renderProgress(graph) {
  const rows = graph.nodes.map(n => `| ${n.id} | ${n.kind} | ${n.status} | ${n.version} | ${(n.requires || []).join(', ') || '—'} |`);
  const mermaid = ['graph TD'];
  for (const n of graph.nodes) for (const r of (n.requires || [])) mermaid.push(`  ${r.replace(/[^A-Za-z0-9]/g, '_')} --> ${n.id.replace(/[^A-Za-z0-9]/g, '_')}`);
  return [
    '# 项目进度视图（内核确定性生成，勿手改）',
    '',
    `> 生成时间: ${graph.compiledAt} ｜ 来源: artifact-graph.json (sha ${graph.sourceSha.slice(0, 12)})`,
    `> 下一步: ${graph.ready.join(', ') || '无（全部 approved 或待补依赖）'}`,
    '',
    '| 产物 | 类型 | 状态 | 版本 | 依赖 |',
    '|------|------|------|------|------|',
    ...rows,
    '',
    '```mermaid',
    ...mermaid,
    '```',
    '',
  ].join('\n');
}

if (cmd === 'next') {
  const g = compile();
  const nextId = g.ready[0] || null;
  const node = nextId ? g.nodes.find(n => n.id === nextId) : null;
  const out = { next: nextId, kind: node?.kind || null, requires: node?.requires || [], covers: node?.covers || [],
    promptHint: node ? `按 ${node.kind} 模板撰写 ${node.id}；上游已就绪: ${(node.requires || []).join(', ')}；验收覆盖: ${(node.covers || []).join(', ') || '待填'}` : '无就绪节点' };
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

if (cmd === 'sync') {
  const g = compile();
  fs.mkdirSync(VIEWS, { recursive: true });
  const view = renderProgress(g);
  fs.writeFileSync(path.join(VIEWS, 'progress.md'), view);
  ledger({ actor: 'kernel', action: 'sync', subject: 'artifact-graph', result: 'ok', evidence: `views/progress.md sha=${g.sourceSha.slice(0, 12)} nodes=${g.nodes.length}` });
  console.log(`[kernel] sync: ${g.nodes.length} 节点 → views/progress.md（确定性，AI 未参与）ready=[${g.ready.join(',')}]`);
  // 一站式编排（增量）：--profile 再生 profile 机械位；--archify 驱动 archify 维护架构图
  const self = path.join(__dirname, 'kernel.mjs');
  if (argv.includes('--profile')) {
    const r = spawnSync(process.execPath, [self, 'sync-profile', '--project-root', projRoot], { encoding: 'utf8' });
    process.stdout.write(r.stdout || ''); if (r.status !== 0) process.exit(r.status);
  }
  if (argv.includes('--archify')) {
    const r = spawnSync(process.execPath, [self, 'visualize', '--project-root', projRoot, ...(argVal('--archify-root') ? ['--archify-root', argVal('--archify-root')] : [])], { encoding: 'utf8', timeout: 180000 });
    process.stdout.write(r.stdout || ''); if (r.status !== 0) process.exit(r.status);
  }
  process.exit(0);
}

if (cmd === 'gate') {
  const id = argv[1];
  const g = compile();
  const node = g.nodes.find(n => n.id === id);
  if (!node) { console.error(`[kernel] gate: 未知节点 ${id}`); process.exit(2); }
  // 确定性门：图校验已过（compile 成功）+ 该节点 covers 追溯有效（compile 已校验）
  const checks = [
    { name: 'graph_valid', pass: g.errors.length === 0 },
    { name: 'requires_approved', pass: (node.requires || []).every(r => g.nodes.find(x => x.id === r)?.status === 'approved') },
    { name: 'status_valid', pass: ['draft', 'review', 'approved', 'superseded'].includes(node.status) },
  ];
  const failed = checks.filter(c => !c.pass);
  ledger({ actor: 'kernel', action: 'gate', subject: id, result: failed.length ? 'fail' : 'pass', evidence: checks.map(c => `${c.name}=${c.pass}`).join(',') });
  for (const c of checks) console.log(`  ${c.pass ? '✓' : '✗'} ${c.name}`);
  console.log(`[kernel] gate ${id}: ${failed.length ? 'FAIL' : 'PASS'}`);
  process.exit(failed.length ? 1 : 0);
}

if (cmd === 'record') {
  const action = argVal('--action'), subject = argVal('--subject'), result = argVal('--result'), reason = argVal('--reason');
  if (!action || !subject || !result) { console.error('[kernel] record 需 --action --subject --result'); process.exit(2); }
  ledger({ actor: argVal('--actor') || 'ai', action, subject, result, reason: reason || undefined });
  console.log(`[kernel] record: ${action} ${subject} ${result}`);
  process.exit(0);
}

if (cmd === 'deviation') {
  const subject = argVal('--subject'), reason = argVal('--reason');
  if (!subject || !reason) { console.error('[kernel] deviation 需 --subject --reason（偏离必须留痕）'); process.exit(2); }
  ledger({ actor: 'ai', action: 'deviation', subject, result: 'logged', reason });
  console.log(`[kernel] deviation 已留痕: ${subject} — ${reason}`);
  process.exit(0);
}

if (cmd === 'spec-tests') {
  // 可执行规格（IP-4）：从 SPEC 的 Gherkin 验收标准生成测试骨架，FR 编号回指
  const id = argv[1];
  const g = compile();
  const node = g.nodes.find(n => n.id === id);
  if (!node) { console.error(`[kernel] spec-tests: 未知节点 ${id}`); process.exit(2); }
  const docPath = path.join(projRoot, node.path);
  if (!fs.existsSync(docPath)) { console.error(`[kernel] spec-tests: 文档不存在 ${docPath}`); process.exit(2); }
  const text = fs.readFileSync(docPath, 'utf8');
  // 提取 Gherkin 场景（Given/When/Then 或 假如/当/那么），按 Scenario 分组
  const lines = text.split(/\r?\n/);
  const scenarios = [];
  let cur = null;
  for (const line of lines) {
    const sm = line.match(/^\s*(?:Scenario|场景)[:：]\s*(.*)$/i);
    if (sm) { cur = { name: sm[1].trim(), steps: [] }; scenarios.push(cur); continue; }
    const step = line.match(/^\s*(Given|When|Then|And|假如|当|那么|并且)\s+(.*)$/i);
    if (step && cur) cur.steps.push({ kw: step[1], text: step[2].trim() });
  }
  const covers = node.covers || [];
  const outDir = path.join(projRoot, 'tests');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${id}.test.md`);
  const body = [
    `# 测试骨架: ${id}（内核从 Gherkin 确定性生成）`,
    `> 覆盖需求: ${covers.join(', ') || '待填'} ｜ 场景数: ${scenarios.length}`,
    '',
    ...scenarios.flatMap((s, i) => [
      `## TEST-${String(i + 1).padStart(3, '0')}: ${s.name}`,
      `- covers: ${covers.join(', ') || '待填'}`,
      ...s.steps.map(st => `- ${st.kw} ${st.text}`),
      `- [ ] 断言待实现（生成者不评分，由 independent-verifier 验证）`,
      '',
    ]),
  ].join('\n');
  fs.writeFileSync(outFile, body);
  ledger({ actor: 'kernel', action: 'spec-tests', subject: id, result: 'ok', evidence: `${scenarios.length} 场景 → tests/${id}.test.md` });
  console.log(`[kernel] spec-tests ${id}: ${scenarios.length} 场景 → tests/${id}.test.md（covers=${covers.join(',')}）`);
  process.exit(0);
}

if (cmd === 'instinct') {
  // 知识沉淀（IP-5）：失败/返工事件 → 候选 instinct（置信分+来源+有效期），人审后才晋升
  const RECORDS = path.join(projRoot, '.qoder', 'records', 'instincts.jsonl');
  const sub = argv[1];
  fs.mkdirSync(path.dirname(RECORDS), { recursive: true });
  const all = fs.existsSync(RECORDS) ? fs.readFileSync(RECORDS, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  if (sub === 'collect') {
    let ev; try { ev = JSON.parse(argVal('--event') || '{}'); } catch { console.error('[kernel] instinct collect 需 --event <json>'); process.exit(2); }
    if (!ev.type || !ev.subject) { console.error('[kernel] instinct 需 event.type + event.subject'); process.exit(2); }
    const prior = all.filter(i => i.type === ev.type).length;
    const confidence = Math.min(0.9, 0.5 + 0.1 * prior); // 同类重复→置信升
    const inst = { id: `INS-${String(all.length + 1).padStart(3, '0')}`, type: ev.type, subject: ev.subject, detail: ev.detail || '', confidence, source: ev.source || 'session', ts: new Date().toISOString(), expiry: new Date(Date.now() + 90 * 864e5).toISOString(), status: 'candidate' };
    fs.appendFileSync(RECORDS, JSON.stringify(inst) + '\n');
    console.log(`[kernel] instinct ${inst.id} type=${inst.type} confidence=${confidence.toFixed(2)} status=candidate（待人审晋升）`);
    process.exit(0);
  }
  if (sub === 'list') {
    const eligible = all.filter(i => i.confidence >= 0.7 && i.status === 'candidate').sort((a, b) => b.confidence - a.confidence).slice(0, 6); // 阈值0.7 上限6
    console.log(JSON.stringify({ injected: eligible, total: all.length, cap: 6, threshold: 0.7 }, null, 2));
    process.exit(0);
  }
  if (sub === 'promote') {
    const id = argVal('--id');
    const inst = all.find(i => i.id === id);
    if (!inst) { console.error(`[kernel] instinct promote: 未知 ${id}`); process.exit(2); }
    // 只产出提案，不自动落规则（记忆≠策略，人审晋升）
    const proposal = { action: 'propose-rule', causedBy: inst.id, type: inst.type, draft: `针对 ${inst.subject} 的约束（置信 ${inst.confidence}）`, status: 'proposed', note: '须人审合并后才落 rules/，AI 不得自动晋升' };
    console.log(JSON.stringify(proposal, null, 2));
    process.exit(0);
  }
  console.error('[kernel] instinct 需 collect|list|promote'); process.exit(2);
}

if (cmd === 'metrics') {
  // 度量（IP-8）：消费事件台账 + 图 → 周报数据
  const entries = fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  const count = (a) => entries.filter(e => e.action === a).length;
  const gateFail = entries.filter(e => e.action === 'gate' && e.result === 'fail').length;
  const gatePass = entries.filter(e => e.action === 'gate' && e.result === 'pass').length;
  let graph = { nodes: [], ready: [] };
  if (fs.existsSync(GRAPH)) graph = JSON.parse(fs.readFileSync(GRAPH, 'utf8'));
  const statusDist = {};
  for (const n of graph.nodes) statusDist[n.status] = (statusDist[n.status] || 0) + 1;
  const report = {
    generatedAt: new Date().toISOString(),
    harness: { syncCount: count('sync'), gatePass, gateFail, gateInterceptRate: gatePass + gateFail ? +(gateFail / (gatePass + gateFail)).toFixed(2) : 0, deviations: count('deviation'), specTests: count('spec-tests') },
    graph: { nodes: graph.nodes.length, ready: graph.ready, statusDist },
    syncLag: 0, // 构造性：视图是图的投影，kernel sync 代码生成，无 AI 漂移
    note: 'DORA/Core4 需外部交付数据接入；此处为 harness 专属指标',
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

if (cmd === 'sync-profile') {
  // 提案 6 基础：内核确定性再生 profile 机械位（maturity 从磁盘事实推导 + sync 时间戳），保留语义字段。
  // 增量能力，不动 auto-finalize；两者都从磁盘推导故一致（幂等）。AI 不再手写机械位。
  const profilePath = path.join(projRoot, '.qoder', 'harness-profile.json');
  if (!fs.existsSync(profilePath)) { console.error('[kernel] sync-profile: profile 不存在（先初始化）'); process.exit(2); }
  const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
  const has = (glob) => {
    const dir = path.join(projRoot, glob.dir);
    if (!fs.existsSync(dir)) return false;
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).some(e => e.isDirectory() ? walk(path.join(d, e.name)) : glob.re.test(e.name));
    return walk(dir);
  };
  profile.maturity = profile.maturity || {};
  profile.maturity.mrd = has({ dir: 'docs/prd', re: /^MRD.*\.md$/i });
  profile.maturity.prd = has({ dir: 'docs/prd', re: /^PRD.*\.md$/i });
  profile.maturity.arch = has({ dir: 'docs/arch', re: /^ARCH.*\.md$/i });
  profile.sync = profile.sync || {};
  profile.sync.lastSyncAt = new Date().toISOString();
  profile.sync.lastSyncSource = 'kernel';
  fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2));
  ledger({ actor: 'kernel', action: 'sync-profile', subject: 'harness-profile', result: 'ok', evidence: `maturity=${JSON.stringify(profile.maturity)}` });
  console.log(`[kernel] sync-profile: maturity=${JSON.stringify(profile.maturity)} lastSyncAt=${profile.sync.lastSyncAt}（机械位由内核确定性写入）`);
  process.exit(0);
}

if (cmd === 'visualize') {
  // IP-6：archify 维护可视化——从产物图经 archify 原子再生架构图（增量，archify 缺席则跳过）
  const g = compile();
  if (!g.nodes.length) { console.log('[kernel] visualize: 图为空（无带身份证交付物），跳过'); process.exit(0); }
  // 发现 archify 安装位
  const home = os.homedir();
  const candidates = [
    argVal('--archify-root'), process.env.ARCHIFY_ROOT,
    path.join(projRoot, '.qoder', 'skills', 'archify'),
    path.join(projRoot, '.agents', 'skills', 'archify'),
    path.join(home, '.qoder-cn', 'skills', 'archify'),
    path.join(home, '.qoder', 'skills', 'archify'),
  ].filter(Boolean);
  const archifyRoot = candidates.find(p => fs.existsSync(path.join(p, 'bin', 'archify.mjs')));
  if (!archifyRoot) { console.log('[kernel] visualize: SKIP archify 未安装（宁缺毋假；装后自动启用）'); process.exit(0); }
  const bridge = path.join(__dirname, 'archify-bridge.mjs');
  const workdir = path.join(projRoot, '.archify');
  fs.mkdirSync(workdir, { recursive: true });
  const cand = path.join(workdir, 'candidate.json');
  const ir = spawnSync(process.execPath, [bridge, 'ir-from-graph', '--project-root', projRoot, '--out', cand], { encoding: 'utf8' });
  if (ir.status !== 0) { console.error('[kernel] visualize: IR 生成失败\n' + (ir.stdout || '')); process.exit(2); }
  const html = path.join(projRoot, 'docs', 'architecture.html');
  const del = spawnSync(process.execPath, [bridge, 'deliver', '--candidate', cand, '--archify-root', archifyRoot, '--workdir', workdir, '--out', html], { encoding: 'utf8', timeout: 180000 });
  let receipt = null; try { receipt = JSON.parse(fs.readFileSync(path.join(path.dirname(html), 'architecture.finalize-summary.json'), 'utf8')); } catch {}
  const gatesOk = receipt && receipt.gates && receipt.gates.validate === 'pass' && receipt.gates.deliver === 'pass';
  ledger({ actor: 'kernel', action: 'visualize', subject: 'architecture', result: gatesOk ? 'ok' : 'fail', evidence: `archify gates validate/deliver=${gatesOk} html=${html}` });
  console.log(`[kernel] visualize: archify 交付 ${html} gates=${gatesOk ? 'PASS' : 'FAIL'}（原子+last-good+哈希回执）`);
  process.exit(gatesOk ? 0 : 1);
}

if (cmd === 'dora') {
  // IP-8 度量看板：DORA 四键从本地事件台账 + incidents 推导（无需外部源；数据不足如实报 insufficient）
  const entries = fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  let profile = {}; try { profile = JSON.parse(fs.readFileSync(path.join(projRoot, '.qoder', 'harness-profile.json'), 'utf8')); } catch {}
  const incidents = profile.incidents || [];
  const deploys = entries.filter(e => e.action === 'deploy');
  const failedDeploys = deploys.filter(e => e.result === 'fail');
  // 时间跨度（首末事件）
  const times = entries.map(e => Date.parse(e.ts)).filter(t => !isNaN(t)).sort((a, b) => a - b);
  const spanDays = times.length >= 2 ? (times[times.length - 1] - times[0]) / 864e5 : 0;
  const weeks = spanDays / 7;
  const deployFrequency = weeks > 0 ? +(deploys.length / weeks).toFixed(2) : null; // 次/周
  const changeFailureRate = deploys.length ? +(failedDeploys.length / deploys.length).toFixed(2) : null;
  // MTTR：incidents 带 openedAt/closedAt 才算
  const resolved = incidents.filter(i => i.openedAt && i.closedAt);
  const mttrHours = resolved.length ? +(resolved.reduce((s, i) => s + (Date.parse(i.closedAt) - Date.parse(i.openedAt)), 0) / resolved.length / 36e5).toFixed(2) : null;
  // lead time：需 git（commit→deploy），此处从 ledger 的 spec-tests→deploy 间隔近似
  // lead time：git commit→deploy（本地 git 历史推导；无 git/无 deploy 如实标 insufficient）
  let leadTimeForChanges = 'insufficient（需 git 历史 + deploy 事件）';
  if (deploys.length) {
    const gl = spawnSync('git', ['log', '--format=%ct'], { cwd: projRoot, encoding: 'utf8' });
    if (gl.status === 0) {
      const commits = gl.stdout.trim().split('\n').map(s => parseInt(s, 10) * 1000).filter(t => !isNaN(t)).sort((a, b) => a - b);
      const leads = [];
      for (const d of deploys) {
        const dt = Date.parse(d.ts);
        const prior = commits.filter(c => c <= dt);
        if (prior.length) leads.push(dt - prior[prior.length - 1]); // 最近一次 commit→deploy
      }
      if (leads.length) leadTimeForChanges = +(leads.reduce((a, b) => a + b, 0) / leads.length / 36e5).toFixed(2); // 小时
    }
  }
  const report = {
    generatedAt: new Date().toISOString(),
    dora: {
      deploymentFrequency: deployFrequency ?? 'insufficient（需跨时间 deploy 事件）',
      leadTimeForChanges,
      changeFailureRate: changeFailureRate ?? 'insufficient（无 deploy 事件）',
      timeToRestoreService: mttrHours ?? 'insufficient（需 incidents 带 openedAt/closedAt）',
    },
    basis: { deployEvents: deploys.length, failedDeploys: failedDeploys.length, incidents: incidents.length, resolvedIncidents: resolved.length, spanDays: +spanDays.toFixed(1) },
    note: 'DORA 四键本地推导框架；lead time 接 git 历史后补全。数据不足如实标 insufficient，不编造。',
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

if (cmd === 'route') {
  // 风险自适应路由（IP-3）：按四维算风险分 → spike/lite/standard/full
  const files = parseInt(argVal('--files') || '1', 10);
  const contract = argv.includes('--contract');       // 改公共契约
  const compliance = argv.includes('--compliance');   // 合规敏感（认证/支付/PII）
  const novelty = argv.includes('--novelty');         // 新领域/不可逆
  const spike = argv.includes('--spike');
  let route, why;
  if (spike) { route = 'spike'; why = '探索性限时试验，须产决策记录'; }
  else if (compliance) { route = 'full'; why = '合规敏感域，走全链+追加检查'; }
  else if (contract && files > 10) { route = 'full'; why = '改公共契约且爆炸半径大'; }
  else if (contract) { route = 'standard'; why = '改公共契约，须契约门禁+consumer discovery'; }
  else if (novelty) { route = 'standard'; why = '新领域/不可逆，须规格+验证'; }
  else if (files <= 5) { route = 'lite'; why = '小改且无契约/合规/新颖度风险，一页规格+测试'; }
  else { route = 'standard'; why = '常规功能，规格→计划→任务→实现→验证'; }
  const out = { route, risk: { files, contract, compliance, novelty }, why };
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

console.error('用法: kernel.mjs next|sync|gate <id>|record|deviation|route --project-root <dir>');
process.exit(2);