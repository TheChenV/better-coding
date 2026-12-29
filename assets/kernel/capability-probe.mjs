#!/usr/bin/env node
/*
 * capability-probe.mjs — 平台能力探针（IP-8，解决"平台事实快照过期"）
 * 装机时真跑探测当前环境能力，而非信过期快照。输出 capability-profile.json。
 * 探测：Node 版本/平台/配置目录（.qoder vs .qoder-cn）/archify 在场（含 .agents/skills 兼容来源）/hooks 事件支持。
 * 用法：node capability-probe.mjs --project-root <dir> [--out <file>]
 * 退出码：0=成功（探测结果如实，含 unavailable）。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const projRoot = path.resolve(argVal('--project-root') || process.cwd());
const out = argVal('--out') || path.join(projRoot, '.qoder', 'capability-profile.json');

// Node 探活（退出码，禁 command -v）
const nv = spawnSync(process.execPath, ['-v'], { encoding: 'utf8' });
const nodeVersion = nv.status === 0 ? nv.stdout.trim() : null;
const nodeMajor = nodeVersion ? parseInt(nodeVersion.replace(/^v/, '').split('.')[0], 10) : 0;

// 配置目录探测（CN .qoder-cn vs 国际 .qoder；项目级恒 .qoder）
const home = os.homedir();
const userConfigDir = fs.existsSync(path.join(home, '.qoder-cn')) ? '.qoder-cn'
  : fs.existsSync(path.join(home, '.qoder')) ? '.qoder'
  : (process.env.QODER_CONFIG_DIR || '.qoder');

// archify 在场探测（多安装位置）
const archifyCandidates = [
  path.join(projRoot, '.qoder', 'skills', 'archify'),
  path.join(projRoot, '.agents', 'skills', 'archify'), // CLI 1.1.11 起默认开启的兼容来源
  path.join(home, userConfigDir, 'skills', 'archify'),
  path.join(home, '.qoder-cn', 'skills', 'archify'),
  path.join(home, '.qoder', 'skills', 'archify'),
];
const archifyPath = archifyCandidates.find(p => fs.existsSync(path.join(p, 'bin', 'archify.mjs'))) || null;

// hooks 事件支持（读 settings.json 已注册事件；CLI 29 / IDE 12 差异需形态实测）
let registeredEvents = [];
const settingsPath = path.join(projRoot, '.qoder', 'settings.json');
if (fs.existsSync(settingsPath)) {
  try { registeredEvents = Object.keys(JSON.parse(fs.readFileSync(settingsPath, 'utf8')).hooks || {}); } catch {}
}

const profile = {
  probedAt: new Date().toISOString(),
  platform: process.platform,
  node: { version: nodeVersion, major: nodeMajor, meetsMin18: nodeMajor >= 18 },
  config: { projectDir: '.qoder', userDir: userConfigDir, cn: userConfigDir === '.qoder-cn' },
  archify: { available: !!archifyPath, path: archifyPath },
  hooks: { registeredEvents, note: 'App 27 / CLI 29 / IDE 12 事件，InstructionsLoaded/asyncRewake 在 IDE 侧可用性需形态实测' },
  compat: { agentsSkillsDir: fs.existsSync(path.join(projRoot, '.agents', 'skills')) },
  degradation: archifyPath ? [] : ['archify 未安装：可视化降级自建面板或引导安装（npx -y skills@latest add https://archify.si --skill archify --skill archify-pr --agent qoder --copy --yes）'],
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(profile, null, 2));
console.log(`[capability-probe] platform=${process.platform} node=${nodeVersion} userDir=${userConfigDir} archify=${!!archifyPath} events=${registeredEvents.length}`);
console.log(`[capability-probe] → ${out}`);

// 版本化复核协议：--compare <prev.json> 对比前后能力剖面，报告漂移（平台升级后重跑取证）
const comparePath = argVal('--compare');
if (comparePath && fs.existsSync(comparePath)) {
  let prev; try { prev = JSON.parse(fs.readFileSync(comparePath, 'utf8')); } catch { prev = null; }
  if (prev) {
    const drift = [];
    if (prev.platform !== profile.platform) drift.push(`platform: ${prev.platform}→${profile.platform}`);
    if (prev.node?.major !== profile.node.major) drift.push(`nodeMajor: ${prev.node?.major}→${profile.node.major}`);
    if (prev.archify?.available !== profile.archify.available) drift.push(`archify: ${prev.archify?.available}→${profile.archify.available}`);
    if (prev.config?.userDir !== profile.config.userDir) drift.push(`userDir: ${prev.config?.userDir}→${profile.config.userDir}`);
    const pe = (prev.hooks?.registeredEvents || []).join(','), ce = registeredEvents.join(',');
    if (pe !== ce) drift.push(`hookEvents: [${pe}]→[${ce}]`);
    console.log(`[capability-probe] compare: ${drift.length ? 'DRIFT ' + drift.join(' | ') : 'IDENTICAL（能力无变化）'}`);
  }
}
process.exit(0);