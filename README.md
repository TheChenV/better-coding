# better-coding

> **better-coding 是一个面向 Qoder 的「自动维护、自动进化」AI 开发框架。**
>
> 安装一次，它会为项目准备好开发规矩、操作手册、可视化看板和自动检查。之后你只需要说出想法、回答问题、做选择——AI 会按「需求 → 设计 → 开发 → 测试 → 上线 → 迭代」推进，项目文档、进度和架构图自动更新，问题与经验自动沉淀，下一次开发更省心。

---

## 它能帮你做什么

- **自动维护项目资料**：每次产出文档或修改代码后，自动更新项目说明 `AGENTS.md`、开发手册 `docs/PROJECT-LIVE.md`、可视化看板 `docs/PROJECT-LIVE.html` 和交接文档 `docs/项目交接.md`，不需要你手动整理。
- **自动推进开发流程**：从一句想法开始，把需求、架构、模块设计、UI 设计、编码、联调、测试、上线、迭代串成一条清晰路径；每一步都有现成提示词，复制就能用。
- **自动检查与留证**：要求 AI 在宣称“完成”前拿出编译、测试等证据；自动校验文档、进度、配置和模板是否一致，避免项目开发到一半就变得混乱。
- **自动沉淀与进化**：每次迭代结束会回顾问题、返工和失败，自动形成可执行的改进建议；你确认后写入项目规则。框架有新版本时也支持平滑升级，保留你的定制内容。
- **大小任务都适用**：改几个文件可以走快速通道，新项目或中大型功能再走完整流程，不被流程拖累。

---

## 安装（3 步）

前置要求：**Node.js ≥ 18**。Python 只有用到 UI 设计数据集检索时才需要（不可用会自动降级）。

### 1. 把本项目放进你的项目目录

目录名必须正好是 `better-coding`：

```bash
git clone https://github.com/TheChenV/better-coding.git 你的项目/.qoder/skills/better-coding
```

> 网络不通时，也可以下载 ZIP，解压后把根目录改名为 `better-coding`，放到 `你的项目/.qoder/skills/` 下。

### 2. 初始化

在 Qoder 中打开你的项目，直接对 AI 说：

```text
用 better-coding 初始化这个项目
```

或者输入 `/better-coding`。初始化是**零提问**的，会自动生成 `.qoder/` 配置、`AGENTS.md` 和 `docs/` 指导文档。

### 3. 开始开发

告诉 AI 你想做什么，例如：

```text
我想做一个个人习惯打卡 Web 应用（HabitLoop），后端 Python FastAPI + SQLite，前端 React + TypeScript + Vite。
```

之后打开 `docs/PROJECT-LIVE.md`，从「环节 1」开始按顺序复制其中的提示词发给 AI。不知道下一步做什么，就对 AI 说 `/harness-next`。

---

## 初始化后项目里多了什么

```text
你的项目/
├─ AGENTS.md                    # AI 每次会话自动读取的项目说明与规矩
├─ docs/
│  ├─ PROJECT-LIVE.md           # 开发手册：进度表 + 每一步可直接复制的提示词（最常用）
│  ├─ PROJECT-LIVE.html         # 可视化看板：进度、架构图、模块状态、技术栈（浏览器双击打开）
│  ├─ 项目交接.md               # 换会话继续开发时先看这个
│  ├─ prd/ arch/ spec/          # 需求、架构、模块规格（开发过程中逐步产出）
│  └─ harness-templates/        # MRD / PRD / ARCH / SPEC 等文档模板
└─ .qoder/
   ├─ rules/                    # 编码与协作规范（AI 按场景自动应用）
   ├─ skills/                   # 现成的开发技能，如需求分析、架构、UI、测试、评审等
   ├─ agents/                   # 子代理角色
   ├─ commands/                 # 项目命令
   ├─ hooks/                    # 自动化触发配置说明
   └─ scripts/                  # 初始化、校验、自动化执行脚本
```

不需要提前读懂所有文件。日常只需要看 `docs/PROJECT-LIVE.md`，或者问 `/harness-next`。

---

## 两个核心文件：PROJECT-LIVE.md 与 PROJECT-LIVE.html

这两个文件是同一份项目状态的两种呈现，都会随项目进展**自动更新**，你不需要手动维护。

### `docs/PROJECT-LIVE.md`：你的开发手册与进度表

打开它会看到：

- **项目进度表**：当前处在 9 个环节的哪一步，哪些已完成、哪些待开始；
- **每一步的提示词**：已经根据你的项目填好技术栈、路径、模块名等信息，**整段复制发给 AI** 就能推进；
- **项目概况**：当前阶段、技术栈、关键约定等。

**怎么用**：每次开始工作时打开 `docs/PROJECT-LIVE.md`，找到当前高亮的那一步，复制提示词执行；完成后它会自动刷新。迷路时直接问 `/harness-next`。换会话时先看 `docs/项目交接.md`。

### `docs/PROJECT-LIVE.html`：给人和团队看的可视化看板

- **打开方式**：在文件树双击即可用浏览器打开，离线可用、不需要启动服务；
- **能看到什么**：项目进度、当前阶段、C4 架构图（系统上下文 / 容器 / 组件）、各模块状态（待开发 / 进行中 / 已完成 / 存在Bug）、技术栈详情；
- **自动更新**：文档或架构变化后，看板的数据区块会随同步自动刷新；初始化阶段没有架构图时显示带“示意”字样的占位图，完成架构设计后会替换为真实架构；
- **可选增强**：如果另外安装 archify，还能生成更丰富的独立架构图 `docs/architecture.html`（安装命令见 `manifest.json` 的 `dependencies.archify`）。

