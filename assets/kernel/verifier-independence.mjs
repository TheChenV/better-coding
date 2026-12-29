#!/usr/bin/env node
/*
 * verifier-independence.mjs — 独立验证守卫（IP-4 Step 4.2，宪法 C2"生成者不评分"）
 * 写代码的 AI（generator）不得修改验证结论/评审勾选态；验证由独立角色（verifier）出。
 * 用法：node verifier-independence.mjs --actor <generator|verifier|human> --target <path>
 * 退出码：0=放行；2=拦截（generator 改验证产物）。
 */
const argv = process.argv.slice(2);
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const actor = argVal('--actor') || 'generator';
const target = (argVal('--target') || '').replace(/\\/g, '/');
// 验证产物：验证报告 / 评审勾选清单 / 测试结论
const isVerification = /(\.verification\.json$|checklists\/|[-.]report\.md$|review-conclusion)/.test(target);
if (actor === 'generator' && isVerification) {
  process.stderr.write(`[verifier-independence] 拦截：生成者不得修改验证产物 ${target}\n宪法 C2：写代码的 AI 不给自己打分。验证结论由 independent-verifier（独立上下文/模型）出具，人握合并权。请转交验证角色。\n`);
  process.exit(2);
}
process.exit(0);