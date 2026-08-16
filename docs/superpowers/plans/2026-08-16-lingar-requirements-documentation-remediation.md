# LingAR CLI 需求文档整改实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将已批准的需求审查设计落实为一套职责清晰、相互可追踪、可直接指导后续 CLI 技术规划和验收的产品文档。

**Architecture:** 保留 `需求说明书.md` 作为主 PRD，把规则模块全集、生成与 Agent 适配细节、npm 发布流程拆为独立文档；审查报告记录原稿问题和迁移决策，追踪矩阵把每条需求连接到技术规格与验收场景。所有文档共享同一套领域模型、规则来源模型、需求编号和术语。

**Tech Stack:** 简体中文 Markdown、YAML/JSON 示例、Git、`rg`、官方 Agent/Node.js/npm 文档。

## Global Constraints

- 本计划只整改文档，不实现 CLI、规则正文、生成器或发布脚本。
- v1.0 必须保留 `init`、`add`、`remove`、`list`、`update`、`diff`、`doctor` 和 `target` 全部命令。
- v1.0 必须保留 Cursor、Codex、Claude Code、Qoder 和 VS Code/GitHub Copilot 五种目标 Agent。
- npm 包名固定为 `lingar-cli`，可执行命令固定为 `lingar`，首个正式版本固定为 `1.0.0`。
- 源码实现约束继续保持 TypeScript + ESM，最低 Node.js 22，发布测试覆盖 Node.js 22 和 24，以及 Windows、macOS、Linux。
- 官方规则随 npm 包发布，不复制到用户项目；项目只保存配置、manifest 和可选自定义规则。
- 规则目录顶层固定为 `common`、`frontend`、`backend`；v1 后端语言路径固定为 `backend/java`。
- 默认自定义规则目录固定为 `.lingar/rules/custom/`，规则必须按领域和技术分层，并包含合法 frontmatter、ID 和 globs。
- `target sync` 只按 manifest 锁定版本重建；只有 `update` 可以改变官方规则目录锁定版本。
- Agent 适配产物不得引用 npm 全局目录、npx 临时目录或 CLI 开发仓库路径。
- 用户共享文件中 LingAR 只修改受管区块，受管区块外内容必须保留。
- 外部行为只引用各产品官方文档，并在核验文档中记录 `2026-08-16` 核验日期。
- 每个提交只包含当前任务列出的文件；不得暂存或修改无关文件。

## Planned File Map

- Modify: `需求说明书.md` — 主 PRD，只描述产品目标、范围、状态模型、用户可见命令行为、错误和验收。
- Create: `docs/product/规则模块目录.md` — 前端和后端模块全集、v1 首发集、依赖、互斥、目录与元数据规范。
- Create: `docs/specs/规则生成与-Agent-适配规格.md` — 配置、manifest、规则解析、协调算法、文件事务和五种 Agent 输出契约。
- Create: `docs/release/npm-发布清单.md` — 包身份、构建打包、跨平台验证、手动发布和发布后检查。
- Create: `docs/reviews/2026-08-16-需求说明书审查报告.md` — 分级问题、23 章处理表和替换决策。
- Create: `docs/reviews/2026-08-16-外部事实核验.md` — Agent、Node.js 和 npm 官方资料、观察结果与产品决策。
- Create: `docs/reviews/需求追踪矩阵.md` — 需求编号到技术规格、验收场景和外部依据的映射。
- Modify: `docs/superpowers/specs/2026-08-16-lingar-requirements-audit-design.md` — 整改完成后只更新书面状态和最终交付链接，不重写已批准设计。

## Target Directory Architecture

本计划必须同时固定三类目录，执行任务时不得只描述单个文件：文档整改后的仓库、后续 CLI 实现仓库、CLI 写入的用户目标项目。内部源码文件名可以在后续实现计划中细化，但目录职责、规则来源边界和项目生成边界不得改变。

### Documentation repository after this plan

```text
lingar-cli/
├── 需求说明书.md
└── docs/
    ├── product/
    │   └── 规则模块目录.md
    ├── release/
    │   └── npm-发布清单.md
    ├── reviews/
    │   ├── 2026-08-16-需求说明书审查报告.md
    │   ├── 2026-08-16-外部事实核验.md
    │   └── 需求追踪矩阵.md
    ├── specs/
    │   └── 规则生成与-Agent-适配规格.md
    └── superpowers/
        ├── plans/
        │   └── 2026-08-16-lingar-requirements-documentation-remediation.md
        └── specs/
            └── 2026-08-16-lingar-requirements-audit-design.md
```

### Future CLI source and package repository

```text
lingar-cli/
├── package.json
├── tsconfig.json
├── src/
│   ├── cli.ts
│   ├── commands/             # init/add/remove/list/update/diff/doctor/target
│   ├── config/               # 配置解析、schema 与项目根定位
│   ├── catalog/              # 官方模块元数据、版本锁和依赖解析
│   ├── rules/                # 官方与自定义规则读取、校验、合并
│   ├── generation/           # 有效规则集合、候选产物和确定性渲染
│   ├── adapters/             # cursor/codex/claude/qoder/vscode
│   ├── transaction/          # diff、备份、journal、提交与回滚
│   └── manifest/             # manifest schema、所有权和漂移检测
├── rules/                    # 随 npm 包发布的只读官方规则目录
│   ├── common/
│   ├── frontend/
│   └── backend/
│       └── java/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── fixtures/
│   └── package/
└── docs/
```

