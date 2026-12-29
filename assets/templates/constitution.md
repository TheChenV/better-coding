# 项目宪法（constitution）

> 项目级不可违背的少数铁律。**每条原则必须有机器检查对应**（判据或 hook），无不可勾选项。
> 本文件属宪法面：AI 只提 diff，人审合并后生效（constitution-guard 守卫）。
> 模板随库分发；装配时落项目根，按项目实际补充原则（每条须配机检）。

## 仲裁优先级（规矩打架时听谁的，写死顺序）

1. 代码现状（已验证的事实）
2. 项目模式文件（本项目约定）
3. 通用标准（语言/框架官方规范）
4. 通用最佳实践（社区共识）

## 原则 ↔ 机检映射

| 原则 id | 原则 | 机检（判据/hook） |
|---------|------|------------------|
| C1 | 不可逆操作必须人确认 | block-dangerous hook（exit 2） |
| C2 | 生成者不评分（独立验证） | verifier_independence（IP-4） |
| C3 | 宪法文件 AI 只提 diff | constitution-guard hook（exit 2） |
| C4 | 不代推送/不代配全局身份/不代 init | gitGovernance.neverAutomated |
| C5 | 宣称完成必须附证据 | verification-with-evidence rule |
| C6 | 规格先于代码 | spec-before-code rule |
| C7 | 追溯断链即红 | graph-compile --check（covers_undeclared） |
| C8 | 依赖无环 | graph-compile --check（acyclic） |

## 红线（实验结论，非猜测）

- AI 不得修改校验器/台账/门禁定义/宪法/守卫自身（防 evaluator tampering；SPAR 实验：AI 自改约束 20 轮内必然扩张权限）。
- 记忆≠策略：自动记忆是未审上下文，人审+版本控制后才晋升为治理文档。
- 不降判据凑绿；失败即停、宁缺毋假。