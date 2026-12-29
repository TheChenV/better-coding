---
name: spec-delta
description: 增量变更管理（delta spec）与 OpenSpec main 生命周期对齐：/spec-delta 支持 propose / explore / update / continue / apply / verify / sync-specs / archive / bulk-archive / converge。变更文件夹 docs/changes/{change-id}/（proposal + deltas），delta 用 ADDED/MODIFIED/REMOVED 三区块；实施后必须 verify 并把增量合并回主 spec（docs/spec/ 为唯一事实源）再归档。另提供代码-规格双向收敛（converge）：代码→规格修订建议 / 规格→代码待办。
---

# 增量变更管理（Delta Spec）

## 核心理念

> **迭代阶段的规范更新只写差异，不重写全文。**
> 主 spec（`docs/spec/`）是唯一事实源；每次变更是"提案 + delta"，实施验证通过后归档合并。
> 这解决了"改代码悄悄改 spec"与"spec 越写越乱"两个顽疾。
>
> 来源：对齐 OpenSpec main@`59501036257ba732b3e1da7cc93431f65c1fc644`（2026-12-29 复核，`skills/` 下 13 个 skill：`openspec-propose` / `openspec-new-change` / `openspec-explore` / `openspec-apply-change` / `openspec-ff-change` / `openspec-verify-change` / `openspec-sync-specs` / `openspec-archive-change` / `openspec-bulk-archive-change` / `openspec-continue-change` / `openspec-update-change` / `openspec-onboard` / `openspec`）。本 skill 做能力对齐与本地适配，**保留本库目录契约**（`docs/spec/` + `docs/changes/`），不采用上游 `openspec/` 顶层目录布局。

## 触发条件

- 用户输入 `/spec-delta`（无子模式时默认走 `propose`）
- 用户输入 `/spec-delta <mode>`：`propose` / `explore` / `update` / `continue` / `apply` / `verify` / `sync-specs` / `archive` / `bulk-archive` / `converge`
- 已上线功能需要行为变更（需求迭代）
- 实现中发现 spec 需要修正（走变更流程而非悄悄改）
- 完整性检查/门禁前需要核对变更与主 spec 是否对齐（`verify` / `sync-specs`）

## 流程总览（强制顺序）

```
propose → (explore) → update / continue → apply → verify → sync-specs → archive（或 bulk-archive）
  └────────────────────── converge（任意时点，只读产出建议/待办，不自动改代码或 spec）──────────────────────┘
```

- **禁止跳过 `verify` 与 `sync-specs` 直接 `archive`**：归档前必须确认每个 delta 条目已在代码/测试落地、且已合并回 `docs/spec/`。
- 每一步的用户决定（评审通过、是否进入实施、批量归档范围）必须由用户确认；草稿可以由 AI 产出，但不得代替用户批准。
- 失败即停：verify 有缺失、sync-specs 冲突、归档校验不通过时立即停止并报告，不静默继续。

## 目录与文件契约（不变）

```
docs/spec/                               # 唯一主规格（事实源）
docs/changes/
├── {change-id}/
│   ├── proposal.md                      # 为什么改（WHY）+ 探索记录（可选 Exploration 段）
│   ├── deltas/
│   │   └── {spec-name}.delta.md         # 改什么（WHAT，按受影响的 spec 分文件）
│   └── .evidence.md (可选)              # verify / 实施证据链接（可选，不强制）
├── explorations/ (可选)                 # 全局探索记录（如确需独立文件时）
└── archive/
    └── {YYYY-MM-DD}-{change-id}/        # 归档后的完整变更记录
```

change-id 用 kebab-case（如 `member-price-rework`）。不新建 `openspec/` 顶层目录；所有引用保持 `docs/changes/` 路径。

## 子模式说明

### `propose`（默认，创建变更）

1. 创建 `docs/changes/{change-id}/` 目录与 `proposal.md`、`deltas/`。
2. `proposal.md` 必含：`Why`（1–2 句解决什么问题、为什么是现在）、`What Changes`（变更清单，破坏性变更标 `BREAKING`）、`Affected Specs`（`{spec-name}: {ADDED / MODIFIED / REMOVED} 概要`）、`Impact`（影响的代码/API/依赖/数据）。
3. `deltas/{spec-name}.delta.md` 用三区块（见下）；每个受影响的 spec 一个 delta 文件。
4. 输出变更摘要给用户评审；用户确认前不得进入 `apply`。

### `explore`（变更前探索，可选）

- 对齐 OpenSpec `openspec-explore`：记录调研结论、备选方案、风险与待确认问题，写到 `proposal.md` 的 `## Exploration` 段（或 `docs/changes/explorations/` 下的说明文件）。
- **只读探索**：不直接改主 spec、不改业务代码；探索结论经用户确认后再并入 `propose` / `update`。

### `update` / `continue`（进行中维护与续做）

- 对齐 `openspec-update-change` / `openspec-continue-change`：变更实施中途发现范围变化时，更新 `proposal.md` / delta，保持与已确认结论一致；重新过用户评审。
- 跨会话续做时先读取现有 `docs/changes/{change-id}/`（proposal、deltas、未完成项）与 `docs/spec/` 对应主 spec，再继续；不得丢历史决策。

### `apply`（实施窗口）

- 对齐 `openspec-apply-change` / `openspec-ff-change`：只按已确认的 deltas 修改代码，**代码变更范围不得超出 deltas 声明**；需要超出时停止回到 `update` 补 delta 并重新评审。
- 实施每层完成后保留编译/测试证据（与 `verification-with-evidence` 纪律一致）。