`rules/` 属于 npm 包内容，不得复制到用户项目；`dist/` 是构建产物，不作为手写源码目录。

### User target project after `lingar init`

```text
target-project/
├── .lingar/
│   ├── lingar.config.yaml
│   ├── manifest.json
│   ├── rules/
│   │   └── custom/
│   │       ├── common/
│   │       ├── frontend/
│   │       │   └── vue/
│   │       └── backend/
│   │           └── java/
│   │               ├── general/
│   │               └── spring-boot/
│   └── backups/              # 发生写入操作后按需创建，包含 operation.json
├── .cursor/rules/            # 启用 Cursor 时生成
├── .claude/rules/lingar/     # 启用 Claude Code 时生成
├── .qoder/rules/lingar/      # 启用 Qoder 时生成
├── .github/instructions/     # 启用 GitHub Copilot 时生成
├── AGENTS.md                 # Codex/Qoder 共享受管区块，按启用目标按需生成
├── CLAUDE.md                 # Claude Code 受管区块，按需生成
└── .github/copilot-instructions.md # 启用 GitHub Copilot 时生成受管区块
```

上图只列 LingAR 管理或可能触碰的路径，不代表覆盖用户已有项目目录。`.lingar/rules/` 下只允许用户自定义规则，不包含官方规则副本；Agent 文件中的受管区块外内容始终归用户所有。

---

### Task 1: 建立审查基线与官方事实核验

**Files:**
- Create: `docs/reviews/2026-08-16-需求说明书审查报告.md`
- Create: `docs/reviews/2026-08-16-外部事实核验.md`
- Read: `需求说明书.md`
- Read: `docs/superpowers/specs/2026-08-16-lingar-requirements-audit-design.md`

**Interfaces:**
- Consumes: 已批准设计中的六个审查维度、三级问题分级、四类产品状态和四份目标文档边界。
- Produces: 后续任务使用的问题编号 `AUD-B01`–`AUD-B06`、`AUD-I01`–`AUD-I06`、`AUD-O01`–`AUD-O02`，23 章迁移决策，以及 Agent 适配的官方事实表。

- [ ] **Step 1: 验证审查交付物当前不存在**

Run:

```bash
test -f docs/reviews/2026-08-16-需求说明书审查报告.md
test -f docs/reviews/2026-08-16-外部事实核验.md
```

Expected: 两个命令均以状态码 1 退出，证明本任务将创建新交付物。

- [ ] **Step 2: 创建审查报告并记录固定问题集**

Create `docs/reviews/2026-08-16-需求说明书审查报告.md` with this structure:

```markdown
# LingAR CLI 需求说明书审查报告

> 审查日期：2026-08-16
> 输入版本：以提交 536f80b 为基线
> 审查方式：完整性、一致性、可执行性、可验收性、安全性、时效性

## 1. 结论摘要
## 2. 阻塞问题
## 3. 重要问题
## 4. 优化问题
## 5. 原 23 章迁移与处理表
## 6. 范围保持核对
## 7. 替换文案索引
```

Include at least these findings, each using `位置 → 问题 → 影响 → 决策 → 替换文案 → 验收`:

- `AUD-B01`: 多个命令缺少完整输入、状态转换、退出码和无 TTY 契约。
- `AUD-B02`: `update` 与 `target sync` 的规则版本边界必须固定为“显式升级”和“锁定版本重建”。
- `AUD-B03`: manifest 未定义字段、所有权、哈希和共享产物模型。
- `AUD-B04`: Codex 与 Qoder 共享 `AGENTS.md` 时存在覆盖和误删风险。
- `AUD-B05`: 备份、提交、失败回滚和恢复路径缺少可执行契约。
- `AUD-B06`: Agent 自动发现结论必须按目标分别核验，不能用统一承诺代替。
- `AUD-I01`: 产品需求、技术规格、模块全集和发布手册混在同一文件。
- `AUD-I02`: 显式模块、隐式依赖和有效模块的术语及生成边界不足。
- `AUD-I03`: 混合规则来源需要明确官方规则、自定义规则和生成产物的所有权。
- `AUD-I04`: `common/frontend/backend` 路由、`backend/java` 层级和自定义 frontmatter 需要统一校验。
- `AUD-I05`: 非交互模式中 `--yes` 与允许依赖补齐必须使用不同授权。
- `AUD-I06`: 适配文件漂移、用户修改和强制同步之间的行为需要明确。
- `AUD-O01`: 重复模块清单、发布说明和术语应从主 PRD 移出并交叉链接。
- `AUD-O02`: 抽象的“企业级”“自动发现”“安全升级”应改成可验证要求。

