# 上游来源台账（人读版）

> 机器权威源：仓库根目录 `sources.lock.json`（commit / reviewedAt / 资产映射）；本文件只做人读说明，冲突时以 `sources.lock.json` 为准。
> 最近复核：2026-12-29（审计方法：GitHub API + `git ls-remote` + 上游 main 目录树/文件哈希比对）

## 锁定基线

| source id | 仓库 | 锁定 ref / commit | 版本 | 复核日期 | 状态 | 覆盖资产（摘要） |
|---|---|---|---|---|---|---|
| superpowers | obra/superpowers | main `522986dabe61efd8bee711a6ffe30df679cf6195` | v7.1.0 | 2026-12-29 | active | spec-before-code、verification-with-evidence、git-commit-message、board/brainstorming 等相关 skill |
| mattpocock | mattpocock/skills | main `558baad362af1352fb24c7998d758ba15ed8d581` | — | 2026-12-29 | active | 命名/审查/错误处理/架构治理/grilling/grill-with-docs/handoff 等 |
| addyosmani | addyosmani/agent-skills | main `702dac3bb2282d8c88c003acb15070e21331cd08` | v0.6.21 | 2026-12-29 | active | 复杂度/安全/依赖/测试/审查/性能/简化等 |
| bmad | bmad-code-org/BMAD-METHOD | main `2047f07bc848a1f92fa28790237092cf3d260427` | — | 2026-12-29 | active | retrospective |
| spec-kit | github/spec-kit | main `571736d35db0f0611f2faf90bc0703f2eb632670` | — | 2026-12-29 | active | API 设计、spec 先行、create-architecture、harness-analyze（templates/commands/analyze.md） |
| openspec | Fission-AI/OpenSpec | main `59501036257ba732b3e1da7cc93431f65c1fc644` | — | 2026-12-29 | active | spec-delta（13 skills 生命周期：propose/apply/verify/sync-specs/archive/bulk-archive/explore 等） |
| anthropics | anthropics/skills | main `719bc4d770751e89b8937629f83a2f87bcdef070` | — | 2026-12-29 | active | web-e2e-test（skills/webapp-testing） |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill | main `336a501bafa5d34c3d91f39b45d35636d410252b` | v2.15.0（release 2026-08-13；main 领先 207 commits） | 2026-12-29 | active | ui-ux-pro-max 整技能（策展子集 51 文件 / absorbedFiles 50） |
| archify | tt-a1i/archify | tags/v3.5.0 → `e34325a0509413d9e69b4c7a51ad7d79e6f28ab8` | v3.5.0 | 2026-12-29 | active | 外部可视化依赖 + assets/kernel/archify-bridge.mjs |
| karpathy | multica-ai/andrej-karpathy-skills | main `2c606141936f1eeef17fa3043a72095b4765b9c2` | — | 2026-12-29 | low-activity | code-comment（pushed_at 2026-04-20，低频维护） |
| ainative | （公开 GitHub 无同名仓库） | — | — | 2026-12-29 | unverifiable | create-proposal/create-module-spec/integrate-modules/ui-design、contract-drift、numbered-workflows 的内部语料参考 |
| original | — | — | — | 2026-12-29 | — | 本库原创或 Qoder 运行时实测资产 |

## 本次复核的主要事实（2026-12-29）
- `ui-ux-pro-max` 最新 release 仍是 v2.15.0，但 main 已领先 207 commits；相对本地 2.13.0 策展基线有 20 个上游逐字文件差异 + 2 个新增文件（`data/stacks/pyside6-qss.csv`、`scripts/preview.py`）；已按 main@`336a501baf` 升级。
- `archify` 当前 pin 3.4.0；最新 tag 为 v3.5.0（3.4.0→3.5.0 相隔 174 commits / 300 文件），已按 3.5.0 回归并更新依赖钉值。
- `OpenSpec` main 的 `skills/` 现有 13 个 skill；`spec-delta` 已按单文件方式对齐其生命周期能力（不复制其目录布局）。
- `superpowers`/`mattpocock`/`addyosmani`/`BMAD`/`spec-kit`/`anthropics` 的 main 均持续活跃；本库对它们是原则级改编而非逐字 vendoring，按 `sources.lock.json` 记录归属并在措辞中修正了重组后的名称（如 `handoff`、`code-review-and-quality`、`build` command、`testing-patterns` reference）。
- `AINative apex-sdd` 在公开 GitHub 搜索 0 结果，统一标为 `unverifiable`（内部语料参考）。

## 复核协议
- 每季度或发布前执行：`node assets/kernel/source-audit.mjs --check-upstream` 查看各源 main 是否移动；有更新时由维护者决定是否重新吸收并更新 `sources.lock.json` 的 `commit`/`reviewedAt` 与 §0 台账（见 `实施方案手册-v9.14.0.md`）。
- 离线门禁：`node assets/kernel/source-audit.mjs --check` + `harness-verify` 的 `source_provenance_valid`。
