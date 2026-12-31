# assets/selftest — 回归底座（IP-0 交付记录）

> 实施日期 2026-12-21 ｜ 对应《实施手册》IP-0 ｜ 状态：**已完成并自检全绿**
> 随库分发，交付副本可回归。零依赖（仅 node: 内置）。

## 交付物

| 文件 | 职责 | 自检结果 |
|------|------|---------|
| `harness-selftest.mjs` | 回归套件，夹具 F1-F47 真跑库脚本 | 47/47 PASS（v9.15.1；F45/F46 来源锁与 ui-ux，F47 conversation-log） |
| `baseline.mjs` | 承重文件 sha256 快照/漂移比对 | snapshot/diff/drift/restore 全过 |
| `fixtures/contract/*` | 契约门禁三态夹具（aligned/breaking/corrupt + provider/consumer deps） | F4 exit 0/1/2 全中 |
| `../../.github/workflows/ci.yml` | 三 OS × Node18/22 回归矩阵（仓库侧，不落盘） | 命令本地验证可跑 |

## 怎么跑

```bash
node assets/selftest/harness-selftest.mjs                 # 全套 F1-F47
node assets/selftest/harness-selftest.mjs --fixture F4    # 单夹具
node assets/selftest/harness-selftest.mjs --keep          # 保留临时项目供排查
node assets/selftest/baseline.mjs snapshot --out b.json   # 改前快照
node assets/selftest/baseline.mjs diff --baseline b.json  # 改后比对（漂移 exit 1）
```

## 夹具目录

| 夹具 | 验证机制 | 判据 |
|------|---------|------|
| F1 | phase-a-init 首装 | exit 0 + PHASE-A-COPY-OK + copied=127 |
| F2 | harness-verify 初态 | status: PASS（干净项目） |
| F3 | block-dangerous | rm-rf/force-push exit 2，安全命令 exit 0 |
| F4 | contract-drift 三态 | aligned 0 / breaking 1 / unreadable 2 |
| F5 | 定制保护复跑 | customized_skipped≥1 + 用户条款保留 |
| F6 | 漂移门 | 产 SPEC 不同步 → sync_freshness FAIL |
| F7 | ask-card-guard | 劣质卡 → additionalContext 含 H11 |
| F8 | 产物图编译有效 | VALID + ready 正确 |
| F9 | 追溯断链 | covers 未声明 → exit 2 |
| F10 | 依赖成环 | acyclic → exit 2 |
| F11 | 模板行内注释解析 | 空 id 跳过，VALID 0 节点 |
| F12 | kernel sync 确定性 | 两次渲染一致，AI 未参与 |
| F13 | constitution-guard | 拦宪法直写 exit 2，普通文件放行 |
| F14 | kernel next | 图遍历出正确下一步 |
| F15 | 视图随图更新 | 改状态→重渲反映，无漂移 |
| F16 | deviation 留痕 | 留痕+缺 reason 拒绝 |
| F17 | 风险路由 | 小改 lite/契约 standard/合规 full |
| F18 | 宪法对账 | 全原则有机器检查；缺机检 exit 2 |
| F19 | archify IR 生成 | 产物图→合规 candidate.json |
| F20 | archify 端到端 | 真实 finalize 交付 HTML+回执（条件运行） |
| F21 | spec-tests | Gherkin→测试骨架+FR 回指 |
| F22 | 独立验证守卫 | 生成者改验证产物 exit 2 |
| F23 | instinct 沉淀 | 置信递增+阈值+上限+人审晋升 |
| F24 | 度量 | 消费台账，同步滞后=0 |
| F25 | secret 扫描 | 密钥 exit 2/净/占位符放行 |
| F26 | AI 提交打标 | 打标+溯源+复检 |
| F27 | 审计脱敏 | 无明文密码/token |
| F28 | 安装布局 verify | skill 装进项目→verify PASS |
| F29 | 能力探针 | 装机实测平台/Node/archify |
| F30 | 宪法守卫接线 | 经 harness.mjs 子命令注册在场+拦宪法 exit2 |
| F31 | 端到端 SDD 旅程 | init→graph→route→next→spec-tests→sync→metrics→archify 全链协同 |
| F32 | 追溯判据拦截力 | 断链→harness-verify traceability_integrity FAIL |
| F33 | 契约破坏性差异 | 删操作/新增必填/删枚举→exit1；兼容→exit0 |
| F34 | 能力探针复核 | --compare 相同→IDENTICAL / 改动→DRIFT |
| F35 | kernel visualize | archify 从产物图交付架构图（条件运行） |
| F36 | sync-profile 机械位 | maturity 从磁盘推导+sync 时间戳+语义保留 |
| F37 | archify 可视化判据 | 自包含 PASS / 外部资源引用 FAIL |
| F38 | sync 一站式编排 | --profile --archify 同时再生视图/机械位/架构图 |
| F39 | 面板退役 archify 接管 | 新鲜让位 PASS / 滞后 FAIL（新鲜度补偿） |
| F40 | 变异采样 | mutation score>0 + 源文件还原 |
| F41 | 运行时契约一致性 | conformance 一致→0 / 偏离→1 |
| F42 | DORA 四键 | 本地推导失败率/频率/MTTR（数据不足如实标 insufficient） |
| F43 | DORA lead time | git commit→deploy 前置时间推导 |
| F44 | EARS 需求语法 | 中英五句式 conforming→0 / 模糊用语→1（建议性非阻断） |
| F45 | ui-ux 数据台账一致 | source-audit 正向 exit0 / 篡改 verification 行数 exit1（F45 防死检） |
| F46 | 来源锁覆盖与新鲜度 | source-audit 正向 exit0 / 过期 reviewedAt exit1 |
| F47 | 对话记录镜像 conversation-log | Stop 首记+脱敏+幂等 / UserPromptSubmit 兜底 / 环境变量关闭 / 30 天清理 / 会话防撞名 |