### `verify`（实施后核对，归档前必做）

- 对齐 `openspec-verify-change`：逐条核对 deltas 的 ADDED / MODIFIED / REMOVED 是否在代码、测试、主 spec 中落实：
  - 每个 ADDED 需求：有实现与对应测试/验收证据；
  - 每个 MODIFIED 需求：代码与主 spec 已更新为完整新内容；
  - 每个 REMOVED 需求：代码与主 spec 中已移除（或保留迁移说明）。
- 输出结构化结果：`符合 / 缺失 / 偏差` 清单；**存在缺失或未处理偏差时不得进入 `sync-specs` / `archive`**，回到 `update` 或 `apply` 修复后重新 `verify`。

### `sync-specs`（合并回主 spec，归档前必做）

- 对齐 `openspec-sync-specs`：把已验证的 delta 合并回 `docs/spec/{spec-name}.md`：
  - ADDED：追加需求块；
  - MODIFIED：用完整更新后需求块替换（禁止只贴差异片段导致细节丢失）；
  - REMOVED：删除需求块，并在主 spec 修订记录保留移除原因与迁移路径。
- 主 spec 修订记录追加一行（版本 / 日期 / 变更摘要）。若主 spec 已被其他变更更新，按时间序重新对齐 delta（delta 之间互不覆盖）。

### `archive` / `bulk-archive`（归档）

- 对齐 `openspec-archive-change` / `openspec-bulk-archive-change`：
  - 仅当 `verify` 与 `sync-specs` 都通过后才可归档；
  - 将 `docs/changes/{change-id}/` 移动到 `docs/changes/archive/{YYYY-MM-DD}-{change-id}/`；
  - `bulk-archive` 按用户指定的变更清单/日期范围逐项执行 verify → sync-specs → 移动；任一项失败立即停止并列出已归档/未归档/失败项，不跳过校验。
- 归档完成后**执行 harness-continuous-sync 步骤 1–3**（唯一规范：`.qoder/commands/live-refresh.md`）。

### `converge`（代码-规格双向收敛，保留原有）

> sync-detector 提示「代码变更未同步规格」时，或用户主动要求对齐代码与规格时运行。产出只是建议与待办，不自动改代码、不自动改 spec；确认后转入正常 delta 流程。
> 触发词：`/spec-delta converge`。

**方向 a：代码→规格（实现领先）**
1. 确定收敛范围：优先取近期变更面（`git status --porcelain` / 最近修改的源码文件；无 git 则由用户指定模块），回退为用户指定的模块路径。
2. 对照 `docs/spec/` 下对应 SPEC 逐条检查：实现与需求/验收标准不一致（行为偏差）、规格未覆盖的新实现、已删实现对应的规格残留，各列一节（偏差项 / 未覆盖项 / 残留项）。
3. 对每个偏差给出规格修订建议（MODIFIED/ADDED/REMOVED 三区块草稿），用户确认后按 `propose` → `apply` → `verify` → `sync-specs` → `archive` 走正常流程。

**方向 b：规格→代码（规格领先）**
1. 扫描 `docs/spec/` 与 `docs/changes/`（未归档变更），找出规格新增/变更但代码尚未实现的项（对照实现现状与测试覆盖）。
2. 输出代码待办清单：每项含对应 REQ-id、建议落点（模块/文件）、建议执行指令（`/implement-feature`、`/run-tests` 等）。
3. 待办由用户挑选执行，执行走正常实施流程；完成项在下次收敛时核销，不自动执行任何代码修改。

## Delta 三区块格式（强制）

```markdown
# Delta: {spec-name}

## ADDED Requirements
### REQ-{id}: {需求名}
{描述 + 验收标准}

## MODIFIED Requirements
### REQ-{id}: {需求名}
{必须包含完整更新后内容（非片段），防止归档时丢失细节}

## REMOVED Requirements
### REQ-{id}: {需求名}
- Reason: {为什么移除}
- Migration: {替代方案/迁移路径}
```

**纪律**：
- MODIFIED 必须复制完整需求块再修改，禁止只贴差异片段；
- 仅新增关注点（不改既有行为）用 ADDED 而非 MODIFIED；
- REMOVED 必须带 Reason + Migration。

## 输出物

- `docs/changes/{change-id}/`（proposal + deltas）；
- 实施后的 verify 结果（`符合 / 缺失 / 偏差`）；
- `sync-specs` 后的主 spec 更新 + 归档记录 `docs/changes/archive/{YYYY-MM-DD}-{change-id}/`；
- converge 产出：规格修订建议（方向 a，转 delta 后走既有归档路径）/ 代码待办清单（方向 b，对话输出）。

## 失败处理

| 失败场景 | 处理方式 |
|----------|----------|
| 实施中发现 delta 不足（范围扩大） | 暂停实施，回到 `update` 补充 delta 并重新评审 |
| `verify` 发现缺失/偏差 | 阻断 `sync-specs` / `archive`，回到 `update` 或 `apply` 修复后重验 |
| MODIFIED 片段不完整 | 阻断归档，补全完整需求块 |
| `sync-specs` 时主 spec 已被其他变更更新 | 按时间序重新对齐 delta（delta 之间互不覆盖，顺序合并） |
| `bulk-archive` 某项校验失败 | 立即停止，报告已归档/未归档/失败项；不跳过失败项 |
| 用户要求跳过评审直接改 spec | 拒绝：spec 变更必须走本流程（`spec-before-code` 纪律） |
| converge 范围无法确定（无 git 且用户未指定模块） | 不猜测，请用户指定模块路径后再继续 |
