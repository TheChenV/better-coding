---
name: live-refresh
description: 手动触发 3 步同步，兜底刷新 PROJECT-LIVE.md（提示词手册/进度表/项目概况）与 docs/项目交接.md、docs/PROJECT-LIVE.html（架构拓扑/技术栈视图）
---

# 手动刷新指导中心与可视化面板

> **兜底说明**：本命令是阶段 A 装配到 `.qoder/commands/` 的项目级命令。若尚未装配、或 `/live-refresh` 无响应，直接说"刷新项目状态"（或"刷新可视化面板"），效果等同。
> **定位**：日常更新由 `/live-refresh` 的 5 类触发事件自动驱动；本命令仅在显示滞后、或用户想立即看到最新状态时手动兜底——本质是手动完整执行一次 3 步同步，不引入新机制。

## 执行步骤

1. 读取 `.qoder/harness-profile.json`
   - [ ] 文件不存在 → 说明 Harness 尚未初始化，提示用户先说"初始化 Harness"（执行阶段 A）；本次刷新到此结束

2. 按「同步执行细则」（见本文末节，**唯一规范源**）完整执行 3 步同步：
   步骤 1 更新四份产物 → 步骤 2 输出同步报告（来源记为 `manual-refresh`）→ 步骤 3 运行 `harness-verify` 并记录结果。
   报告的形状与排版**指针引用** `references/phase-a-checklist.md#A.5-⑤`（不复述规则）：结论先行、不写导语、树进代码块、机器口径进明细、未验证不得说成通过。
   细则中的推导规则、渲染纪律、拓扑判据与状态标注规则**逐条适用**，不得凭记忆简写。

3. 输出格式

   ```
   🔄 手动刷新完成（来源: manual-refresh）：
   - PROJECT-LIVE.md：[再生的分区清单 + 提示词手册状态变化]
   - PROJECT-LIVE.html：[拓扑/状态是否更新 + 更新依据（ARCH 文档/代码扫描/手册状态）；重推时列各图节点数（context/container/component）与各状态计数（待开发/进行中/已完成/存在Bug），无变化则写“无变化”]
   - harness-verify：PASS/FAIL
   💡 用浏览器打开 docs/PROJECT-LIVE.html 查看最新架构拓扑与技术栈（文件树可见，双击即开）
   ```

## 适用场景

- HTML 面板或提示词手册显示滞后于项目真实状态
- 手工改动了 `docs/arch/`、`docs/spec/` 或脚手架文件，希望立即反映到指导中心
- 升级回源（`/harness-upgrade`）后强制刷新一次全量状态


---

## 同步执行细则（3 步 · 唯一规范源）

> 本节由 `harness-continuous-sync` 规则整体搬入（v8.5.0）。
> 规则层只保留触发事件与执行边界；**过程式剧本放在这里按需加载**，
> 因为规则正文每轮全量注入上下文，而本细则只在真正执行同步时才需要读。

## 定稿 ≠ 同步 ≠ 进下一环节（v9.8.0，唯一定义点）

> 立项依据：v9.7.0 异地实测中，AI 把 1·1 提示词里「我说定稿锁定之前不要进下一步」泛化成"3 步同步也得等你说定稿"，于是交付物已落盘而三本账（profile / 手册 / 面板）全部滞后，且这份滞后对既有判据**完全隐形**——40 条判据全在比"账本 vs 账本"，没有任何一条比"交付物 mtime vs `sync.lastSyncAt`"。同一块提示词的执行契约其实无条件写着「完成后：3 步同步」，歧义出在话术，不在流程。

| 概念 | 成立条件 | 谁能挡住它 |
|---|---|---|
| **定稿锁定** | 该步交付物已落盘 **且** 该步「怎样算做完」清单全过 | **谁都挡不住**：它不是用户话语事件，沉默不是否决；用户直接复制下一环节提示词即视为追认 |
| **3 步同步** | 上一条成立即触发（或命中本文件任一触发事件） | 只有「阶段 A 首次同步 + 空项目」允许收窄渲染范围（见下），三步本身一条不删 |
| **进下一环节** | 用户给出下一步指令（复制下一段提示词 / 明说开始） | 用户没给指令前不得擅自动手——这条人工闸门**保留** |