一句话区分：**`.md` 是拿来干活的手册（复制提示词），`.html` 是拿来看全局的看板。**

---

## 它是怎么做到自动维护和自动进化的

1. **自动同步**：每次产出文档、改动代码、声明技术栈或出现新工程文件后，自动刷新 `AGENTS.md`、`PROJECT-LIVE.md`、`PROJECT-LIVE.html`、`项目交接.md` 和项目状态文件。
2. **自动提醒与校验**：文档和代码不一致时提醒同步；关键交付物落盘时自动登记进度；会话结束前自动跑一致性校验；对规则、配置、校验脚本等关键文件的修改会要求人工确认，防止误改。
3. **自动沉淀经验**：每次迭代结束会回顾本次问题和返工，产出可执行的改进建议；经你确认后沉淀为项目长期规则，下一轮开发直接受益。
4. **框架自身可升级**：`/harness-upgrade` 按版本升级框架文件，同时保留你修改过的内容；历史变化都有记录，可追溯。

你也可以随时手动检查项目是否健康：

```bash
node .qoder/scripts/harness-verify.mjs
```

看到 `status: PASS` 就表示当前结构、文档、进度和配置一致；也可以直接对 AI 说 `/check-project`。

---

## 开发流程（9 个环节）

```text
1 需求澄清 → 2 架构设计 → 3 模块设计 → 4 UI 设计 → 5 开发实现
→ 6 联调 → 7 集成测试 → 8 部署上线 → 9 迭代回顾
```

不需要一开始就记住全部流程——`docs/PROJECT-LIVE.md` 会按当前进度给出下一步提示词。

### 根据改动大小选择路线

| 你的情况 | 怎么走 |
|---|---|
| 改几个文件、小工具 | `/quick-spec`（轻量单页规格，快速完成） |
| 做一个常规功能 | `/create-module-spec` → `/implement-feature` → `/run-tests` |
| 新项目 / 中大型功能 | 从环节 1 开始走完 9 个环节（`/create-proposal` 起步） |

---

## 常用指令

| 指令 | 作用 |
|---|---|
| `/better-coding` | 初始化项目（只需执行一次） |
| `/harness-next` | 不知道下一步做什么时问它，会告诉你当前阶段和下一步指令 |
| `/check-project` | 项目体检：检查配置、文档和校验结果 |
| `/live-refresh` | 手动刷新项目手册与可视化看板 |
| `/harness-assemble` | 按当前项目技术栈自动装配对应的规则和技能 |
| `/harness-upgrade` | 升级 better-coding 框架文件（保留你的定制） |
| `/start-dev` | 启动前后端开发服务 |
| `/create-proposal` | 从一句话想法开始需求分析，产出 MRD / PRD |
| `/spec-delta` | 对已上线功能做需求变更（提案 → 实施 → 验证 → 归档） |
| `/spec-aligned-review` | 对照规格做代码审查 |
| `/retrospective` | 迭代回顾，沉淀经验与改进项 |

更多技能（架构、UI 设计、联调、测试、部署等）和每一步的用法，都在 `docs/PROJECT-LIVE.md` 里。

---

## 支持的技术栈

初始化后检测到 `package.json`、`requirements.txt`、`pom.xml`、`go.mod`、`tsconfig.json` 等文件时，或者你直接告诉 AI 技术栈（例如“用 FastAPI”“用 React”），运行 `/harness-assemble` 即可装配对应技术栈的规则和技能：

- Python
- TypeScript
- Java
- Go
- React

---

## 常见问题

**需要安装 Python 吗？**
不需要，框架只需要 Node.js ≥ 18。只有使用 `ui-ux-pro-max` 的 UI 设计数据检索脚本时才会用到 Python，找不到时会自动降级为直接读取 CSV。

**会覆盖我项目里已有的文件吗？**
初始化只在约定位置生成 `.qoder/`、`docs/` 和 `AGENTS.md`；升级或重跑时会对比内容，保留你改过的文件。

**HTML 看板需要启动服务器或联网吗？**
不需要。`docs/PROJECT-LIVE.html` 是自包含单文件，双击就能打开；里面的架构图、模块状态和技术栈会随项目同步自动更新。

**文档很多，我从哪里开始？**
平时只需要看 `docs/PROJECT-LIVE.md` 当前环节的提示词；迷路就问 `/harness-next`。换会话时先看 `docs/项目交接.md`。

**怎么更新到新版本？**
把 `.qoder/skills/better-coding/` 更新为最新版后，在项目里执行 `/harness-upgrade`（或说“升级 Harness 组件”），按提示确认即可。

**对话会被记录到哪里？**
初始化后，每次对话结束会自动在 `.qoder/logs/conversation/` 生成一份可读的对话记录（默认记录用户/助手文字与工具操作摘要，不记录思考过程），保留 30 天后自动清理。记录会尽量遮蔽常见密钥，但不能保证识别所有敏感信息，请不要把密码或密钥写进对话。想关闭时，可设置环境变量 `CONVERSATION_LOG=off`，或在 `.qoder/settings.json` 中删除 `conversation-log` 的两条命令。`.qoder/logs/` 已在 `.gitignore` 模板中忽略，不会被提交。

**想了解或修改框架本身？**
请看 [CONTRIBUTING.md](CONTRIBUTING.md)。版本号以 `manifest.json#version` 为唯一事实源，升级记录在 `migration-map.json`。

---

## 许可证

[MIT](LICENSE)