The 23-chapter table must have these columns:

```markdown
| 原章节 | 处理方式 | 目标文档 | 目标章节 | 说明 |
| --- | --- | --- | --- | --- |
```

Use only `保留并改写`、`移动`、`合并`、`拆分` for the handling decision. Every original chapter 1 through 23 must appear exactly once.

- [ ] **Step 3: 创建官方事实核验表**

Create `docs/reviews/2026-08-16-外部事实核验.md` with these exact source rows:

```markdown
| 目标 | 官方来源 | 2026-08-16 核验事实 | 文档决策 |
| --- | --- | --- | --- |
| Cursor | https://docs.cursor.com/context/rules | 项目规则位于 `.cursor/rules`，使用 `.mdc` 和 glob/描述等作用域机制 | 生成主题化 `.mdc`，不使用已弃用 `.cursorrules` |
| Codex | https://learn.chatgpt.com/docs/agent-configuration/agents-md | 从项目根到当前目录发现 `AGENTS.md`/`AGENTS.override.md`，默认组合大小上限为 32 KiB | 根文件只放路由和摘要，按目录生成更具体的 `AGENTS.md` |
| Claude Code | https://code.claude.com/docs/en/memory | 使用 `CLAUDE.md` 和递归发现的 `.claude/rules/*.md`，规则可用 `paths` frontmatter 限定 | 根文件保持精简，详细规则进入 `.claude/rules/` |
| Qoder | https://docs.qoder.com/user-guide/rules | 项目规则位于 `.qoder/rules`，支持特定文件、始终应用等类型并兼容根 `AGENTS.md`；活跃规则总字符数上限为 100,000 | 生成 `.qoder/rules`，共享 `AGENTS.md` 只保留通用路由并在生成前检查总字符数 |
| GitHub Copilot | https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions | 仓库级文件为 `.github/copilot-instructions.md`，路径规则为 `.github/instructions/**/*.instructions.md` 并使用 `applyTo` | 通用摘要进入仓库级文件，领域规则进入路径规则 |
| Node.js | https://nodejs.org/en/about/previous-releases | Node.js 22 和 24 为 LTS，Node.js 20 已 EOL | 最低版本保持 22，发布矩阵保持 22/24 |
| npm | https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/ | 无作用域包公开发布；发布前应检查内容、测试包，并使用满足 2FA 要求的身份 | 保留公开无作用域包和手动发布门禁 |
```

Add “限制与待复核时点”: these facts must be checked again on release day, and unverified behaviors are not product guarantees.

- [ ] **Step 4: 验证报告结构和迁移覆盖**

Run:

```bash
rg -n '^## [1-7]\.' docs/reviews/2026-08-16-需求说明书审查报告.md
rg -n 'AUD-B0[1-6]|AUD-I0[1-6]|AUD-O0[1-2]' docs/reviews/2026-08-16-需求说明书审查报告.md
rg -n '^\| (Cursor|Codex|Claude Code|Qoder|GitHub Copilot|Node\.js|npm) \|' docs/reviews/2026-08-16-外部事实核验.md
```

Expected: 第一条显示 7 个章节；第二条显示 14 个唯一问题编号；第三条显示 7 个官方事实行。

- [ ] **Step 5: 提交审查基线**

```bash
git add docs/reviews/2026-08-16-需求说明书审查报告.md docs/reviews/2026-08-16-外部事实核验.md
git commit -m "docs: add requirements audit baseline"
```

### Task 2: 重写主产品需求文档

**Files:**
- Modify: `需求说明书.md:1-899`
- Read: `docs/reviews/2026-08-16-需求说明书审查报告.md`
- Read: `docs/reviews/2026-08-16-外部事实核验.md`

**Interfaces:**
- Consumes: `AUD-*` 决策、混合规则来源、`common/frontend/backend` 领域模型和官方事实核验。
- Produces: 稳定产品需求编号、所有命令的用户可见契约，以及被其他三份规格引用的术语与范围基线。

- [ ] **Step 1: 建立重构前失败检查**

Run:

```bash
! rg -n '^## (8|9|18|19|20)\.' 需求说明书.md
```

Expected: FAIL，因为模块全集和发布流程仍位于主 PRD 中。

- [ ] **Step 2: 将主 PRD 重构为固定章节**

Replace the current 23-chapter layout with exactly these top-level sections:

```markdown
## 1. 文档信息与目的
## 2. 背景、用户与问题
## 3. 产品目标与成功标准
## 4. v1.0 范围与非目标
## 5. 核心概念与状态模型
## 6. CLI 全局约定
## 7. 初始化与选择流程
## 8. 规则管理命令契约
## 9. 目标 Agent 管理契约
## 10. 混合规则来源与自定义规则
## 11. 安全写入、漂移与恢复
## 12. 错误、退出码与非交互行为
## 13. 产品验收标准
## 14. 版本范围、术语与交付假设
## 15. 关联规格
```

Section 15 must link to:

```markdown
- [规则模块目录](docs/product/规则模块目录.md)
- [规则生成与 Agent 适配规格](docs/specs/规则生成与-Agent-适配规格.md)
- [npm 发布清单](docs/release/npm-发布清单.md)
- [需求追踪矩阵](docs/reviews/需求追踪矩阵.md)
```

Section 10 must include the “User target project after `lingar init`” tree from this plan and state explicitly that official package rules never appear below `.lingar/rules/`.

- [ ] **Step 3: 写入四类状态和三类模块术语**

Section 5 must define:

```markdown
- 官方目录：当前 CLI 包内的模块元数据、规则目录版本和官方规则正文。
- 期望状态：`.lingar/lingar.config.yaml` 中的领域、语言、框架、显式模块、覆盖项、自定义目录和 Agent。
- 已生成状态：`.lingar/manifest.json` 中的有效模块、锁定版本、文件所有权和内容哈希。
- 文件系统实际状态：项目中的自定义规则、适配文件、受管区块和必须保留的用户内容。
- 显式模块：用户直接选择并写入配置的模块。
- 隐式模块：依赖解析自动带入并向用户说明的模块。
- 有效模块：显式模块与依赖闭包的并集。
```

State that the effective rule set equals locked official rules plus validated custom rules plus allowed configuration overrides.

- [ ] **Step 4: 为所有命令写入统一契约**

Requirement IDs must match `^CMD-(INIT|ADD|REMOVE|LIST|UPDATE|DIFF|DOCTOR|TARGET)-[0-9]{3}$`; examples are `CMD-INIT-001` and `CMD-TARGET-001`.

Each command subsection must state preconditions, interactive/non-interactive inputs, state changes, preview, success/exit code, failure/recovery, and idempotency.

Use these decisions:

```markdown
- `--cwd ./example-project` demonstrates explicit project-root selection; without `--cwd`, use the nearest Git root and fall back to the current directory.
- `--yes` confirms the displayed write plan only.
- `--with-deps` permits automatic inclusion of required dependencies in non-interactive mode.
- `diff` never writes and compares locked desired state with actual files.
- `doctor` reports but does not repair.
- `target sync` never changes the catalog lock.
- `update` alone changes the catalog lock and previews version/file differences first.
```

- [ ] **Step 5: 固定错误类别和验收场景格式**

Section 12 must define:

```markdown
| 退出码 | 类别 |
| --- | --- |
| 0 | 成功，或 `diff` 检查后确认无变化 |
| 1 | 参数、配置、未知模块、依赖或互斥等用户输入错误 |
| 2 | 漂移、现有文件冲突或需要明确确认的安全阻塞 |
| 3 | 文件系统、备份、提交或回滚失败 |
| 4 | 未预期内部错误；终端显示简洁信息，调试细节只在显式调试模式输出 |
```

Section 13 must use `Given / When / Then` and cover every command family, every Agent, dependency expansion, custom routing, unmanaged content preservation, rollback, version mismatch, tarball independence, and no-TTY execution.

- [ ] **Step 6: 验证主 PRD 已完成职责收缩**

Run:

```bash
! rg -n '^## (8|9|18|19|20)\.' 需求说明书.md
rg -n '^## ([1-9]|1[0-5])\.' 需求说明书.md
rg -n 'CMD-(INIT|ADD|REMOVE|LIST|UPDATE|DIFF|DOCTOR|TARGET)-' 需求说明书.md
rg -n 'common|frontend|backend/java|--with-deps|target sync|update' 需求说明书.md
```

Expected: 旧章节检查通过；主标题共 15 个；八个命令族都有编号；混合模式和版本边界均有匹配。

- [ ] **Step 7: 提交主 PRD 重构**

```bash
git add 需求说明书.md
git commit -m "docs: refocus LingAR product requirements"
```

### Task 3: 创建规则模块目录

**Files:**
- Create: `docs/product/规则模块目录.md`
- Modify: `需求说明书.md` only if its link text differs from the final filename
- Read: `docs/reviews/2026-08-16-需求说明书审查报告.md`

**Interfaces:**
- Consumes: 主 PRD 的 v1.0 范围、领域模型、显式/隐式/有效模块定义。
- Produces: 技术规格使用的 canonical module ID、规则路径、依赖、互斥、重叠警告和发布状态。

- [ ] **Step 1: 验证模块目录尚未创建**

Run:

```bash
test -f docs/product/规则模块目录.md
```

Expected: 状态码 1。

- [ ] **Step 2: 创建目录规范和元数据契约**

Use these sections:

```markdown
# LingAR CLI 规则模块目录
## 1. 文档职责
## 2. 目录层级与命名
## 3. 模块元数据契约
## 4. v1.0 前端模块
## 5. v1.0 后端 Java 模块
## 6. 依赖、互斥与重叠规则
## 7. v1.x 扩展目录
## 8. 自定义规则目录与 frontmatter
## 9. 目录验收标准
```

Document:

```text
rules/common/{topic}.md
rules/frontend/{general-or-technology}/{topic}.md
rules/backend/{language}/{general-or-technology}/{topic}.md
.lingar/rules/custom/common/{topic}.md
.lingar/rules/custom/frontend/{technology}/{topic}.md
.lingar/rules/custom/backend/{language}/{topic}.md
.lingar/rules/custom/backend/{language}/{technology}/{topic}.md
```

- [ ] **Step 3: 枚举 v1.0 canonical modules**

Include:

```markdown
| ID | 规则路径 | 必需依赖 |
| --- | --- | --- |
| `frontend.typescript` | `rules/frontend/typescript/language.md` | 无 |
| `frontend.vue` | `rules/frontend/vue/framework.md` | `frontend.typescript` |
| `frontend.vite` | `rules/frontend/vite/build.md` | `frontend.typescript` |
| `frontend.vue-router` | `rules/frontend/vue/vue-router.md` | `frontend.vue` |
| `frontend.axios` | `rules/frontend/axios/request.md` | `frontend.typescript` |
| `frontend.pinia` | `rules/frontend/vue/pinia.md` | `frontend.vue` |
| `frontend.element-plus` | `rules/frontend/vue/element-plus.md` | `frontend.vue` |
| `frontend.unocss` | `rules/frontend/unocss/style.md` | `frontend.typescript` |
| `frontend.echarts` | `rules/frontend/echarts/chart.md` | `frontend.typescript` |
| `backend.java` | `rules/backend/java/general/language.md` | 无 |
| `backend.java.spring-boot` | `rules/backend/java/spring-boot/framework.md` | `backend.java` |
| `backend.java.mybatis` | `rules/backend/java/mybatis/data-access.md` | `backend.java` |
| `backend.java.mybatis-plus` | `rules/backend/java/mybatis-plus/data-access.md` | `backend.java.mybatis` |
| `backend.java.redis` | `rules/backend/java/redis/cache.md` | `backend.java` |
| `backend.java.redisson` | `rules/backend/java/redisson/coordination.md` | `backend.java.redis` |
| `backend.java.spring-security` | `rules/backend/java/spring-security/security.md` | `backend.java.spring-boot` |
| `backend.java.openapi` | `rules/backend/java/openapi/api-documentation.md` | `backend.java.spring-boot` |
```

Config may use domain-scoped short names; manifest and dependency resolution use canonical IDs.

- [ ] **Step 4: 固定约束和自定义 frontmatter**

Copy existing Vue/React, route, UI library, Axios/Fetch/TanStack Query, MyBatis-Plus/MyBatis, and Redis/Redisson/Spring Cache constraints without expanding v1.

Use:

```yaml
id: custom.backend.java.transaction
title: Java 事务约定
description: 定义事务边界、传播行为和回滚要求
globs:
  - "src/main/java/**/*.java"
```

Require ID/path alignment, kebab-case filenames, project-relative globs, and `doctor` failure for unknown scope.

- [ ] **Step 5: 验证首发模块数量和路径层级**

Run:

```bash
rg -n '^\| `frontend\.' docs/product/规则模块目录.md
rg -n '^\| `backend\.java' docs/product/规则模块目录.md
rg -n 'rules/(common|frontend|backend)/' docs/product/规则模块目录.md
rg -n 'custom\.(common|frontend|backend)' docs/product/规则模块目录.md
```

Expected: 9 个前端首发模块、8 个后端 Java 首发模块；官方和自定义路径均使用领域优先层级。

- [ ] **Step 6: 提交模块目录**

```bash
git add docs/product/规则模块目录.md 需求说明书.md
git commit -m "docs: add versioned rule module catalog"
```

### Task 4: 创建规则生成与 Agent 适配技术规格

**Files:**
- Create: `docs/specs/规则生成与-Agent-适配规格.md`
- Read: `需求说明书.md`
- Read: `docs/product/规则模块目录.md`
- Read: `docs/reviews/2026-08-16-外部事实核验.md`

**Interfaces:**
- Consumes: 主 PRD 命令行为、canonical module IDs 和外部事实。
- Produces: 后续 CLI 实现计划依赖的配置/manifest/元数据、协调规则、适配映射、事务和错误接口。

- [ ] **Step 1: 验证技术规格尚未创建**

Run:

```bash
test -f docs/specs/规则生成与-Agent-适配规格.md
```

Expected: 状态码 1。

- [ ] **Step 2: 创建技术规格章节骨架**

Use:

```markdown
# LingAR CLI 规则生成与 Agent 适配规格
## 1. 职责与非目标
## 2. 术语和系统边界
## 3. 目录结构
## 4. `.lingar/lingar.config.yaml` 契约
## 5. 官方模块元数据契约
## 6. 自定义规则契约
## 7. `.lingar/manifest.json` 契约
## 8. 依赖解析与有效规则集合
## 9. 命令状态转换
## 10. 文件所有权、受管区块与漂移
## 11. 事务写入、备份与回滚
## 12. Agent 适配矩阵
## 13. 错误类别和退出码
## 14. 确定性与跨平台要求
## 15. 技术验收场景
```

Section 3 must reproduce both the “Future CLI source and package repository” and “User target project after `lingar init`” trees from this plan. Add a responsibility table for every first-level directory and mark each path as source-owned, LingAR-exclusive, shared managed block, or user-owned.

- [ ] **Step 3: 写入完整配置和 manifest 示例**

Config at `.lingar/lingar.config.yaml`:

```yaml
version: 1
ruleLanguage: zh-CN
domains:
  frontend:
    language: typescript
    framework: vue
    modules: [vite, vue-router, axios, pinia, element-plus, echarts, unocss]
  backend:
    language: java
    framework: spring-boot
    modules: [mybatis-plus, redis, redisson, spring-security, openapi]