## 实施决策（透明记录）

**放置位置**：回归套件放 `assets/selftest/`（随库分发），**不进阶段 A 装配复制面**。
- 理由：v9.14.0 起 costBudget 130（实测 copied=127 + 3 文件维护余量）；整件进 `.qoder/scripts/` 仍会占用余量并需联动改 manifest/migration-map/phase-a-init/verify 四处宪法文件。
- 回归套件测试的是**库本身**（在临时项目真跑库脚本），无需落进每个用户项目。交付副本可回归的意图完整达成。
- 这是对《实施手册》IP-0"随阶段 A 落盘"的工程调整，意图不变、避开预算撞线。后续若需项目侧自检入口，可由 kernel 包装调用（IP-2）。

**便携 Node 引导（CLI 形态摩擦，Step 0.4）**：
- Qoder CLI 原生安装器**不带独立 node**（实测 `node: command not found`）。阶段 A 第 0 步门槛会命中。
- 引导：下载 Node LTS 便携版到用户目录（如 `~/portable/node-v22.x-linux-x64`），仅本会话 PATH 注入；不改系统 PATH、不装全局。
- 三平台同一形状：Linux/macOS 用 tar.xz，Windows 用 zip；解压后 `node -v` 退出码探活（禁止单用 command -v，防微软商店别名）。
- 本环境实测：便携 Node v22.14.0 → 阶段 A/verify/hooks/contract-drift 全过。

## 自检纪律

- 新增机制必须配夹具（宁缺毋假）；无夹具的判据视为不可信。
- 改前 baseline snapshot，改后 diff + selftest + verify 全绿才记账。
- 失败即停，不降判据凑绿。
- 自检过程已捕获并修复 1 个真实 bug（node 探活误用 run() 辅助函数）。

## 已知未决

- CI 矩阵需在 GitHub Actions 实跑确认三 OS（本地仅 Linux 实测；workflow 命令已本地验证）。
- macOS 实测由 CI 补（库内原标注"macOS/Linux 未实测"，Linux 已由本套件实测覆盖）。