- **定稿不是封条**：用户之后在对话里改需求 → 改完的交付物重过一次清单 → 重新定稿 + 重新同步。每次改动都要触发同步，不允许攒到"下次一起"。
- **需要用户裁定的分歧照旧问**（项目代号、实派名单、需求分歧选择卡、差异清单逐条裁定、分诊结论、部署前逐项确认、改规则与改技能）：那些是**内容与安全决策**，与"能不能定稿/要不要同步"无关。问没答完不得凭空产出交付物；但**一旦交付物落盘，同步不再有任何前置**。
- **未闭环风险的表达**：交付物带着未闭环的严重发现时照常定稿与同步，同时把风险写进文档头部状态行与 `profile.incidents`——风险要看得见，但不表现为把账本冻住。
- **`maturity.mrd` 的赋值规则（v9.8.0 补）**：此前该键全库没有任何规则写它（只有 `maturity_vs_disk` 反向校验它），AI 只能即兴。现定为：`docs/prd/` 下出现 `MRD*` 即 `true`，由 `hook auto-finalize` 按磁盘事实定点回写；文件被移走则由 `maturity_vs_disk` 判红并要求改回 false。⚠️ 环节 1 的**完成**判据仍是下表 `maturity.prd=true`，本条不新增第二事实源。

## 同步 3 步

> **内核确定性执行器（v9.13.0，IP-2/提案 6）**：普通同步的机械事务优先调内核，AI 不再手写机械位。
> `node <SKILL库>/assets/kernel/kernel.mjs sync --project-root <root> --profile --archify`
> 一站式确定性再生：① 产物图投影视图（.qoder/views/progress.md）② profile 机械位（`maturity.mrd/prd/arch` 从磁盘事实推导 + `sync.lastSyncAt`/`sync.lastSyncSource`，保留语义字段）③ archify 架构图（docs/architecture.html，archify 缺席优雅跳过）。
> 分工：内核管机械位（确定性、可回归：progress 视图、`maturity.mrd/prd/arch`、`sync.lastSyncAt`/`sync.lastSyncSource`、archify 架构图）；AI 管语义与渲染（AGENTS.md 语义段、`PROJECT-LIVE.md` managed-dynamic 分区、面板 `SYNC_DATA` 数据块、`profile.techstack`/`knownDocs`/`maturity.techstack`/`incidents`、手册参数绑定的语义判断、交接面）。`kernel sync` **不覆盖** `docs/PROJECT-LIVE.md` 与旧面板 `SYNC_DATA`，这两处仍按步骤 1 由 AI 再生。
> **阶段 A 例外**：`phase-a-init` 的首次同步（空项目 + `scriptedFirstSync`）不走 kernel；其余触发事件命中时，步骤 1 必须先调 `kernel sync`，AI 不得再手改内核机械位，`sync.lastSyncSource` 保留 `kernel`（报告中的「触发来源」只是报告说明，不改写 profile 字段）。产物图（graph-compile）是单一事实源，视图皆其投影；架构可视化由 archify 维护（architecture_visual_valid 判据验自包含）。

### 步骤 1：更新 AGENTS.md + harness-profile.json + PROJECT-LIVE.md + PROJECT-LIVE.html

> **v9.3.0 S5（渲染范围）+ v9.4.0 S5-S6（代做归属）**：先读 `.qoder/logs/sync-scope.json`。`scriptedFirstSync` 内的项已由 `phase-a-init` 代做，**不得重做**；`scriptedFirstSyncSkipped` 内的项是脚本主动放弃的（多因该节已非初态），**必须由 AI 补做并在报告点名**；`skipRender` 命中的分区不重渲，只写一行「无可绑定内容（依据：reason）」；`notDerivable` 项保持待检测；`aiDecided` 项按对话事实自行判断。三步流程本身一条不删。
> **只有「阶段 A 首次同步 + 空项目」这一种组合允许步骤 1 的确定性动作由脚本代做；其余任何触发事件命中时，仍按本细则完整执行——`skipRender` 未覆盖的任一区必须全量重渲，`derivable` 中不在 `scriptedFirstSync` 内的项仍由 AI 填并标来源。**