agents: [cursor, codex, claude, qoder, vscode]
customRulesDir: .lingar/rules/custom
```

Manifest at `.lingar/manifest.json`:

```json
{
  "schemaVersion": 1,
  "generator": { "name": "lingar-cli", "version": "1.0.0" },
  "catalog": { "version": "1.0.0" },
  "explicitModules": ["frontend.vue-router"],
  "resolvedModules": ["frontend.typescript", "frontend.vue", "frontend.vue-router"],
  "agents": ["cursor", "codex"],
  "files": [
    {
      "path": ".cursor/rules/frontend-vue-router.mdc",
      "kind": "exclusive",
      "owners": ["cursor"],
      "sources": ["frontend.vue-router@1.0.0"],
      "hash": "sha256:0000000000000000000000000000000000000000000000000000000000000000"
    },
    {
      "path": "AGENTS.md",
      "kind": "managed-block",
      "owners": ["codex", "qoder"],
      "sources": ["routing@1"],
      "hash": "sha256:0000000000000000000000000000000000000000000000000000000000000000"
    }
  ]
}
```

Define each field, ordering, relative paths, SHA-256 normalization, and shared-owner removal. The all-zero hashes above are schema-shaped examples only; generated manifests must store the digest computed from normalized generated content.

- [ ] **Step 4: 固定协调、版本和事务算法**

Document:

```text
resolve project root
→ parse and validate config
→ load manifest lock
→ verify current CLI can supply locked catalog
→ resolve explicit modules and dependency closure
→ load and validate custom rules
→ compile complete candidate outputs in memory or isolated temp storage
→ compare candidate hashes with files and manifest ownership
→ print add/modify/delete/backup/skip plan
→ after authorization, backup touched files and write an operation journal
→ commit candidate files
→ on failure, restore from journal
→ write manifest last
→ run doctor checks and print summary
```

Backup directory names must match `^[0-9]{8}T[0-9]{6}Z-[0-9A-HJKMNP-TV-Z]{26}$`, for example `.lingar/backups/20260816T120000Z-01J5F7M3A9K2P4Q6R8S0T1V2W3/`. `operation.json` records original path, backup path, prior hash and intended action. Automatic rollback belongs to the same invocation; manual recovery remains available until an explicit future cleanup policy removes the backup.

- [ ] **Step 5: 写入五种 Agent 的适配决策**

Use:

```markdown
| Agent | 通用入口 | 领域输出 | 作用域机制 | 关键限制 |
| --- | --- | --- | --- | --- |
| Cursor | `.cursor/rules/lingar-common.mdc` | 例如 `.cursor/rules/lingar-frontend-vue-router.mdc` | `globs`、`description`、`alwaysApply` | 不生成 `.cursorrules`；避免与根 `AGENTS.md` 重复正文 |
| Codex | 根 `AGENTS.md` 受管区块 | 必要的子目录 `AGENTS.md` | 从根到工作目录的层级发现 | 根摘要为默认 32 KiB 组合上限保留安全余量 |
| Claude Code | 根 `CLAUDE.md` 受管区块 | `.claude/rules/lingar/**/*.md` | `paths` frontmatter 或默认加载 | 根文件只保留导入、概述和冲突优先级 |
| Qoder | 根 `AGENTS.md` 共享受管区块 | `.qoder/rules/lingar/**/*.md` | Always、Model Decision、Specific Files | 生成前校验活跃规则总字符数不超过 100,000 |
| VS Code/GitHub Copilot | `.github/copilot-instructions.md` 受管区块 | `.github/instructions/lingar-*.instructions.md` | `applyTo` | 不依赖外部绝对路径 |
```

Cite each official URL and separate official behavior from LingAR design decisions.

- [ ] **Step 6: 写入自定义规则路由和冲突行为**

Specify:

- `custom/common` is eligible for every enabled Agent and task;
- `custom/frontend/{technology}` only applies to matching frontend scope;
- `custom/backend/{language}` only applies to matching backend language scope;
- deeper technology directories narrow rather than broaden scope;
- custom rules override conflicting official topics while `doctor` reports both sources and the winner;
- invalid paths, IDs, frontmatter, escaping globs or duplicate IDs block generation;
- unmanaged text outside shared managed blocks is preserved but not propagated to other Agents.

- [ ] **Step 7: 验证技术规格覆盖全部接口**

Run:

```bash
rg -n '^## ([1-9]|1[0-5])\.' docs/specs/规则生成与-Agent-适配规格.md
rg -n 'lingar\.config\.yaml|manifest\.json|sha256|managed-block|operation\.json' docs/specs/规则生成与-Agent-适配规格.md
rg -n 'Cursor|Codex|Claude Code|Qoder|GitHub Copilot' docs/specs/规则生成与-Agent-适配规格.md
rg -n 'common|frontend|backend/java|target sync|update|rollback' docs/specs/规则生成与-Agent-适配规格.md
```

Expected: 15 个章节；配置、manifest、事务、五种 Agent、混合规则和版本行为完整。

- [ ] **Step 8: 提交技术规格**

```bash
git add docs/specs/规则生成与-Agent-适配规格.md
git commit -m "docs: specify rule generation and agent adapters"
```

### Task 5: 创建 npm 发布清单

**Files:**
- Create: `docs/release/npm-发布清单.md`
- Read: `需求说明书.md`
- Read: `docs/reviews/2026-08-16-外部事实核验.md`

**Interfaces:**
- Consumes: 主 PRD 的包身份、Node.js/平台范围和发布验收要求。
- Produces: 构建门禁、tarball 验证、手动发布和发布后检查清单。

- [ ] **Step 1: 验证发布清单尚未创建**

Run:

```bash
test -f docs/release/npm-发布清单.md
```

Expected: 状态码 1。

- [ ] **Step 2: 创建发布清单结构**

Use:

```markdown
# LingAR CLI npm 发布清单
## 1. 发布身份和责任人边界
## 2. 运行时与平台基线
## 3. `package.json` 契约
## 4. npm 文件白名单
## 5. 发布前质量门禁
## 6. tarball 离线安装验证
## 7. Node.js 与操作系统矩阵
## 8. 手动发布步骤
## 9. 发布后验收
## 10. 凭证、安全与失败停止条件
```

- [ ] **Step 3: 固定 package 和文件白名单契约**

Include:

```json
{
  "name": "lingar-cli",
  "version": "1.0.0",
  "type": "module",
  "bin": { "lingar": "dist/cli.js" },
  "engines": { "node": ">=22" },
  "license": "MIT",
  "files": ["dist", "rules", "README.md", "LICENSE", "CHANGELOG.md"],
  "publishConfig": {
    "access": "public",
    "registry": "https://registry.npmjs.org/"
  }
}
```

Add a package layout table derived from “Future CLI source and package repository”: `dist/` contains compiled ESM and the executable entry; `rules/` contains the official catalog; tests, local `.lingar/`, backups and development-only docs are excluded from the published tarball.

Require real `description`, `keywords`, `author`, `repository`, `homepage`, and `bugs` values before publish. Credentials, backups, fixtures, coverage, local state and temporary files must not appear in the tarball.

- [ ] **Step 4: 写入可复制的验证命令**

Document:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run pack:check
npm pack --dry-run
npm pack
```

