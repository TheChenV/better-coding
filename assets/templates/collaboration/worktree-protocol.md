# 团队并发协作协议（IP-7）

> 多人 + 多 AI 会话并发开发一个项目的纪律。地基：.qoder/ 与 docs/ 入 git 即共享。

## 1. worktree-per-task（平行工位）

【大白话：每个人/每个 AI 在自己的独立工作目录干活，互不踩脚。】

- 每个任务开一个 git worktree + 独立分支：`git worktree add ../proj-taskX -b taskX`。
- Qoder subagent 原生支持 `isolation: worktree`，派发时指定。
- **共享目录禁并行写入**：同一工作目录里多个 AI 并行改文件会互相覆盖，git 合并救不回。

## 2. 按文件分区派单

- 模块边界 = SPEC 六件套边界（产物图节点），天然分区。
- 派单时按产物图节点划分文件归属，两个任务不改同一文件。
- 跨模块依赖走契约（SPEC-API），不直接改对方文件。

## 3. lockfile 冲突协议

- 合并依赖声明（package.json/pom.xml 等）→ 重新生成 lockfile → `npm ci`/`mvn verify` 验证。
- 不手工合并 lockfile（易坏）。

## 4. 交接合同（换人/换会话/换 AI）

结构化交接单（docs/项目交接.md 升级团队级），而非聊天记录转储：
- 目标与验收标准
- 已完成（附证据指针）
- 已决策（含否决项，防重走弯路）
- 未决问题/阻塞
- 下一步
- 关键文件清单
- **验收回执 + 证据包指针**（团队级新增）

Agent Teams resume 不恢复 teammate → 交接必须落盘到共享文件/Task。

## 5. 团队知识共享

- 词汇本/经验记录/incidents 入 git 全员共享。
- 对接 Qoder Teams 知识引擎（Memory + RepoWiki + 知识卡片团队同步）。
- 组织知识库经 MCP（Confluence/Notion/Atlassian 远程 MCP）接入，.mcp.json 项目级共享。
- **记忆≠策略**：auto-memory/instinct 是未审上下文，人审 + 版本控制后才晋升为 rule/skill。

## 6. 分发治理

- 插件化（.qoder-plugin + marketplace，version/ref 锁定，stable/canary/LTS，renames 迁移）。
- 组织级：Qoder Enterprise 私有市场 + 插件分发管控 + MDM managed settings（项目不能私改）。
- 审计：audit-log 脱敏（audit-redact.mjs）+ AI 提交打标（ai-commit-tag.mjs）+ Enterprise 审计日志。