**AGENTS.md** 更新要点（根目录 `AGENTS.md`，单一事实源；.qoder/ 下不落盘副本）：项目简介（PRD/对话）；技术栈表（对话/脚手架文件）；项目结构（目录扫描）；分层规范（ARCH）；命名规范（代码/对话）；关键约束（PRD/ARCH/对话）；构建命令表（脚手架文件/techstack-commands.json）。能力清单与同步/校验结论不在本文重复一份——机器权威源是 `.qoder/harness-profile.json`，人读的进度看 `docs/PROJECT-LIVE.md` 顶部进度表与页脚那一行同步日期（该文件末节已写明这条归属）

**harness-profile.json**：先按上方内核契约调 `kernel sync`（阶段 A 首同步除外），内核负责 `maturity.mrd/prd/arch` 与 `sync.lastSyncAt`/`sync.lastSyncSource`；AI 只更新语义字段 `techstack`、`knownDocs`、`maturity.techstack` 与 `incidents`（若发生调试修复/返工/审查发现，追加 `incidents` 条目，提案须经用户确认），不得覆盖内核写入的 `sync.lastSyncSource='kernel'` 与时间戳。

> **v9.5.0：`git` 块的刷新与"只问一次"**（不新增触发事件，I5 —— git 事实变化本来就命中"脚手架出现 / 技术栈声明"这类既有事件）
> - **刷新探测位**（`repo` / `repoRoot` / `gitVersion` / `trunk` / `remote` / `identityConfigured` / `gitattributesPinned` / `probedAt`）：只读探测即可，与磁盘不符时以磁盘为准。这一步**不涉及任何 git 写操作**。
> - **`mode` 只由用户改**：AI 与脚本都不得代填。若 `mode` 仍为 `pending` 且项目已进入环节 5 或 6（要开始提交、或要 `git stash` 留退路），按 SKILL「提问优先级裁决」**第 ③ 类**发卡问一次（三档候选值进 label，取值域见 `<SKILL 库>/manifest.json#gitGovernance`），答后回写 `mode` 并补一行 `history`；没答案就继续留 `pending`，**不得设默认值**，也不得因为"仓库都建好了"就推断用户选了 `remote`。
> - 报告里 git 只占一行（当前档位 + 本次是否变更）。人读面与机器面同源：AGENTS.md 的「运行时前置」一节引用本块，不复述值。

**PROJECT-LIVE.md**（`docs/PROJECT-LIVE.md`，按分区标记注释界定范围，分区语义见文件头部；机制按分区 id 定位，与物理位置无关）：
- **再生成全部 `managed-dynamic` 分区**（workflow / snapshot / footer），交接面 `docs/项目交接.md` 增量维护（手工修正保留）：
  - workflow（「SDD 全流程提示词手册」，文件开头核心阅读区）：按下方渲染规格整体再生成
  - snapshot：项目概况卡 ← profile + AGENTS.md
  - footer：`最后同步:（本次日期）｜ 来源:（触发来源）｜ 最近校验:（上次结果）`