Fresh-directory flow:

```bash
mkdir lingar-cli-pack-verify
cd lingar-cli-pack-verify
npm init -y
npm install ../lingar-cli-1.0.0.tgz
npx lingar-cli --help
./node_modules/.bin/lingar --version
```

The executor substitutes a newly created temporary directory and actual tarball path; Windows verification must use platform-native equivalents rather than Bash-only logic.

- [ ] **Step 5: 固定平台矩阵和发布后命令**

The matrix includes Node.js 22/24 on Windows/macOS/Linux, with `--help`, `--version`, `init`, `diff`, `doctor`, mixed-source generation and tarball independence.

Post-publish:

```bash
npm view lingar-cli version license repository
npx lingar-cli@1.0.0 --version
npx lingar-cli@1.0.0 --help
```

Check package name/version again immediately before publishing. Unscoped packages are public; the maintainer must satisfy current npm 2FA or approved publishing identity requirements.

- [ ] **Step 6: 验证发布清单完整性**

Run:

```bash
rg -n '^## ([1-9]|10)\.' docs/release/npm-发布清单.md
rg -n 'Node\.js 22|Node\.js 24|Windows|macOS|Linux' docs/release/npm-发布清单.md
rg -n 'npm ci|typecheck|lint|npm test|build|pack:check|npm pack' docs/release/npm-发布清单.md
rg -n 'npx lingar-cli@1\.0\.0|npm view lingar-cli' docs/release/npm-发布清单.md
```

Expected: 10 个章节、完整平台矩阵、质量门禁和发布后命令。

- [ ] **Step 7: 提交发布清单**

```bash
git add docs/release/npm-发布清单.md
git commit -m "docs: add npm release checklist"
```

### Task 6: 建立追踪矩阵并完成跨文档验收

**Files:**
- Create: `docs/reviews/需求追踪矩阵.md`
- Modify: `docs/reviews/2026-08-16-需求说明书审查报告.md`
- Modify: `docs/superpowers/specs/2026-08-16-lingar-requirements-audit-design.md`
- Verify: `需求说明书.md`
- Verify: `docs/product/规则模块目录.md`
- Verify: `docs/specs/规则生成与-Agent-适配规格.md`
- Verify: `docs/release/npm-发布清单.md`

