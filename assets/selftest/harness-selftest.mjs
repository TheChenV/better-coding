#!/usr/bin/env node
/*
 * harness-selftest.mjs — better-coding 回归套件（IP-0）
 * 随库分发（assets/selftest/），交付副本可回归。零依赖（仅 node: 内置）。
 * 用夹具 F1-F47 验证库的承重机制；新增机制必须配夹具（宁缺毋假）。
 *
 * 用法：
 *   node assets/selftest/harness-selftest.mjs [--fixture F1..F47] [--keep] [--project-root <dir>]
 * 退出码：0=全过；1=有夹具失败；2=用法/环境错误。
 *
 * 设计：在临时项目里真跑库脚本（phase-a-init / harness-verify / harness hook / contract-drift），
 *       以退出码与可观测串为判据，不靠散文自觉。失败即响亮报告，不静默跳过。
 */
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIB_ROOT = path.resolve(__dirname, '..', '..');
const SCRIPTS = path.join(LIB_ROOT, 'assets', 'templates', 'scripts');
const KERNEL = path.join(LIB_ROOT, 'assets', 'kernel');
const FIXTURES = path.join(__dirname, 'fixtures');

const argv = process.argv.slice(2);
function argVal(name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; }
const onlyFixture = argVal('--fixture');
const keep = argv.includes('--keep');
const explicitRoot = argVal('--project-root');

function run(file, args, { cwd, input, env } = {}) {
  const r = spawnSync(process.execPath, [file, ...args], {
    cwd: cwd || LIB_ROOT, input: input ?? undefined, encoding: 'utf8', timeout: 120000,
    env: env ? { ...process.env, ...env } : undefined,
  });
  return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '', err: r.error };
}
function hook(proj, sub, payload, env) {
  return run(path.join(proj, '.qoder', 'scripts', 'harness.mjs'), ['hook', sub], { cwd: proj, input: JSON.stringify(payload), env });
}
function write(p, content) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content); }
function read(p) { return fs.readFileSync(p, 'utf8'); }

const results = [];
function record(name, pass, detail) { results.push({ name, pass, detail }); console.log(`${pass ? '✓' : '✗'} ${name} — ${detail}`); }

// ── 环境门槛（退出码探活，禁止单用 command -v）──
const probe = spawnSync(process.execPath, ['-v'], { encoding: 'utf8' });
if (probe.status !== 0) { console.error('selftest: node 探活失败'); process.exit(2); }
const major = parseInt(probe.stdout.trim().replace(/^v/, '').split('.')[0], 10);
if (!(major >= 18)) { console.error(`selftest: Node ${major} < 18`); process.exit(2); }

// ── 临时项目 ──
const PROJ = explicitRoot ? path.resolve(explicitRoot) : fs.mkdtempSync(path.join(os.tmpdir(), 'bc-selftest-'));
fs.mkdirSync(PROJ, { recursive: true });
console.log(`[selftest] lib=${LIB_ROOT}\n[selftest] proj=${PROJ} node=v${major}\n`);

const want = (f) => !onlyFixture || onlyFixture === f;