- **workflow 区渲染规格**（渲染基准：`.qoder/briefing-skeletons.md`，唯一基准，禁止凭记忆再生成骨架）：
  1. 状态行：当前环节（N/9）+ 规模分诊 + 判定依据 ← 进展推导规则
  2. 紧凑进展图（Mermaid）← 进展推导规则（9 环节 9 节点；状态 ✅/▶/○/⊘；门禁只作位置标记不着色（**3 道**，与静态壳文案、进展图节点数同数）：spec 门禁→环节 1-3 收尾、implement 门禁→环节 5-7、release 门禁→环节 8；环节 9 迭代回顾是复盘节律，不作门禁节点）
  3. 提示词手册：`docs/PROJECT-LIVE.md` 的 workflow 区是**生成物**（`.qoder/briefing-skeletons.md` 的 22 段提示词 + `assets/templates/manual-static.md` 的静态壳，在构建期由工装 `tools/build-manual.mjs` 确定性拼接后随阶段 A 落盘；**项目内没有那个脚本**（它属开发侧工装，不随本库交付），所以同步时按 `.qoder/briefing-skeletons.md` 逐字重渲对应区块并回填状态与参数绑定，不重写提示词正文，手工改母本=改一次丢一次）——9 环节全量渲染，环节用 `###`（标题含状态emoji + 环节号 + 环节名 + 一句话使命；标题下是环节级扫读块——核心使命、本环节产出目录、「做完你会拿到什么·怎么验」折叠块与本环节建议），步骤用 `####`（标题含状态emoji + 步骤token N·k + 用户友好步骤名；区块内三个扫读字段：你要做的事 / 你会拿到 / 建议怎么用，加一条 `**提示词**` 代码框）；**产出型步骤按批次/模块拆区块、校验型步骤折叠单区块**（批次×步骤收敛为 批次数+(S-1)）；分支环节（环节 5/9）**折叠式渲染**——折叠依据为 `profile.appType` 与环节 9 的分支判定，跨会话可复原；初态只渲路由步（环节 5·1 / 环节 9·1），用户选定分支后只展开选中序列；UI 环节（环节 4）自 v9.0.0 起单路线两步（4·1 定稿、4·2 还原核对），无选路也不折叠，纯后端应用整环节标 ⊘（状态值：✅已完成/🔄进行中/⬜待开始/⏭️跳过）。提示词代码框内必须是形状 B 的八个白话标签（这一步我要拿到 / 为什么要单独做 / 我能提供的材料 / 参考格式 / 请交付到 / 请按下面顺序做 / 红线（绝对不能做）/ 怎样算做完（请逐条打勾））并随一条「做完之后」收尾行，格式、内容归属与禁词表以 `.qoder/briefing-skeletons.md`『提示词自包含契约』为唯一基准
- **docs/项目交接.md（交接面，ai 语义）**：任务启动后增量维护（目标与验收/已完成项附证据/已决策含否决项/未决问题/下一步/关键文件清单）；手工修正保留，再生成时合并而非丢弃；`/context-handoff` 随时可刷新