**Interfaces:**
- Consumes: 所有需求编号、canonical module IDs、技术章节和验收场景。
- Produces: 需求覆盖证据、已解决审查项和最终文档入口。

- [ ] **Step 1: 验证追踪矩阵当前不存在**

Run:

```bash
test -f docs/reviews/需求追踪矩阵.md
```

Expected: 状态码 1。

- [ ] **Step 2: 创建追踪矩阵**

Use:

```markdown
# LingAR CLI 需求追踪矩阵

| 需求编号 | 主 PRD 章节 | 模块目录/技术规格 | 验收场景 | 外部依据 | 状态 |
| --- | --- | --- | --- | --- | --- |
```

Add one row for every requirement ID. Status may only be `已覆盖` or `不需要外部依据`; every row must include its PRD section, implementation-facing specification, and verification method.

Group under:

```markdown
## 产品与范围
## 初始化与交互
## 规则管理命令
## 目标 Agent 命令
## 混合规则与模块
## 文件安全与错误
## Agent 适配
## npm 交付
```

- [ ] **Step 3: 标记审查项并更新设计状态**

Add a resolution column to the audit report and map every `AUD-*` finding to a requirement ID or destination section without deleting the finding.

Change the design status to:

```markdown
> 状态：书面规格已确认，文档整改已按实施计划完成
```

Append “最终交付链接” with links to the main PRD, module catalog, technical spec, release checklist, audit report, external verification and traceability matrix.

- [ ] **Step 4: 运行需求编号覆盖检查**

Run:

```bash
audit_dir=$(mktemp -d)
rg -o '([A-Z]+-)+[A-Z0-9]+' 需求说明书.md | sort -u > "$audit_dir/prd-ids.txt"
rg -o '([A-Z]+-)+[A-Z0-9]+' docs/reviews/需求追踪矩阵.md | sort -u > "$audit_dir/matrix-ids.txt"
comm -23 "$audit_dir/prd-ids.txt" "$audit_dir/matrix-ids.txt"
```

Expected: `comm` 无输出。

- [ ] **Step 5: 运行结构、旧口径和格式检查**

Run:

```bash
git diff --check
rg -n '^# |^## ' 需求说明书.md docs/product/规则模块目录.md docs/specs/规则生成与-Agent-适配规格.md docs/release/npm-发布清单.md docs/reviews/*.md
! rg -n -- '--java|domains\.java|统一规则源' 需求说明书.md docs/product/规则模块目录.md docs/specs/规则生成与-Agent-适配规格.md
rg -n 'common|frontend|backend/java' 需求说明书.md docs/product/规则模块目录.md docs/specs/规则生成与-Agent-适配规格.md
rg -n 'Cursor|Codex|Claude Code|Qoder|GitHub Copilot' 需求说明书.md docs/specs/规则生成与-Agent-适配规格.md docs/reviews/2026-08-16-外部事实核验.md
rg -n 'src/(commands|adapters|transaction)|rules/common|rules/frontend|rules/backend/java' docs/specs/规则生成与-Agent-适配规格.md
rg -n '\.lingar/lingar\.config\.yaml|\.lingar/manifest\.json|\.lingar/rules/custom' 需求说明书.md docs/specs/规则生成与-Agent-适配规格.md
```

Expected: 无空白错误；旧领域参数和旧规则源口径无匹配；领域层级、五种 Agent、CLI 源码目录和用户项目目录均有匹配。`.cursorrules` 只允许出现在明确标记其已弃用的外部核验或迁移说明中。

- [ ] **Step 6: 人工执行五份核心文档一致性自查**

Read final documents in this order:

1. `需求说明书.md`
2. `docs/product/规则模块目录.md`
3. `docs/specs/规则生成与-Agent-适配规格.md`
4. `docs/release/npm-发布清单.md`
5. `docs/reviews/需求追踪矩阵.md`

Confirm no unresolved requirement remains; no documents contradict; all v1 commands/modules/Agents remain; every “必须/不得” has a verification method; official facts and LingAR decisions are visibly separated. Fix inconsistencies in their owning document and rerun Steps 4 and 5.

- [ ] **Step 7: 提交追踪与最终验收结果**

```bash
git add docs/reviews/需求追踪矩阵.md docs/reviews/2026-08-16-需求说明书审查报告.md docs/superpowers/specs/2026-08-16-lingar-requirements-audit-design.md 需求说明书.md docs/product/规则模块目录.md docs/specs/规则生成与-Agent-适配规格.md docs/release/npm-发布清单.md
git commit -m "docs: complete requirements traceability review"
```

- [ ] **Step 8: 验证最终仓库状态**

Run:

```bash
git status --short
git log -6 --oneline
```

Expected: 没有本计划遗留的已修改或未跟踪文件；最近提交对应六个任务。若存在执行前就属于用户的无关文件，保持不变并在交付说明中单独列出。
