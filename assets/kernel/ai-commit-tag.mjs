#!/usr/bin/env node
/*
 * ai-commit-tag.mjs — AI 提交打标（IP-7，溯源链）
 * 每笔 AI 写的提交盖戳，将来可查"谁/哪个模型/依据哪份规格"。
 * 用法：
 *   node ai-commit-tag.mjs tag --message <msg> [--model <m>] [--spec <id>]   输出打标后的提交信息
 *   node ai-commit-tag.mjs check --message <msg>                            校验是否已打标
 * 退出码：tag 0；check 0=已打标 / 1=未打标。
 */
const argv = process.argv.slice(2);
const cmd = argv[0];
function argVal(n) { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; }
const msg = argVal('--message') || '';
const hasTag = /^(ai|feat\(ai\)|fix\(ai\)):|AI-Assisted:\s*true/i.test(msg);
if (cmd === 'tag') {
  if (hasTag) { process.stdout.write(msg); process.exit(0); }
  const model = argVal('--model') || 'unknown';
  const spec = argVal('--spec');
  const trailer = `AI-Assisted: true\nAI-Model: ${model}${spec ? `\nAI-Spec: ${spec}` : ''}`;
  const tagged = msg.startsWith('ai:') ? msg : `ai: ${msg}`;
  process.stdout.write(`${tagged}\n\n${trailer}\n`);
  process.exit(0);
}
if (cmd === 'check') {
  console.log(hasTag ? '[ai-commit-tag] 已打标' : '[ai-commit-tag] 未打标');
  process.exit(hasTag ? 0 : 1);
}
console.error('用法: ai-commit-tag.mjs tag|check --message <msg>');
process.exit(1);