**PROJECT-LIVE.html**（PROJECT-LIVE.md 的衍生可视化视图，Mermaid+ELK 自动布局）：
- **落盘位置（v7.3.0 起，唯一合法位置）**：仓库内 `docs/PROJECT-LIVE.html`——文件树可见，浏览器双击直接打开（自包含单文件，零外部依赖，离线可用；由阶段 A 用模板+引擎拼接生成，拼接口径见 SKILL `references/panel-engine-rebuild.md`）。历史遗留：v7.3.0 的 DASH_DATA 契约面板、更早的 canvas 残留发现时提示清理。
- 整体再生成 `SYNC_DATA:BEGIN` 与 `SYNC_DATA:END` 两个标记注释之间的 `<script>` 数据块：`DIAGRAMS`（context/container/component 三段 Mermaid flowchart 源码）+ `LEGENDS`（图例类型）+ `ACARDS`（架构内容说明卡）+ `techStacks`（四列）；标记外的一切（样式/引擎/交互逻辑/色板）为固定代码，同步永不重写（数据块语义等同 managed-dynamic，手工改会被覆盖）
- **拓扑书写契约**：节点标签 `<b>名称</b><br/><span class='nsub'>技术/副题</span><br/><span class='nst' data-status='todo|doing|done|bug'>● 状态文案</span>`；类型色用 `:::类名`（person/system/external/client/gateway/service/data/component）；边用 `-->|协议标注|`；容器边界用 subgraph；Mermaid 词法器限制：classDef 色值禁用 `rgba()` 逗号语法（色板在固定区，无需改）；节点 `.nsub` 单行 ≤ 40 CJK 字符，超出须 `<br/>` 分行，长引导文案放 ACARDS 不放节点标签
- 数据绑定：`techStacks` ← profile.techstack（每项 name/tech/role，无来源不列，四列皆空时模板自动显示“待检测”）；`DIAGRAMS` 拓扑见下；`ACARDS` 仅写架构内容（视图定位/关键链路/设计要点），不写工具描述与流程说明；`LEGENDS` 与实际出现的节点类型对齐；顶部项目名/标题不属数据块，不修改
- **拓扑数据纪律**：数据来源仅限 `docs/arch/ARCH*` 文档 + 代码目录扫描，只绑定可推导事实，**禁止编造**；仅当本次触发事件涉及 `docs/arch/ARCH*` 产出/变更、`docs/spec/` 六件套产出、代码脚手架出现、提示词手册状态回填/新增 incident（影响状态徽标），或 `/live-refresh` 且上述来源较上次有变化时重新推导；无 ARCH 时三图保持模板初态的**最小示意**（context/container/component 各 2-4 个节点，节点与边一律带“示意”前缀，以免被误认真拓扑）
- **拓扑推导不可跳过（v7.2.0 强制）**：触发事件命中上述重推条件时，必须完整重推 `DIAGRAMS`，**禁止只更新其他数据而保留占位图**；重推完成后自查：`maturity.arch=true` 时 `DIAGRAMS` 中至少一段含真实节点与 `-->` 边（harness-verify Check 7a 以 FAIL 级兜底拦截拓扑空转）
- **状态标注推导规则（v7.4.0，节点 `.nst` 徽标四值）**：待开发（todo）= 默认态，手册该模块区块环节未启动（○）；进行中（doing）= 按“进展推导规则”该模块存在 ▶ 环节；已完成（done）= 该模块全环节 ✅；存在Bug（bug）= `harness-profile.incidents` 存在指向该模块的未关闭条目或最近校验相关 FAIL（**bug 优先级最高，与其他态并存时标 bug**）。多模块项目逐模块行映射，单模块项目继承整体进展；无依据一律待开发，禁止编造；状态变化（手册状态回填/新增关闭 incident）属于重推触发条件，必须同步刷新对应节点徽标，保证面板与提示词手册同源不漂移；外部系统/人员角色等无开发语义的节点可不带徽标（省略 `.nst`）
- **细化深度随信息成熟度递进（画满 ARCH 已有信息，不保守缩水）**：仅有 ARCH → 画全 context（角色/系统/外部依赖）+ container（前端/后端/数据/部署分组，标注通信协议）+ component 后端分层与 ARCH 已明确的模块；环节 3 产出 SPEC → component 细化到模块级（subgraph 分组 + API/数据表节点）；环节 1·步骤3 产出交互原型工程 / 环节 4 产出 UI 设计工程（`references/ui/`、`docs/prd/*-交互原型/`）→ 可选叠加 `uiArtifacts`/`prototypeProject` 节点（面板可选字段，向后兼容，无则不渲）；环节 5 产出代码 → 叠加真实目录结构扫描；环节 8 产出部署记录 → 补充部署边界（容器编排/端口/环境变量）
- 渲染正确性以 `build-panel.mjs` 的 **V8 数据块 lint** 为准（v9.3.0 起机器判，不再靠人眼）；仅在 V8 报点或用户明确要求时才用浏览器打开抽验。不得把 MD 专属内容（提示词/交接内容）写入面板。

**进展推导规则**（workflow 区状态行、进展图与步骤区块状态共用，唯一定义点在本规则）：进行中 = 第一个未完成环节（⊘ 环节不参与判定，直接看下一个），其后皆 ○。状态文案映射：✅=已完成、▶=进行中、○=待开始、⊘=跳过。

| 环节 | 完成判据 |
|------|---------|
| 1 需求 | `maturity.prd=true` |
| 2 架构 | `maturity.arch=true` |
| 3 模块设计 | `docs/spec/` 存在 SPEC（扁平文件或 `NNN-slug/` 目录均认） |
| 4 UI 设计 | 存在 SPEC-UI*；`techstack.frontend` 为空 → ⊘ |
| 5 开发实现 | 前置：techstack=true 且 SPEC 就绪；完成：存在 docs/spec/联调记录-* 或 docs/test/spec-*-测试报告.md（下游产物反推，启发式，需在文中保留该标注） |
| 6 联调 | 存在 docs/spec/联调记录-* |
| 7 集成测试 | 存在 spec-*-测试报告.md（docs/test/） |
| 8 部署上线 | 存在 docs/spec/上线记录-* |
| 9 迭代回顾 | 存在 docs/changes/archive/变更归档-* 或 docs/spec/回顾-*（retrospective 记录） |