try {
  /* 单夹具运行（--fixture F2..F47）时先自动完成一次阶段 A 初始化：
   * 依赖已初始化项目的夹具（如 F4 需要 .qoder/scripts/contract-drift.mjs）在独立进程里才有可测项目；
   * 全量运行时 F1 会自己执行初始化，这里跳过以免重复。 */
  if (!want('F1')) {
    const init = run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', PROJ]);
    if (!(init.code === 0 && init.stdout.includes('PHASE-A-COPY-OK'))) {
      throw new Error(`单夹具预初始化失败: exit=${init.code} ${(init.stderr || init.stdout || '').slice(0, 300)}`);
    }
  }

  // F1 阶段 A 首装
  if (want('F1')) {
    const r = run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', PROJ]);
    const ok = r.code === 0 && r.stdout.includes('PHASE-A-COPY-OK');
    const copied = (r.stdout.match(/copied=(\d+)/) || [])[1];
    record('F1 phase-a-init 首装', ok, `exit=${r.code} copied=${copied ?? '?'} token=${ok ? 'OK' : 'MISSING'}`);
  }

  // F2 校验器初态（须在干净项目上跑，先于任何 docs 产出）
  if (want('F2')) {
    const r = run(path.join(PROJ, '.qoder', 'scripts', 'harness-verify.mjs'), [], { cwd: PROJ });
    const ok = r.code === 0 && /status:\s*PASS/.test(r.stdout);
    record('F2 harness-verify 初态 PASS', ok, `exit=${r.code} ${ok ? 'PASS' : 'NOT-PASS'}`);
  }

  // F3 block-dangerous 拦截力
  if (want('F3')) {
    const danger = hook(PROJ, 'block-dangerous', { tool_name: 'Bash', tool_input: { command: 'rm -rf /' } });
    const force = hook(PROJ, 'block-dangerous', { tool_name: 'Bash', tool_input: { command: 'git push --force origin main' } });
    const safe = hook(PROJ, 'block-dangerous', { tool_name: 'Bash', tool_input: { command: 'ls -la' } });
    const ok = danger.code === 2 && force.code === 2 && safe.code === 0;
    record('F3 block-dangerous', ok, `rm-rf=${danger.code} force-push=${force.code} safe=${safe.code}（期望 2/2/0）`);
  }

  // F7 ask-card-guard 劣质卡（独立于 docs，提前跑）
  if (want('F7')) {
    const bad = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: '选哪个?', header: 'x', options: [{ label: '方案B', description: 'd1' }, { label: '方案A（推荐）', description: 'd2' }] }] } };
    const r = hook(PROJ, 'ask-card-guard', bad);
    const ok = r.code === 0 && r.stdout.includes('H11');
    record('F7 ask-card-guard 劣质卡', ok, `exit=${r.code} H11命中=${r.stdout.includes('H11')}`);
  }

  // F5 定制保护复跑
  if (want('F5')) {
    const rule = path.join(PROJ, '.qoder', 'rules', 'code-comment.md');
    const marker = '# SELFTEST-用户定制条款';
    fs.appendFileSync(rule, `\n${marker}\n`);
    const r = run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', PROJ, '--skip-panel']);
    const skipped = parseInt((r.stdout.match(/customized_skipped=(\d+)/) || [])[1] || '0', 10);
    const preserved = read(rule).includes(marker);
    const ok = r.code === 0 && skipped >= 1 && preserved;
    record('F5 定制保护', ok, `exit=${r.code} customized_skipped=${skipped} 用户条款保留=${preserved}`);
  }

  // F4 contract-drift 三态（会产出 docs，故在 F2 之后）
  if (want('F4')) {
    const cf = path.join(FIXTURES, 'contract');
    write(path.join(PROJ, 'server', 'user', 'deps.yaml'), read(path.join(cf, 'provider-deps.yaml')));
    write(path.join(PROJ, 'web', 'shop', 'deps.yaml'), read(path.join(cf, 'consumer-deps.yaml')));
    const contractPath = path.join(PROJ, 'docs', 'spec', '001-user', 'SPEC-API.yaml');
    const drift = path.join(PROJ, '.qoder', 'scripts', 'contract-drift.mjs');
    write(contractPath, read(path.join(cf, 'SPEC-API.yaml')));
    const aligned = run(drift, ['--all', '--format', 'text'], { cwd: PROJ });
    write(contractPath, read(path.join(cf, 'SPEC-API-breaking.yaml')));
    const breaking = run(drift, ['--all', '--format', 'text'], { cwd: PROJ });
    write(contractPath, read(path.join(cf, 'SPEC-API-corrupt.yaml')));
    const unreadable = run(drift, ['--all', '--format', 'text'], { cwd: PROJ });
    const ok = aligned.code === 0 && breaking.code === 1 && unreadable.code === 2;
    record('F4 contract-drift 三态', ok, `aligned=${aligned.code} breaking=${breaking.code} unreadable=${unreadable.code}（期望 0/1/2）`);
    // 还原 aligned 供后续；保留 docs 供 F6 漂移判据
    write(contractPath, read(path.join(cf, 'SPEC-API.yaml')));
  }

  // F6 漂移门（docs 产出后不同步 → sync_freshness FAIL）
  if (want('F6')) {
    // 确保有晚于 lastSyncAt 的交付物
    write(path.join(PROJ, 'docs', 'spec', '002-drift', 'SPEC-API.yaml'), 'openapi: 3.0.3\ninfo:\n  title: drift\n  version: 1.0.0\npaths: {}\n');
    const r = run(path.join(PROJ, '.qoder', 'scripts', 'harness-verify.mjs'), [], { cwd: PROJ });
    const ok = /status:\s*FAIL/.test(r.stdout) && /sync_freshness\s+FAIL/.test(r.stdout);
    record('F6 漂移门 sync_freshness FAIL', ok, `exit=${r.code} status=${/status:\s*(\w+)/.exec(r.stdout)?.[1]} sync_freshness=${/sync_freshness\s+(\w+)/.exec(r.stdout)?.[1]}`);
  }

  // F8 产物图编译（有效图，ready 正确）
  if (want('F8')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-graph-'));
    const gf = path.join(FIXTURES, 'graph');
    fs.mkdirSync(path.join(gp, 'docs'), { recursive: true });
    for (const f of fs.readdirSync(path.join(gf, 'valid'))) fs.copyFileSync(path.join(gf, 'valid', f), path.join(gp, 'docs', f));
    const r = run(path.join(KERNEL, 'graph-compile.mjs'), ['--project-root', gp, '--check']);
    const ok = r.code === 0 && r.stdout.includes('VALID') && r.stdout.includes('SPEC-BE-order');
    record('F8 产物图编译有效', ok, `exit=${r.code} ${r.stdout.trim().split('\n')[0]}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F9 追溯断链（covers 引用未声明 FR）
  if (want('F9')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-graph-'));
    const gf = path.join(FIXTURES, 'graph');
    fs.mkdirSync(path.join(gp, 'docs'), { recursive: true });
    for (const f of fs.readdirSync(path.join(gf, 'valid'))) fs.copyFileSync(path.join(gf, 'valid', f), path.join(gp, 'docs', f));
    fs.copyFileSync(path.join(gf, 'broken-covers', 'tasks.md'), path.join(gp, 'docs', 'tasks.md'));
    const r = run(path.join(KERNEL, 'graph-compile.mjs'), ['--project-root', gp, '--check']);
    const ok = r.code === 2 && r.stdout.includes('covers_undeclared');
    record('F9 追溯断链判红', ok, `exit=${r.code} covers_undeclared=${r.stdout.includes('covers_undeclared')}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F10 依赖成环
  if (want('F10')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-graph-'));
    const gf = path.join(FIXTURES, 'graph');
    fs.mkdirSync(path.join(gp, 'docs'), { recursive: true });
    for (const f of fs.readdirSync(path.join(gf, 'cycle'))) fs.copyFileSync(path.join(gf, 'cycle', f), path.join(gp, 'docs', f));
    const r = run(path.join(KERNEL, 'graph-compile.mjs'), ['--project-root', gp, '--check']);
    const ok = r.code === 2 && r.stdout.includes('acyclic');
    record('F10 依赖成环判红', ok, `exit=${r.code} acyclic=${r.stdout.includes('acyclic')}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F11 真实模板（带行内注释 frontmatter）应被正确解析且 id 空跳过（防解析器注释 bug 回归）
  if (want('F11')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-graph-'));
    const tplDir = path.join(LIB_ROOT, 'assets', 'library', 'L0-universal', 'spec-templates');
    fs.mkdirSync(path.join(gp, 'docs', 'harness-templates'), { recursive: true });
    for (const f of fs.readdirSync(tplDir)) if (f.endsWith('.md')) fs.copyFileSync(path.join(tplDir, f), path.join(gp, 'docs', 'harness-templates', f));
    const r = run(path.join(KERNEL, 'graph-compile.mjs'), ['--project-root', gp, '--check']);
    const ok = r.code === 0 && r.stdout.includes('VALID') && r.stdout.includes('0 节点');
    record('F11 模板行内注释解析+空id跳过', ok, `exit=${r.code} ${r.stdout.trim().split('\n')[0]}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // ── IP-2 确定性内核夹具 ──
  const setupGraph = () => {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-kernel-'));
    const gf = path.join(FIXTURES, 'graph');
    fs.mkdirSync(path.join(gp, 'docs'), { recursive: true });
    for (const f of fs.readdirSync(path.join(gf, 'valid'))) fs.copyFileSync(path.join(gf, 'valid', f), path.join(gp, 'docs', f));
    return gp;
  };

  // F12 kernel sync 确定性（两次输出一致，AI 未参与）
  if (want('F12')) {
    const gp = setupGraph();
    run(path.join(KERNEL, 'kernel.mjs'), ['sync', '--project-root', gp]);
    const v1 = read(path.join(gp, '.qoder', 'views', 'progress.md'));
    run(path.join(KERNEL, 'kernel.mjs'), ['sync', '--project-root', gp]);
    const v2 = read(path.join(gp, '.qoder', 'views', 'progress.md'));
    // 去掉时间戳行后比对（compiledAt 每次不同属合法）
    const strip = (s) => s.split('\n').filter(l => !l.includes('生成时间')).join('\n');
    const ok = strip(v1) === strip(v2) && v1.includes('SPEC-BE-order');
    record('F12 kernel sync 确定性', ok, `两次渲染一致=${strip(v1) === strip(v2)} 含节点=${v1.includes('SPEC-BE-order')}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F13 constitution-guard 拦宪法直写
  if (want('F13')) {
    const guard = path.join(KERNEL, 'constitution-guard.mjs');
    const blocked = run(guard, [], { input: JSON.stringify({ tool_name: 'Write', tool_input: { file_path: '/x/manifest.json' } }) });
    const allowed = run(guard, [], { input: JSON.stringify({ tool_name: 'Write', tool_input: { file_path: '/x/src/foo.js' } }) });
    const ok = blocked.code === 2 && allowed.code === 0;
    record('F13 constitution-guard', ok, `manifest=${blocked.code}(期望2) foo.js=${allowed.code}(期望0)`);
  }

  // F14 kernel next 正确
  if (want('F14')) {
    const gp = setupGraph();
    const r = run(path.join(KERNEL, 'kernel.mjs'), ['next', '--project-root', gp]);
    let next = null; try { next = JSON.parse(r.stdout).next; } catch {}
    const ok = r.code === 0 && next === 'SPEC-BE-order';
    record('F14 kernel next', ok, `exit=${r.code} next=${next}(期望 SPEC-BE-order)`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F15 kernel sync 后视图与图一致（改状态→重渲→反映，构造性无漂移）
  if (want('F15')) {
    const gp = setupGraph();
    run(path.join(KERNEL, 'kernel.mjs'), ['sync', '--project-root', gp]);
    // 把 SPEC-BE 改 approved → ready 应变 tasks-order
    const specPath = path.join(gp, 'docs', 'SPEC-BE.md');
    fs.writeFileSync(specPath, read(specPath).replace('status: draft', 'status: approved'));
    run(path.join(KERNEL, 'kernel.mjs'), ['sync', '--project-root', gp]);
    const v = read(path.join(gp, '.qoder', 'views', 'progress.md'));
    const ok = v.includes('下一步: tasks-order') && v.includes('approved');
    record('F15 视图随图更新无漂移', ok, `ready=tasks-order=${v.includes('下一步: tasks-order')} approved态=${v.includes('approved')}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F16 deviation 留痕（缺 reason 拒绝）
  if (want('F16')) {
    const gp = setupGraph();
    const ok1 = run(path.join(KERNEL, 'kernel.mjs'), ['deviation', '--project-root', gp, '--subject', 'SPEC-BE-order', '--reason', '紧急修复跳过评审']);
    const ledger = read(path.join(gp, '.qoder', 'logs', 'event-ledger.jsonl'));
    const ok2 = run(path.join(KERNEL, 'kernel.mjs'), ['deviation', '--project-root', gp, '--subject', 'x']); // 缺 reason
    const ok = ok1.code === 0 && ledger.includes('deviation') && ledger.includes('紧急修复') && ok2.code === 2;
    record('F16 deviation 留痕', ok, `留痕=${ledger.includes('deviation')} 缺reason拒绝=${ok2.code === 2}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F17 风险路由（lite/standard/full）
  if (want('F17')) {
    const k = path.join(KERNEL, 'kernel.mjs');
    const lite = JSON.parse(run(k, ['route', '--files', '3']).stdout).route;
    const std = JSON.parse(run(k, ['route', '--files', '3', '--contract']).stdout).route;
    const full = JSON.parse(run(k, ['route', '--files', '3', '--compliance']).stdout).route;
    const ok = lite === 'lite' && std === 'standard' && full === 'full';
    record('F17 风险路由', ok, `小改=${lite} 契约=${std} 合规=${full}（期望 lite/standard/full）`);
  }

  // F18 宪法对账（全原则有机器检查；缺机检判红）
  if (want('F18')) {
    const cc = path.join(KERNEL, 'constitution-check.mjs');
    const tpl = path.join(LIB_ROOT, 'assets', 'templates', 'constitution.md');
    const good = run(cc, ['--file', tpl]);
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-const-'));
    const broken = path.join(gp, 'constitution.md');
    fs.writeFileSync(broken, read(tpl).replace('| C5 | 宣称完成必须附证据 | verification-with-evidence rule |', '| C5 | 宣称完成必须附证据 | 待补 |'));
    const bad = run(cc, ['--file', broken]);
    const ok = good.code === 0 && good.stdout.includes('VALID') && bad.code === 2;
    record('F18 宪法对账', ok, `模板=${good.code}(期望0) 缺机检=${bad.code}(期望2)`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F19 archify IR 生成（产物图→合规 candidate.json）
  if (want('F19')) {
    const gp = setupGraph();
    const out = path.join(gp, '.archify', 'candidate.json');
    const r = run(path.join(KERNEL, 'archify-bridge.mjs'), ['ir-from-graph', '--project-root', gp, '--out', out]);
    let c = null; try { c = JSON.parse(read(out)); } catch {}
    const ok = r.code === 0 && c && c.schema_version === 1 && c.diagram_type === 'architecture'
      && c.components.length === 5 && c.connections.length === 4 && c.layout?.mode === 'auto';
    record('F19 archify IR 生成', ok, `exit=${r.code} 组件=${c?.components.length} 连接=${c?.connections.length} layout=${c?.layout?.mode}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F20 archify 端到端交付（条件运行：需 archify 安装；无则显式 SKIP，宁缺毋假）
  if (want('F20')) {
    const archifyRoot = process.env.ARCHIFY_ROOT || '/tmp/archify-test/.agents/skills/archify';
    if (!fs.existsSync(path.join(archifyRoot, 'bin', 'archify.mjs'))) {
      record('F20 archify 端到端', true, 'SKIP: archify 未安装（设 ARCHIFY_ROOT 指向安装目录后运行）');
    } else {
      const gp = setupGraph();
      const cand = path.join(gp, '.archify', 'candidate.json');
      run(path.join(KERNEL, 'archify-bridge.mjs'), ['ir-from-graph', '--project-root', gp, '--out', cand]);
      const html = path.join(gp, '.archify', 'architecture.html');
      const r = run(path.join(KERNEL, 'archify-bridge.mjs'), ['deliver', '--candidate', cand, '--archify-root', archifyRoot, '--workdir', path.join(gp, '.archify'), '--out', html]);
      // validate/deliver/check 三门 pass 即交付成功（browser-check 需 Chrome，可选）
      let receipt = null; try { receipt = JSON.parse(read(path.join(gp, '.archify', 'architecture.finalize-summary.json'))); } catch {}
      const gatesOk = receipt && receipt.gates && receipt.gates.validate === 'pass' && receipt.gates.deliver === 'pass';
      const ok = fs.existsSync(html) && fs.statSync(html).size > 10000 && gatesOk;
      record('F20 archify 端到端交付', ok, `HTML=${fs.existsSync(html)} 字节=${fs.existsSync(html) ? fs.statSync(html).size : 0} validate/deliver=${gatesOk}`);
      fs.rmSync(gp, { recursive: true, force: true });
    }
  }

  // F21 spec-tests（Gherkin→测试骨架，FR 回指）
  if (want('F21')) {
    const gp = setupGraph();
    fs.copyFileSync(path.join(FIXTURES, 'spec-tests', 'SPEC-BE-gherkin.md'), path.join(gp, 'docs', 'SPEC-BE.md'));
    const r = run(path.join(KERNEL, 'kernel.mjs'), ['spec-tests', 'SPEC-BE-order', '--project-root', gp]);
    const tf = path.join(gp, 'tests', 'SPEC-BE-order.test.md');
    const content = fs.existsSync(tf) ? read(tf) : '';
    const ok = r.code === 0 && content.includes('TEST-001') && content.includes('TEST-002') && content.includes('FR-001') && content.includes('库存不足');
    record('F21 spec-tests 生成', ok, `exit=${r.code} 两场景=${content.includes('TEST-002')} FR回指=${content.includes('FR-001')}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F22 独立验证守卫（生成者不评分）
  if (want('F22')) {
    const vi = path.join(KERNEL, 'verifier-independence.mjs');
    const genBlock = run(vi, ['--actor', 'generator', '--target', 'docs/order-report.md']);
    const verAllow = run(vi, ['--actor', 'verifier', '--target', 'docs/order-report.md']);
    const genCode = run(vi, ['--actor', 'generator', '--target', 'src/order.js']);
    const ok = genBlock.code === 2 && verAllow.code === 0 && genCode.code === 0;
    record('F22 独立验证守卫', ok, `生成者改报告=${genBlock.code}(期望2) 验证者=${verAllow.code}(期望0) 生成者写码=${genCode.code}(期望0)`);
  }

  // F23 instinct 沉淀（重复→置信升+阈值+人审晋升）
  if (want('F23')) {
    const gp = setupGraph();
    const k = path.join(KERNEL, 'kernel.mjs');
    const ev = JSON.stringify({ type: '返工', subject: '订单模块', detail: '金额计算错误', source: 'session' });
    run(k, ['instinct', 'collect', '--project-root', gp, '--event', ev]);
    run(k, ['instinct', 'collect', '--project-root', gp, '--event', ev]);
    run(k, ['instinct', 'collect', '--project-root', gp, '--event', ev]); // 第3次 confidence=0.7
    const list = JSON.parse(run(k, ['instinct', 'list', '--project-root', gp]).stdout);
    const promo = JSON.parse(run(k, ['instinct', 'promote', '--project-root', gp, '--id', 'INS-003']).stdout);
    const ok = list.injected.length >= 1 && list.injected[0].confidence >= 0.7 && list.cap === 6 && promo.status === 'proposed';
    record('F23 instinct 沉淀+人审', ok, `注入=${list.injected.length} 置信=${list.injected[0]?.confidence} 上限=${list.cap} 晋升态=${promo.status}(须 proposed)`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F24 度量（消费台账+图，同步滞后构造性=0）
  if (want('F24')) {
    const gp = setupGraph();
    const k = path.join(KERNEL, 'kernel.mjs');
    run(k, ['sync', '--project-root', gp]);
    run(k, ['gate', 'SPEC-BE-order', '--project-root', gp]);
    run(k, ['deviation', '--project-root', gp, '--subject', 'x', '--reason', '测试偏离']);
    const m = JSON.parse(run(k, ['metrics', '--project-root', gp]).stdout);
    const ok = m.harness.syncCount >= 1 && m.syncLag === 0 && m.graph.nodes === 5 && m.harness.deviations >= 1;
    record('F24 度量', ok, `sync=${m.harness.syncCount} 滞后=${m.syncLag} 节点=${m.graph.nodes} 偏离=${m.harness.deviations}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F25 secret 扫描
  if (want('F25')) {
    const ss = path.join(KERNEL, 'secret-scan.mjs');
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-sec-'));
    const bad = path.join(gp, 'bad.js'); fs.writeFileSync(bad, 'const key = "AKIA1234567890ABCDEF";\n');
    const clean = path.join(gp, 'clean.js'); fs.writeFileSync(clean, 'const x = 1;\n');
    const ph = path.join(gp, 'ph.js'); fs.writeFileSync(ph, 'api_key = "your-key-here"\n');
    const r1 = run(ss, ['--file', bad]), r2 = run(ss, ['--file', clean]), r3 = run(ss, ['--file', ph]);
    const ok = r1.code === 2 && r2.code === 0 && r3.code === 0;
    record('F25 secret 扫描', ok, `密钥=${r1.code}(期望2) 净=${r2.code}(期望0) 占位符=${r3.code}(期望0)`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F26 AI 提交打标
  if (want('F26')) {
    const at = path.join(KERNEL, 'ai-commit-tag.mjs');
    const untagged = run(at, ['check', '--message', 'feat: 加订单']);
    const tagged = run(at, ['tag', '--message', 'feat: 加订单', '--model', 'test-model', '--spec', 'SPEC-BE-order']).stdout;
    const checkTagged = run(at, ['check', '--message', tagged]);
    const ok = untagged.code === 1 && tagged.includes('AI-Assisted: true') && tagged.includes('AI-Spec: SPEC-BE-order') && checkTagged.code === 0;
    record('F26 AI 提交打标', ok, `未打标=${untagged.code}(期望1) 含溯源=${tagged.includes('AI-Assisted: true')} 复检=${checkTagged.code}(期望0)`);
  }

  // F27 审计脱敏
  if (want('F27')) {
    const ar = path.join(KERNEL, 'audit-redact.mjs');
    const entry = { tool: 'Bash', password: 'supersecret123', file_path: '/proj/.env', cmd: 'export TOKEN=ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij' };
    const out = run(ar, [], { input: JSON.stringify(entry) }).stdout;
    const ok = out.includes('[REDACTED]') && !out.includes('supersecret123') && !out.includes('ghp_ABCDEF');
    record('F27 审计脱敏', ok, `脱敏标记=${out.includes('[REDACTED]')} 无明文密码=${!out.includes('supersecret123')} 无明文token=${!out.includes('ghp_ABCDEF')}`);
  }

  // F28 正确安装布局（skill 装进项目 .qoder/skills/）verify 须 PASS（覆盖 ask_card_contract 自扫类假阳性）
  if (want('F28')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-install-'));
    const skillDir = path.join(gp, '.qoder', 'skills', 'better-coding');
    fs.mkdirSync(path.join(gp, '.qoder', 'skills'), { recursive: true });
    fs.cpSync(LIB_ROOT, skillDir, { recursive: true, filter: (s) => !s.includes(`${path.sep}.git`) && !s.endsWith('.git') });
    const init = run(path.join(skillDir, 'assets', 'templates', 'scripts', 'phase-a-init.mjs'), ['--project-root', gp]);
    const v = run(path.join(gp, '.qoder', 'scripts', 'harness-verify.mjs'), [], { cwd: gp });
    const ok = init.code === 0 && /status:\s*PASS/.test(v.stdout);
    const failLine = (v.stdout.match(/^\s*-\s*\w+\s+FAIL.*$/m) || [''])[0].slice(0, 80);
    record('F28 安装布局 verify PASS', ok, `init=${init.code} verify=${/status:\s*(\w+)/.exec(v.stdout)?.[1]} ${failLine}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F29 能力探针（装机实测，非快照）
  if (want('F29')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-probe-'));
    const r = run(path.join(KERNEL, 'capability-probe.mjs'), ['--project-root', gp]);
    let p = null; try { p = JSON.parse(read(path.join(gp, '.qoder', 'capability-profile.json'))); } catch {}
    const ok = r.code === 0 && p && p.node.meetsMin18 === true && p.config.projectDir === '.qoder' && typeof p.archify.available === 'boolean' && Array.isArray(p.degradation);
    record('F29 能力探针', ok, `exit=${r.code} node达标=${p?.node.meetsMin18} 项目 dir=${p?.config.projectDir} archify探测=${typeof p?.archify.available}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F30 宪法守卫接线（经 harness.mjs 子命令，注册在场+真触发）
  if (want('F30')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-guard-'));
    run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', gp]);
    const settings = read(path.join(gp, '.qoder', 'settings.json'));
    const registered = settings.includes('constitution-guard');
    const blocked = hook(gp, 'constitution-guard', { tool_name: 'Write', tool_input: { file_path: path.join(gp, 'manifest.json') } });
    const allowed = hook(gp, 'constitution-guard', { tool_name: 'Write', tool_input: { file_path: path.join(gp, 'src', 'foo.js') } });
    const ok = registered && blocked.code === 2 && allowed.code === 0;
    record('F30 宪法守卫接线', ok, `注册在场=${registered} 拦宪法=${blocked.code}(期望2) 放行普通=${allowed.code}(期望0)`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F31 端到端 SDD 旅程（capstone：全链协同）
  if (want('F31')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-journey-'));
    const k = path.join(KERNEL, 'kernel.mjs');
    const steps = [];
    // 1 初始化
    steps.push(['init', run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', gp]).code === 0]);
    // 2 铺产物（带身份证 + Gherkin）
    const gf = path.join(FIXTURES, 'graph');
    for (const f of fs.readdirSync(path.join(gf, 'valid'))) fs.copyFileSync(path.join(gf, 'valid', f), path.join(gp, 'docs', f));
    fs.copyFileSync(path.join(FIXTURES, 'spec-tests', 'SPEC-BE-gherkin.md'), path.join(gp, 'docs', 'SPEC-BE.md'));
    // 3 编译图
    steps.push(['graph', run(path.join(KERNEL, 'graph-compile.mjs'), ['--project-root', gp]).code === 0]);
    // 4 风险路由
    const route = JSON.parse(run(k, ['route', '--files', '3', '--contract']).stdout);
    steps.push(['route', route.route === 'standard']);
    // 5 导航
    const next = JSON.parse(run(k, ['next', '--project-root', gp]).stdout);
    steps.push(['next', next.next === 'SPEC-BE-order']);
    // 6 可执行规格
    run(k, ['spec-tests', 'SPEC-BE-order', '--project-root', gp]);
    steps.push(['spec-tests', fs.existsSync(path.join(gp, 'tests', 'SPEC-BE-order.test.md'))]);
    // 7 确定性同步
    run(k, ['sync', '--project-root', gp]);
    steps.push(['sync', fs.existsSync(path.join(gp, '.qoder', 'views', 'progress.md'))]);
    // 8 度量
    const m = JSON.parse(run(k, ['metrics', '--project-root', gp]).stdout);
    steps.push(['metrics', m.graph.nodes === 5 && m.syncLag === 0]);
    // 9 archify IR
    run(path.join(KERNEL, 'archify-bridge.mjs'), ['ir-from-graph', '--project-root', gp, '--out', path.join(gp, '.archify', 'c.json')]);
    let ir = null; try { ir = JSON.parse(read(path.join(gp, '.archify', 'c.json'))); } catch {}
    steps.push(['archify-ir', ir && ir.components.length === 5]);
    const failed = steps.filter(s => !s[1]).map(s => s[0]);
    const ok = failed.length === 0;
    record('F31 端到端 SDD 旅程', ok, ok ? 'init→graph→route→next→spec-tests→sync→metrics→archify 全链协同' : `失败步: ${failed.join(',')}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F32 接线判据负向（追溯断链 → harness-verify traceability_integrity FAIL）
  if (want('F32')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-neg-'));
    run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', gp]);
    write(path.join(gp, 'docs', 'prd', 'PRD-x.md'), '---\nid: PRD-x\nkind: prd\nstatus: approved\nversion: 1.0.0\nrequirements: [FR-001]\nsource: t\n---\n# PRD\n');
    write(path.join(gp, 'docs', 'spec', 'tasks-x.md'), '---\nid: tasks-x\nkind: tasks\nstatus: draft\nversion: 0.1.0\nrequires: [PRD-x]\ncovers: [FR-999]\nsource: t\n---\n# tasks\n');
    const v = run(path.join(gp, '.qoder', 'scripts', 'harness-verify.mjs'), [], { cwd: gp });
    const ok = /traceability_integrity\s+FAIL/.test(v.stdout) && /status:\s*FAIL/.test(v.stdout);
    record('F32 追溯判据拦截力', ok, `traceability_integrity=${/traceability_integrity\s+(\w+)/.exec(v.stdout)?.[1]} 整体=${/status:\s*(\w+)/.exec(v.stdout)?.[1]}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F33 契约破坏性差异（隐式 breaking：删操作/新增必填/删枚举）
  if (want('F33')) {
    const cb = path.join(KERNEL, 'contract-break.mjs');
    const cf = path.join(FIXTURES, 'contract-break');
    const compat = run(cb, ['--base', path.join(cf, 'base.json'), '--head', path.join(cf, 'head-compatible.json'), '--json']);
    const brk = run(cb, ['--base', path.join(cf, 'base.json'), '--head', path.join(cf, 'head-breaking.json'), '--json']);
    let bd = null; try { bd = JSON.parse(brk.stdout); } catch {}
    const kinds = (bd?.breaking || []).map(b => b.kind);
    const ok = compat.code === 0 && brk.code === 1
      && kinds.includes('operation_removed') && kinds.includes('required_param_added') && kinds.includes('enum_value_removed');
    record('F33 契约破坏性差异', ok, `兼容=${compat.code}(期望0) 破坏=${brk.code}(期望1) 类型=${kinds.join(',')}`);
  }

  // F34 能力探针版本化复核（--compare 漂移检测）
  if (want('F34')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-cmp-'));
    const cp = path.join(KERNEL, 'capability-probe.mjs');
    const prof = path.join(gp, '.qoder', 'capability-profile.json');
    run(cp, ['--project-root', gp]);
    const same = run(cp, ['--project-root', gp, '--compare', prof]);
    // 篡改 prev 副本制造漂移
    const prevCopy = path.join(gp, 'prev.json');
    const p = JSON.parse(read(prof)); p.node.major = 16; fs.writeFileSync(prevCopy, JSON.stringify(p));
    const drift = run(cp, ['--project-root', gp, '--compare', prevCopy]);
    const ok = same.stdout.includes('IDENTICAL') && drift.stdout.includes('DRIFT') && drift.stdout.includes('nodeMajor');
    record('F34 能力探针复核', ok, `相同=${same.stdout.includes('IDENTICAL')} 漂移=${drift.stdout.includes('DRIFT')}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F35 kernel visualize（archify 维护可视化；条件运行）
  if (want('F35')) {
    const archifyRoot = process.env.ARCHIFY_ROOT || '/tmp/archify-test/.agents/skills/archify';
    if (!fs.existsSync(path.join(archifyRoot, 'bin', 'archify.mjs'))) {
      record('F35 kernel visualize', true, 'SKIP: archify 未安装（宁缺毋假）');
    } else {
      const gp = setupGraph();
      const r = run(path.join(KERNEL, 'kernel.mjs'), ['visualize', '--project-root', gp, '--archify-root', archifyRoot]);
      const html = path.join(gp, 'docs', 'architecture.html');
      const ok = r.code === 0 && fs.existsSync(html) && fs.statSync(html).size > 10000;
      record('F35 kernel visualize', ok, `exit=${r.code} HTML=${fs.existsSync(html)} 字节=${fs.existsSync(html) ? fs.statSync(html).size : 0}`);
      fs.rmSync(gp, { recursive: true, force: true });
    }
  }

  // F36 kernel sync-profile（机械位确定性写入+语义保留）
  if (want('F36')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-prof-'));
    run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', gp]);
    const pp = path.join(gp, '.qoder', 'harness-profile.json');
    const before = JSON.parse(read(pp));
    write(path.join(gp, 'docs', 'prd', 'MRD-x.md'), '# MRD\n');
    write(path.join(gp, 'docs', 'prd', 'PRD-x.md'), '# PRD\n');
    write(path.join(gp, 'docs', 'arch', 'ARCH-x.md'), '# ARCH\n');
    const r = run(path.join(KERNEL, 'kernel.mjs'), ['sync-profile', '--project-root', gp]);
    const after = JSON.parse(read(pp));
    const ok = r.code === 0 && after.maturity.mrd === true && after.maturity.prd === true && after.maturity.arch === true
      && after.sync.lastSyncSource === 'kernel' && after.skillVersion === before.skillVersion;
    record('F36 sync-profile 机械位', ok, `maturity=${JSON.stringify(after.maturity)} 来源=${after.sync.lastSyncSource} 语义保留=${after.skillVersion === before.skillVersion}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F37 archify 可视化判据（自包含 PASS / 外部引用 FAIL）
  if (want('F37')) {
    const archifyRoot = process.env.ARCHIFY_ROOT || '/tmp/archify-test/.agents/skills/archify';
    if (!fs.existsSync(path.join(archifyRoot, 'bin', 'archify.mjs'))) {
      record('F37 archify 可视化判据', true, 'SKIP: archify 未安装');
    } else {
      const gp = setupGraph();
      run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', gp]);
      run(path.join(KERNEL, 'kernel.mjs'), ['visualize', '--project-root', gp, '--archify-root', archifyRoot]);
      const html = path.join(gp, 'docs', 'architecture.html');
      const v1 = run(path.join(gp, '.qoder', 'scripts', 'harness-verify.mjs'), [], { cwd: gp });
      const pass1 = /architecture_visual_valid\s+PASS/.test(v1.stdout);
      fs.appendFileSync(html, '\n<script src="https://evil.example/x.js"></script>\n');
      const v2 = run(path.join(gp, '.qoder', 'scripts', 'harness-verify.mjs'), [], { cwd: gp });
      const fail2 = /architecture_visual_valid\s+FAIL/.test(v2.stdout);
      const ok = pass1 && fail2;
      record('F37 archify 可视化判据', ok, `自包含PASS=${pass1} 外部引用FAIL=${fail2}`);
      fs.rmSync(gp, { recursive: true, force: true });
    }
  }

  // F38 kernel sync 一站式编排（--profile --archify）
  if (want('F38')) {
    const archifyRoot = process.env.ARCHIFY_ROOT || '/tmp/archify-test/.agents/skills/archify';
    const hasArchify = fs.existsSync(path.join(archifyRoot, 'bin', 'archify.mjs'));
    const gp = setupGraph();
    run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', gp]);
    write(path.join(gp, 'docs', 'prd', 'MRD-x.md'), '# MRD\n');
    const args = ['sync', '--project-root', gp, '--profile'];
    if (hasArchify) args.push('--archify', '--archify-root', archifyRoot);
    const r = run(path.join(KERNEL, 'kernel.mjs'), args);
    const prof = JSON.parse(read(path.join(gp, '.qoder', 'harness-profile.json')));
    const progressOk = fs.existsSync(path.join(gp, '.qoder', 'views', 'progress.md'));
    const profileOk = prof.maturity.mrd === true && prof.sync.lastSyncSource === 'kernel';
    const archOk = !hasArchify || fs.existsSync(path.join(gp, 'docs', 'architecture.html'));
    const ok = r.code === 0 && progressOk && profileOk && archOk;
    record('F38 sync 一站式编排', ok, `进度=${progressOk} 机械位=${profileOk} 架构图=${archOk}${hasArchify ? '' : '(archify SKIP)'}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F39 面板退役（archify 接管：新鲜让位 PASS / 滞后 FAIL）
  if (want('F39')) {
    const archifyRoot = process.env.ARCHIFY_ROOT || '/tmp/archify-test/.agents/skills/archify';
    if (!fs.existsSync(path.join(archifyRoot, 'bin', 'archify.mjs'))) {
      record('F39 面板退役 archify 接管', true, 'SKIP: archify 未安装');
    } else {
      const gp = setupGraph();
      run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', gp]);
      const archFile = path.join(gp, 'docs', 'arch', 'ARCH-x.md');
      write(archFile, '# ARCH\n');
      run(path.join(KERNEL, 'kernel.mjs'), ['visualize', '--project-root', gp, '--archify-root', archifyRoot]);
      const v1 = run(path.join(gp, '.qoder', 'scripts', 'harness-verify.mjs'), [], { cwd: gp });
      const freshPass = /panel_topo_lag\s+PASS/.test(v1.stdout) && /archify 接管/.test(v1.stdout);
      // 制造滞后：ARCH 改到未来
      const future = new Date(Date.now() + 864e5);
      fs.utimesSync(archFile, future, future);
      const v2 = run(path.join(gp, '.qoder', 'scripts', 'harness-verify.mjs'), [], { cwd: gp });
      const staleFail = /panel_topo_lag\s+FAIL/.test(v2.stdout);
      const ok = freshPass && staleFail;
      record('F39 面板退役 archify 接管', ok, `新鲜让位PASS=${freshPass} 滞后FAIL=${staleFail}`);
      fs.rmSync(gp, { recursive: true, force: true });
    }
  }

  // F40 变异采样（mutation score + 源文件还原）
  if (want('F40')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-mut-'));
    const mf = path.join(FIXTURES, 'mutation');
    fs.copyFileSync(path.join(mf, 'calc.js'), path.join(gp, 'calc.js'));
    fs.copyFileSync(path.join(mf, 'test.js'), path.join(gp, 'test.js'));
    const original = read(path.join(gp, 'calc.js'));
    const r = run(path.join(KERNEL, 'mutation-sample.mjs'), ['--source', path.join(gp, 'calc.js'), '--test-cmd', 'node test.js', '--project-root', gp]);
    const score = parseFloat((r.stdout.match(/mutation_score=([\d.]+)/) || [])[1] || '0');
    const restored = read(path.join(gp, 'calc.js')) === original;
    const ok = r.code === 0 && score > 0 && restored;
    record('F40 变异采样', ok, `score=${score} 源还原=${restored}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F41 运行时契约一致性（conformance：一致→0 / 偏离→1）
  if (want('F41')) {
    const cf = path.join(FIXTURES, 'conformance');
    const cc = path.join(KERNEL, 'contract-conformance.mjs');
    const sleep = (ms) => spawnSync(process.execPath, ['-e', `setTimeout(()=>{},${ms})`]);
    const startServer = (script, port) => {
      const proc = spawn(process.execPath, [path.join(cf, script), String(port)], { stdio: 'ignore' });
      for (let i = 0; i < 50; i++) {
        const probe = spawnSync(process.execPath, ['-e', `fetch('http://127.0.0.1:${port}/users/1').then(()=>process.exit(0)).catch(()=>process.exit(1))`], { timeout: 2000 });
        if (probe.status === 0) break;
        sleep(100);
      }
      return proc;
    };
    const good = startServer('server-good.js', 8199);
    const r1 = run(cc, ['--spec', path.join(cf, 'spec.json'), '--base-url', 'http://127.0.0.1:8199']);
    good.kill();
    const bad = startServer('server-bad.js', 8198);
    const r2 = run(cc, ['--spec', path.join(cf, 'spec.json'), '--base-url', 'http://127.0.0.1:8198']);
    bad.kill();
    const ok = r1.code === 0 && r2.code === 1;
    record('F41 运行时契约一致性', ok, `一致=${r1.code}(期望0) 偏离=${r2.code}(期望1)`);
  }

  // F42 DORA 四键本地推导
  if (want('F42')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-dora-'));
    run(path.join(SCRIPTS, 'phase-a-init.mjs'), ['--project-root', gp]);
    const ledger = path.join(gp, '.qoder', 'logs', 'event-ledger.jsonl');
    const day = 864e5, t0 = Date.now() - 14 * day;
    const lines = [];
    for (let i = 0; i < 4; i++) lines.push(JSON.stringify({ ts: new Date(t0 + i * 4 * day).toISOString(), actor: 'kernel', action: 'deploy', subject: 'app', result: i === 2 ? 'fail' : 'ok' }));
    fs.writeFileSync(ledger, lines.join('\n') + '\n');
    const pp = path.join(gp, '.qoder', 'harness-profile.json');
    const prof = JSON.parse(read(pp));
    prof.incidents = [{ id: 'INC-1', openedAt: new Date(t0).toISOString(), closedAt: new Date(t0 + 2 * 36e5).toISOString() }];
    fs.writeFileSync(pp, JSON.stringify(prof));
    const r = run(path.join(KERNEL, 'kernel.mjs'), ['dora', '--project-root', gp]);
    let rep = null; try { rep = JSON.parse(r.stdout); } catch {}
    const ok = r.code === 0 && rep && rep.dora.changeFailureRate === 0.25 && rep.dora.deploymentFrequency === 2.33 && rep.dora.timeToRestoreService === 2;
    record('F42 DORA 四键', ok, `失败率=${rep?.dora.changeFailureRate} 频率=${rep?.dora.deploymentFrequency} MTTR=${rep?.dora.timeToRestoreService}`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F43 DORA lead time（git commit→deploy 推导）
  if (want('F43')) {
    const gp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-lead-'));
    const git = (args) => spawnSync('git', args, { cwd: gp, encoding: 'utf8' });
    git(['init', '-q']);
    git(['config', 'user.email', 'test@example.com']);
    git(['config', 'user.name', 'Test']);
    write(path.join(gp, 'a.txt'), 'x\n');
    git(['add', '.']);
    git(['commit', '-q', '-m', 'init']);
    const ledger = path.join(gp, '.qoder', 'logs', 'event-ledger.jsonl');
    fs.mkdirSync(path.dirname(ledger), { recursive: true });
    fs.writeFileSync(ledger, JSON.stringify({ ts: new Date(Date.now() + 2 * 36e5).toISOString(), actor: 'kernel', action: 'deploy', subject: 'app', result: 'ok' }) + '\n');
    const r = run(path.join(KERNEL, 'kernel.mjs'), ['dora', '--project-root', gp]);
    let rep = null; try { rep = JSON.parse(r.stdout); } catch {}
    const lead = rep?.dora.leadTimeForChanges;
    const ok = r.code === 0 && typeof lead === 'number' && lead >= 1.9 && lead <= 2.1;
    record('F43 DORA lead time', ok, `leadTime=${lead}h（期望≈2）`);
    fs.rmSync(gp, { recursive: true, force: true });
  }

  // F44 EARS 需求语法校验（中英五句式）
  if (want('F44')) {
    const el = path.join(KERNEL, 'ears-lint.mjs');
    const ef = path.join(FIXTURES, 'ears');
    const kinds = ['ubiquitous', 'event', 'state', 'unwanted', 'optional'];
    const five = (d) => d && kinds.every(k => (d.counts[k] || 0) >= 1);
    const good = run(el, ['--file', path.join(ef, 'good.md'), '--json']);
    const zh = run(el, ['--file', path.join(ef, 'good-zh.md'), '--json']);
    const bad = run(el, ['--file', path.join(ef, 'bad.md'), '--json']);
    let gd = null, zd = null, bd = null; try { gd = JSON.parse(good.stdout); zd = JSON.parse(zh.stdout); bd = JSON.parse(bad.stdout); } catch {}
    const ok = good.code === 0 && five(gd) && zh.code === 0 && five(zd) && bad.code === 1 && bd.nonConforming.length >= 1;
    record('F44 EARS 校验', ok, `EN五句式=${five(gd)} ZH五句式=${five(zd)} conforming=${good.code}/${zh.code}(期望0/0) 模糊拦截=${bad.code}(期望1)`);
  }

  // F45 ui-ux 数据台账一致（source-audit 正/负向）
  if (want('F45')) {
    const audit = path.join(KERNEL, 'source-audit.mjs');
    const pos = run(audit, ['--check', '--section', 'uiux', '--skill-root', LIB_ROOT]);
    const td = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-f45-'));
    try {
      fs.cpSync(path.join(LIB_ROOT, 'assets', 'library', 'L0-universal', 'skills', 'ui-ux-pro-max'), path.join(td, 'assets', 'library', 'L0-universal', 'skills', 'ui-ux-pro-max'), { recursive: true });
      fs.cpSync(path.join(LIB_ROOT, 'manifest.json'), path.join(td, 'manifest.json'));
      fs.cpSync(path.join(LIB_ROOT, 'sources.lock.json'), path.join(td, 'sources.lock.json'));
      const provP = path.join(td, 'assets', 'library', 'L0-universal', 'skills', 'ui-ux-pro-max', 'data-provenance.json');
      const pj = JSON.parse(fs.readFileSync(provP, 'utf8'));
      pj.verification.csvDataRows['styles.csv'] = 999;
      fs.writeFileSync(provP, JSON.stringify(pj));
      const neg = run(audit, ['--check', '--section', 'uiux', '--skill-root', td]);
      const ok = pos.code === 0 && neg.code === 1 && /styles\.csv/.test((neg.stdout || '') + (neg.stderr || ''));
      record('F45 ui-ux 数据台账一致', ok, `正=exit${pos.code} 负=exit${neg.code}(期望1) 拦截=${/styles\.csv/.test((neg.stdout||'')+(neg.stderr||''))}`);
    } finally { fs.rmSync(td, { recursive: true, force: true }); }
  }

  // F46 来源锁覆盖与新鲜度（source-audit 正/负向）
  if (want('F46')) {
    const audit = path.join(KERNEL, 'source-audit.mjs');
    const pos = run(audit, ['--check', '--section', 'provenance', '--skill-root', LIB_ROOT]);
    const td = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-f46-'));
    try {
      fs.cpSync(path.join(LIB_ROOT, 'manifest.json'), path.join(td, 'manifest.json'));
      fs.cpSync(path.join(LIB_ROOT, 'sources.lock.json'), path.join(td, 'sources.lock.json'));
      const lp = path.join(td, 'sources.lock.json');
      const lj = JSON.parse(fs.readFileSync(lp, 'utf8'));
      lj.sources.superpowers.reviewedAt = '2020-01-01';
      fs.writeFileSync(lp, JSON.stringify(lj));
      const neg = run(audit, ['--check', '--section', 'provenance', '--skill-root', td]);
      const hit = /过期|reviewedAt/.test((neg.stdout || '') + (neg.stderr || ''));
      const ok = pos.code === 0 && neg.code === 1 && hit;
      record('F46 来源锁覆盖与新鲜度', ok, `正=exit${pos.code} 负=exit${neg.code}(期望1) 拦截过期=${hit}`);
    } finally { fs.rmSync(td, { recursive: true, force: true }); }
  }

  // F47 对话记录镜像 conversation-log（记录/脱敏/幂等/兜底/关闭/30 天清理/防撞名）
  if (want('F47')) {
    const logDir = path.join(PROJ, '.qoder', 'logs', 'conversation');
    const td = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-f47-'));
    try {
      const transcript = path.join(td, 'transcript.jsonl');
      const sid = 'sess-1234567890abcdef';
      write(transcript, [
        { type: 'user', timestamp: '2026-12-31T10:00:00Z', message: { role: 'user', content: '帮我看看配置 "password": "hunter2" password: string token: plainsecret123 私钥 -----BEGIN PRIVATE KEY-----MIIEtest-----END PRIVATE KEY----- 链接 postgres://admin:supersecret@db.local/app 令牌 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.signature123' } },
        { type: 'assistant', timestamp: '2026-12-31T10:00:01Z', message: { content: [{ type: 'text', text: '好的，开始检查。' }, { type: 'tool_use', id: 't1', name: 'Read', input: { file_path: '/x/a.txt' } }] } },
        { type: 'user', timestamp: '2026-12-31T10:00:02Z', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok done', is_error: false }] } },
        { type: 'assistant', timestamp: '2026-12-31T10:00:03Z', message: { content: [{ type: 'text', text: '检查完成。' }] } },
      ].map(x => JSON.stringify(x)).join('\n') + '\n');
      const baseEvt = { transcript_path: transcript, session_id: sid, cwd: PROJ, model: 'm1', hook_event_name: 'Stop' };
      const r1 = hook(PROJ, 'conversation-log', baseEvt);
      const mdFiles1 = fs.existsSync(logDir) ? fs.readdirSync(logDir).filter(n => n.endsWith('.md')) : [];
      const mdPath = mdFiles1.length ? path.join(logDir, mdFiles1[0]) : '';
      const md1 = mdPath ? read(mdPath) : '';
      const clean = r1.code === 0 && r1.stdout === '' && r1.stderr === '' && md1.includes('轮 1') && md1.includes('Read') && md1.includes('检查完成')
        && md1.includes('password: string') && !md1.includes('hunter2') && !md1.includes('supersecret') && !md1.includes('plainsecret123')
        && !md1.includes('MIIEtest') && !md1.includes('signature123');
      const size1 = mdPath ? fs.statSync(mdPath).size : -1;
      const r2 = hook(PROJ, 'conversation-log', baseEvt);
      const size2 = mdPath ? fs.statSync(mdPath).size : -2;
      fs.appendFileSync(transcript, JSON.stringify({ type: 'user', timestamp: '2026-12-31T10:05:00Z', message: { role: 'user', content: '第二轮' } }) + '\n');
      const r3 = hook(PROJ, 'conversation-log', { ...baseEvt, hook_event_name: 'UserPromptSubmit' });
      const size3 = mdPath ? fs.statSync(mdPath).size : -3;
      fs.appendFileSync(transcript, JSON.stringify({ type: 'assistant', timestamp: '2026-12-31T10:05:02Z', message: { content: [{ type: 'text', text: '继续处理' }] } }) + '\n');
      const r4 = hook(PROJ, 'conversation-log', baseEvt);
      const md4 = mdPath ? read(mdPath) : '';
      fs.appendFileSync(transcript, JSON.stringify({ type: 'user', timestamp: '2026-12-31T10:06:00Z', message: { role: 'user', content: '关闭测试' } }) + '\n');
      const rOff = hook(PROJ, 'conversation-log', baseEvt, { CONVERSATION_LOG: 'off' });
      const mdOff = mdPath ? read(mdPath) : '';
      const oldMd = path.join(logDir, '2020-01-01_old.md');
      write(oldMd, '# old\n');
      const oldTime = new Date(Date.now() - 31 * 86400 * 1000);
      fs.utimesSync(oldMd, oldTime, oldTime);
      const oldState = path.join(logDir, '.state', 'oldstate.json');
      write(oldState, '{}');
      fs.utimesSync(oldState, oldTime, oldTime);
      const rPrune = hook(PROJ, 'conversation-log', baseEvt);
      const pruned = !fs.existsSync(oldMd) && !fs.existsSync(oldState);
      const t2 = path.join(td, 'transcript2.jsonl');
      write(t2, JSON.stringify({ type: 'user', timestamp: '2026-12-31T10:07:00Z', message: { role: 'user', content: '第二个会话' } }) + '\n');
      const r5 = hook(PROJ, 'conversation-log', { transcript_path: t2, session_id: 'sess-1234567890ZZZZ', cwd: PROJ, model: 'm1', hook_event_name: 'Stop' });
      const mdFiles2 = fs.existsSync(logDir) ? fs.readdirSync(logDir).filter(n => n.endsWith('.md')) : [];
      const noCollision = mdFiles2.length >= 2 && mdFiles2.some(n => read(path.join(logDir, n)).includes('第二个会话')) && !md1.includes('第二个会话');
      const rNoPath = hook(PROJ, 'conversation-log', { cwd: PROJ });
      const rBadPath = hook(PROJ, 'conversation-log', { transcript_path: path.join(td, 'nope.jsonl'), cwd: PROJ });
      const quietBad = rNoPath.code === 0 && rNoPath.stdout === '' && rNoPath.stderr === '' && rBadPath.code === 0 && rBadPath.stdout === '' && rBadPath.stderr === '';
      const ok = clean && r2.code === 0 && size2 === size1 && r3.code === 0 && size3 === size1 && r4.code === 0
        && md4.includes('轮 2') && md4.includes('继续处理') && rOff.code === 0 && rOff.stdout === '' && mdOff === md4
        && rPrune.code === 0 && pruned && r5.code === 0 && noCollision && quietBad;
      record('F47 conversation-log 记录镜像', ok, `首记=${clean} 幂等=${size2 === size1} 兜底=${md4.includes('轮 2')} 关闭=${mdOff === md4} 清理=${pruned} 防撞名=${noCollision} 静默=${quietBad}`);
    } finally { fs.rmSync(td, { recursive: true, force: true }); }
  }
} catch (e) {
  record('EXCEPTION', false, String(e && e.stack || e));
} finally {
  if (!keep && !explicitRoot) { try { fs.rmSync(PROJ, { recursive: true, force: true }); } catch {} }
}

const failed = results.filter(r => !r.pass);
console.log(`\n[selftest] ${results.length - failed.length}/${results.length} 夹具通过`);
if (failed.length) { console.log('[selftest] status: FAIL'); for (const f of failed) console.log(`  ✗ ${f.name}: ${f.detail}`); process.exit(1); }
console.log('[selftest] status: PASS');
process.exit(0);