**提示词渲染纪律**（渲染 workflow 区提示词时强制遵守）：
- 以 `.qoder/briefing-skeletons.md` 的环节骨架 + 参数绑定表为准，**事实绑定渲染**：环节 1·1 保留用户占位符 `{一句话想法}`；其余步骤由 AI 按前序步骤真实产出渲染完整提示词（包含已确定的技术栈/路径/模块名等事实信息），不再是固定替换几个占位符
- 参数无来源 → 保留 `{占位}` 并标“待检测”；**禁止编造，禁止把需求内容演绎进提示词文字**
- 渲染后逐参数对账：每步骤渲染完成后按骨架该步骤「参数清单」逐项核对——每个参数必须真实绑定或保留 `{占位}` 并标”待检测”，二者必居其一；静默丢弃参数视为渲染失败；**权威值已在场却仍留占位同样视为渲染失败**（判据 `binding_stale`；哪些参数属”权威已在场”由骨架『参数绑定表』第 4 格「机检」点名，细则见下方「应用清单与已可绑必当轮绑」）
- 含义说明/注意事项照搬骨架，不自由改写
- 提示词渲染为独立代码框（```text```）——区块中唯一可复制内容，**整块逐字不删段**；执行契约中的内部编排协议（迭代常量、subagent 派发、Phase 编号、Gate 级别、profile 字段写入、内部工具与 skill 名）禁止进入提示词；注意事项与自检标准须取自 step_gate 的**用户可核对子集**并用用户语言表达；命中骨架『用户语言禁词表』（白名单除外）即渲染失败
- 已完成环节的提示词区块保留（状态标✅，供回溯与复跑）
- 半自动参数（模块名/功能名等）推导后须经用户确认；初态为环节 1 进行中 + 其余环节待开始（用户唯一输入 = {一句话想法}）
- **步骤区块与 token**：每步骤 = 独立区块，标题格式 `#### {emoji} N·k {步骤名}`（N=环节号、k=步骤号、`·`=U+00B7 中点）；token `N·k` 置于标题中供 harness-verify 按标题定位（同命令多步骤如 1·1 / 1·2 均 `/create-proposal` 不再碰撞）；标题 emoji 必须与状态一致（✅=已完成、🔄=进行中、⬜=待开始、⏭️=跳过）
- **建议字段纪律**：手册侧只渲两处人话建议——环节级「本环节建议」（引用块）与步骤级「建议怎么用」；骨架「形态建议」三元组（执行载体 连续执行/交互确认｜协作形态 多专家并行/单会话｜窗口 延续/新开）留在执行契约、不渲进手册，**禁止包含模型选型建议**（“强推理模型”/“轻快模型”等一律不渲染）；step_gate 全量与 next_hint 原文仍禁止渲染进提示词正文（next_hint 的下一步衔接以用户语言进入「做完之后」收尾行）
- **复数单元拆区块（仅产出型步骤）**：骨架标注 `[复数单元]` 或拆行规则标注“产出型”的步骤（环节 3/5/6/7 的产出型步骤），按单元清单（ARCH 推导 / docs/spec/ 目录）**按批次/模块拆区块并编号**（批次 1/N 或 模块 1/N…；环节 3 为批次=依赖拓扑分层，默认单批单区块；拆批例外——单批 N>5 或批内强耦合按依赖子图拆批，深度 review 可退回按模块逐区块渲染），每区块提示词绑定该单元参数、独立代码框可复制；**校验型步骤折叠为单区块**、参数用 `{模块清单}` 多值（清单型合并渲染）；清单标“待确认”支持用户回复调整或选择卡确认；单元未确认时先按推导清单渲染并整体标“待确认”；拆出的每一区块同样适用逐参数对账纪律与步骤 token 纪律
- **渲染格式纪律**：提示词整块渲染为独立代码框（```text```，区块中唯一可复制内容），八个标签段的归属同上条纪律；已完成环节/步骤的区块保留（状态标✅，供回溯与复跑）；PROJECT-LIVE.md 正文**禁止裸 `~`**（GFM/cmark-gfm 单波浪号即删除线），区间一律用 `-`，确需 `~` 必须用反引号代码跨度包裹
- 渲染结果只写入 workflow 区，**不得回写 `.qoder/briefing-skeletons.md` 骨架库**

**词汇本**（`.qoder/rules/project-domain-glossary.md`，阶段 A 已落盘）：
- 本次触发事件/对话中与用户确认了新术语定义 → **当场写入词汇本**（术语/定义/英文标识/来源/确认日期），不得只留在对话里；定义无法确认的不入表（禁止编造）
- 发现同物多名（如"积分"与"星币"混用）→ 提请用户裁定统一名，同步修订相关文档；代码命名以词汇本英文标识为准（/harness-analyze 术语维度以词汇本为基准源）


**规则生命周期的归属**（仅记录，不自动执行）：本框架不再统计规则引用频次，也不产出晋升/降级候选（v9.0.0 起无此数据源）；周期性的 harness 好坏审计与处置建议由官方市场插件 `/better-harness` 承担（需安装非预装；版本升级后已安装时必须跑一次，未安装则先提示安装，见 `references/upgrade-protocol.md`）

`sync.syncCount` 与 `sync.lastVerify` 由 **stop-verify hook**（Stop 事件运行 harness-verify 后）回写权威值，AI 不手写 syncCount（v8.3.0 起 hook 为文本级定点回写，不再重排 profile 全文格式）

**hook 回写后的文档跟进（强制，不得拖到下个任务）**：hook 只写 profile、不写文档，因此 profile 总比文档新一个周期。下一次同步（任意触发事件）必须把文档机械位刷回 profile 权威值：① `docs/PROJECT-LIVE.md` footer 的「最后同步」日期 = `sync.lastSyncAt`（按前 10 位比，避免 ISO 时间戳与纯日期互假红）；② footer 的「最近校验」= `sync.lastVerify.status`（AGENTS.md 不再要求校验状态行：文档侧只 footer 这一处镜像，权威值仍存 profile）。`syncCount` 自 v9.0.0 起不再有文档镜像（权威值只存 profile）。不一致会被 harness-verify Check 7d（`live_profile_drift`，FAIL 级）拦下；补刷方式为执行一次 3 步同步（或 `/live-refresh`）。阶段 A 初态的日期与校验位已由 `phase-a-init` 脚本注入，AI 不手填。

#### 常驻预算顶格处置（v9.9.0 新增，治"术语登记到第 15 条才炸"）

词汇本是 always_on 规则，它的增长与框架自有文本共用同一份额度——`always_on_budget` 现已把两份钱分开显示（`框架自有 N₁ + 项目自长 N₂ / 8000`）。超出时**按此次序**处置，不许跳步：
1. 压词汇本措辞：删解释性长句，一条术语一行；
2. 一次性口径移出常驻面：只在本环节用得上的口径写进 MRD 附录或 `docs/项目交接.md`，不占常驻；
3. 仍超才考虑把长尾明细拆到 `trigger: model_decision` 的详表规则（本批**未**预置该文件，走到这一步须先与用户确认）。
🔴 **禁止的处置**：删掉词汇本模板的列结构来省字（列一变形状就无声失真，且当前无机检）、以及为使判据变绿而提高 8000 阈值。

#### 双写者与整文件重写（v9.9.0 新增）

`.qoder/harness-profile.json` 现在有两个写者：AI（本细则的同步）与 `hook auto-finalize`（交付物一落盘就登记磁盘事实）。规矩：
- AI 编辑 profile 前**必须紧邻重读**（不要用几十秒前读到的内容定位），`0 occurrences found` 一次即重读重试；
- **禁止整文件重写 profile**——旧快照会把 hook 写好的 `maturity.mrd/prd=true` 静默抹回 false；该方向由 `maturity_vs_disk` 的反向断言兜（v9.9.0）；
- hook 侧刻意只写 `maturity.mrd/prd` 与 `history`，不写 `knownDocs`/`sync.lastSyncAt`/footer/面板/手册（坏处逐条见 `.qoder/hooks/hook-registry.md`）。

#### footer「最近校验」的三态（v9.9.0 补，此前无权威值时没有合法写法）

`sync.lastVerify` 只能由 stop-verify hook 回写。因此 footer 只有三种合法取值：有值 → 逐字写该 `status`；**无值 → 只能写模板初值 `待执行`**；不得自创"最近校验: FAIL（1 项 …）"这类带结论的说明句（那会同时踩 `live_profile_drift` 的"结论无权威来源"分支）。未验证的真相写进同步报告正文与 `history`，不写进机械位。

#### 应用清单与「已可绑必当轮绑」（v9.10.0 新增）

**应用清单的唯一权威源 = `profile.project.apps`**，元素形状 `{ "name", "type", "source" }`：

- `name`＝应用名，会进 `docs/prd/PRD-{应用}.md` 文件名 ⇒ 不得含空格与 `/ \ : * ? " < > |`，数组内唯一；
- `type` ∈ `Backend-Only` / `Full-Stack`，**只有这两个值**（与 create-proposal Step 0 的应用分类同一枚举）；
- `source`＝出处（例：`docs/prd/MRD-notehive.md §4.3，2026-09-13`）——P4 要求"可推导项必须标来源"，留空即判红。

写入时机：1·1 的 Step 0 应用分类（`/create-proposal`）产出即写。**单应用也必须写成一条**，不得退回"只有一个标量 `appType`、多应用无处安放"的旧形状。
`appType` 仍是手册分支折叠的依据（步骤 1 渲染 workflow 区时读它），所以单应用场景两者必须逐字相同（不一致由 `apps_single_source` 判红）；多应用场景 `appType` 不再是权威，折叠逻辑本批未改。
⚠️ 旧文档里出现过的 `appTypes: { "应用名": "类型" }` 从未实现、也没有任何读者，一律改用 `apps`。

**提示词值段只准照抄应用名。**真环境反例（曾把同一事实在一页里写了四遍、四种措辞）：
`应用清单 notehive（Full-Stack，单应用）`｜`（本期应用清单唯一，参数 {应用} 已绑定为 notehive）`｜`notehive（Full-Stack，唯一应用，故本步不跳过）`｜`（本应用清单只有 notehive 一个…）`。
分类与"这一步做不做"属于 MRD 那一章的内容；抄进提示词值段就是第二事实源（MRD 一改，四处同时说谎，而且四处措辞各不相同，谁都发现不了）。值段后面的括号说明必须与骨架模板那行**逐字相同**，被换成自创句子即判红。

**参数对账的三义务**（第 ③ 条是本批新增）：① 每个参数要么绑定、要么保留 `{占位}` 并标"待检测"；② 静默丢弃参数＝渲染失败（`prompt_params`）；③ **权威值已在场的参数必须当轮绑掉，不得以下游步骤"还没到"为由留占位**（`binding_stale`）。
哪些参数受 ③ 约束：骨架『参数绑定表』第 4 格标 `机检` 的那些——它与 `harness-verify.mjs` 里的 `READY` 谓词表**双向对账**（改表不改代码、或代码加了谓词不登记表，都会当场判红）；标 `未纳入` 的参数暂时只受 ①② 约束。
下游步骤里 `docs/arch/ARCH-{项目代号}.md` 这类"已经能填却还留着花括号"的位置，就是 ③ 要抓的形状：用户复制那段提示词时得自己填路径，等于把手册 `:36` 承诺的"自动绑定参数"退回到手工。

### 步骤 2：输出同步报告

```
环节 N 完成，已同步：
- AGENTS.md：[更新字段清单]
- harness-profile.json：[更新字段清单]
- PROJECT-LIVE.md：[再生成的分区清单 + 提示词手册状态流转与参数回填情况（复数/批次环节列单元数或批数）]
- PROJECT-LIVE.html：[拓扑/状态是否更新 + 更新依据；重推时列各图节点数（context/container/component）与各状态计数（待开发/进行中/已完成/存在Bug），无变化则写“无变化”]
- 词汇本：[新登记术语清单，无则写"无新增"]
- docs/项目交接.md：[更新段落，任务未启动则写"未启动"]
建议下一步：[具体建议]，可直接输入 [对应 / 指令]（全量提示词见 docs/PROJECT-LIVE.md 提示词手册；架构/技术栈视图用浏览器打开 docs/PROJECT-LIVE.html）
```

### 步骤 3：运行 harness-verify 并记录结果

- 三平台同一条命令：`node .qoder/scripts/harness-verify.mjs`
- FAIL → 按明细回到步骤 1 修复重跑（最多重试 2 次）；PASS → stop-verify hook 回写 profile.sync.lastVerify；AI 依 profile 值把 `docs/PROJECT-LIVE.md` footer 的「最近校验」刷回权威值（同步计数与 AGENTS.md 都不再镜像，文档侧只有 footer 一处）

