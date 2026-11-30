# RuleCast (`rulecast`)

**RuleCast** 是按需选择并安全同步 AI 编码技术规则的声明式 CLI 工具。它内置版本化官方规则目录（当前 `catalog v1.5.0`，涵盖 **27 个模块 / 69 份聚焦规则**），通过确定性渲染、SHA-256 漂移保护、共享文件受管区块保留与事务日志回滚机制，同时支持**项目级作用域（默认 / `--cwd`）**与**用户级全局作用域（`-g` / `--global`）**，一键适配 **Cursor**、**Codex**、**Claude Code**、**Qoder** 与 **VS Code / GitHub Copilot**。

- **按需裁剪**：只生成显式选择的模块及其必需依赖，不把未选技术栈塞进上下文。
- **双作用域隔离**：项目规范落盘仓库目录，个人通用基线通过 `-g` / `--global` 落盘 `~` 用户目录，严格防串写。
- **安全可逆**：每次写入前预览 `ADD / MODIFY / DELETE / SKIP` 计划，保留手写内容，异常自动按事务日志回滚。
- **运行环境要求**：**Node.js >= 22**（已在 Node.js 22 / 24 及 macOS、Linux、Windows 验证，零运行时外部依赖）。

## 目录

1. [安装与快速开始](#1-安装与快速开始)
2. [项目级 vs 全局级（`-g` / `--global`）与各编辑器输出路径](#2-项目级-vs-全局级-g----global与各编辑器输出路径)
3. [命令详解（8 大核心命令）](#3-命令详解8-大核心命令)
4. [选项参数速查表与安全模型](#4-选项参数速查表与安全模型)
5. [内置官方模块清单（Catalog `v1.5.0`）](#5-内置官方模块清单catalog-v150)
6. [项目自定义规则与覆盖机制](#6-项目自定义规则与覆盖机制)
7. [本地开发与贡献](#7-本地开发与贡献)
8. [规格文档链接](#8-规格文档链接)

---

## 1. 安装与快速开始

> 前置条件：请确保本地 `node -v` 为 **Node.js >= 22**。

### 安装方式

RuleCast 发布在 npm 作用域包 **`@linglab/rulecast`** 下，CLI 可执行命令为 **`rulecast`**：

```bash
# 方式一：零安装直接运行（推荐单次体验或 CI 使用）
npx @linglab/rulecast --help
npx @linglab/rulecast -v

# 方式二：全局安装 CLI（推荐日常高频使用，安装后直接使用 rulecast 命令）
npm install -g @linglab/rulecast
rulecast --help
rulecast -v
```

### 30 秒快速上手

全局安装 `@linglab/rulecast` 后，所有命令均直接以 **`rulecast <command>`** 执行：

```bash
# 1) 交互式初始化（终端内使用 ↑/↓ 方向键移动、空格键 Space 勾选/取消、a 全选、Enter 确认）
#    未传 -g 或 --cwd 时可直接选择“当前项目”或“全局用户目录 (~)”
rulecast init

# 2) 交互式增删规则模块或目标编辑器（无参数直接打开键盘多选菜单）
rulecast add
rulecast remove
rulecast target add
rulecast target remove

# 3) 非交互式初始化全栈项目（自动补齐必需依赖并确认写入计划）
rulecast init --common --frontend --backend \
  --modules frontend.vue-router,backend.java.mybatis-plus \
  --agents cursor,claude,codex \
  --with-deps --yes

# 4) 非交互式初始化个人全局通用基线（密钥防泄漏 + Git 提交规范）
rulecast init -g --common --agents cursor,claude,codex --yes
```

> 若未全局安装 CLI，也可通过 `npx @linglab/rulecast <command>` 零安装执行任意命令（例如 `npx @linglab/rulecast init --common --agents cursor,claude,codex --yes`）。

---

## 2. 项目级 vs 全局级（`-g` / `--global`）与各编辑器输出路径

RuleCast 提供**项目级（`project`）**与**全局级（`global`）**两种严格隔离的作用域，所有核心命令均可通过附加 `-g` 或 `--global` 切换到全局模式。

### 2.1 作用域状态与目录对比

| 维度 | 项目级模式（默认 / `--cwd <path>`） | 全局级模式（`-g` / `--global`） |
| --- | --- | --- |
| **根目录解析** | 优先 `--cwd <path>`；未传时向上查找最近 `.git` 根目录，否则使用当前工作目录 | 默认用户主目录 `~`（`os.homedir()`）；测试或隔离环境可通过环境变量 `RULECAST_GLOBAL_HOME` 覆盖 |
| **期望配置文件** | `<project>/.rulecast/rulecast.config.yaml`（默认省略 `scope`，等价 `project`） | `~/.rulecast/rulecast.config.yaml`（固定标记 `scope: global`） |
| **已生成状态与版本锁** | `<project>/.rulecast/manifest.json` | `~/.rulecast/manifest.json`（固定标记 `"scope": "global"`） |
| **自定义规则目录** | `<project>/.rulecast/rules/custom/` | `~/.rulecast/rules/custom/` |
| **事务备份与恢复日志** | `<project>/.rulecast/backups/<operationId>/` | `~/.rulecast/backups/<operationId>/` |
| **Monorepo 子目录范围** | 支持 `--frontend-root` / `--backend-root` | 不支持（全局模式与 `--cwd`、`--frontend-root`、`--backend-root` 互斥） |
| **跨作用域防护** | 误对 `scope: global` 目录执行无 `-g` 命令时直接以 `CONFIG_INVALID` 拒绝 | 误对项目配置目录执行 `-g` 命令时直接以 `CONFIG_INVALID` 拒绝 |

### 2.2 五大目标 Agent 在两种模式下的精确输出路径

| Agent 标识 | 项目级输出路径（相对 `<project>`） | 全局级输出路径（`-g`，相对 `~`） | 作用域加载机制与适配说明 |
| --- | --- | --- | --- |
| `cursor`<br/>(Cursor) | **规则产物**：`.cursor/rules/rulecast-<slug>.mdc` | **全局技能**：`~/.cursor/skills/rulecast-<slug>/SKILL.md` | 项目级使用 `.mdc`（仅 `common.*` / `custom.common.*` 设 `alwaysApply: true`，其余按 `globs` 匹配）；Cursor 不加载 `~/.cursor/rules/*.mdc`，故全局模式生成原生发现的 `~/.cursor/skills/` Agent Skills |
| `claude`<br/>(Claude Code) | **受管区块**：`CLAUDE.md`<br/>**规则产物**：`.claude/rules/rulecast/<slug>.md` | **受管区块**：`~/.claude/CLAUDE.md`<br/>**规则产物**：`~/.claude/rules/rulecast/<slug>.md` | 通用 `**/*` 规则自动省略 `paths:` 作为全局规则生效；文件范围规则保留 `paths:` YAML frontmatter |
| `codex`<br/>(OpenAI Codex) | **受管区块**：`AGENTS.md`（与 `qoder` 按需共享）<br/>**规则产物**：`.rulecast/rules/codex/rulecast-<slug>.md` | **受管区块**：`~/.codex/AGENTS.md`<br/>**规则产物**：`~/.rulecast/rules/codex/rulecast-<slug>.md` | 受管路由区块严格控制在 `32 KiB` 上限内；全局路由显式指向 `~/.rulecast/rules/codex/...`，在任意工作目录均可按需读取 |
| `qoder`<br/>(Qoder) | **受管区块**：`AGENTS.md`（与 `codex` 按需共享）<br/>**规则产物**：`.qoder/rules/rulecast/<slug>.md` | **受管区块**：`~/.qoder/AGENTS.md`（独立维护）<br/>**规则产物**：`~/.qoder/rules/rulecast/<slug>.md` | 使用 `type: specific-files` + `files` frontmatter；提交前强制校验活跃规则总字符数 `<= 100,000` |
| `vscode`<br/>(VS Code / GitHub Copilot) | **受管区块**：`.github/copilot-instructions.md`<br/>**规则产物**：`.github/instructions/rulecast-<slug>.instructions.md` | **受管区块**：`~/.copilot/copilot-instructions.md`<br/>**规则产物**：`~/.copilot/instructions/rulecast-<slug>.instructions.md` | 使用 `applyTo` 声明匹配范围；VS Code 加载全局指令需开启下方设置项 |

> **VS Code / GitHub Copilot 全局规则提示**：在 VS Code IDE 中使用 `-g` 全局规则时，请在用户 `settings.json` 中添加以下配置，使 Copilot Chat 自动加载 `~/.copilot/instructions` 下的路径级 `.instructions.md` 文件：
> ```json
> {
>   "chat.instructionsFilesLocations": {
>     "~/.copilot/instructions": true
>   }
> }
> ```

### 2.3 `--agents auto` 自动探测规则

`--agents auto` 仅根据真实产品痕迹选择目标 Agent（不能与显式 Agent 名称混用；若未检测到任何痕迹则以 `AGENT_AUTO_EMPTY` 退出并提示显式传入 `--agents`）：

- **项目级模式**：检测 `<project>` 下的 `.cursor`（`cursor`）、`AGENTS.md`（`codex`）、`.claude` 或 `CLAUDE.md`（`claude`）、`.qoder`（`qoder`）、`.github/copilot-instructions.md` 或 `.github/instructions`（`vscode`）。**注意**：单独存在 `.vscode/` 目录**不会**被视为启用了 GitHub Copilot。
- **全局级模式（`-g` / `--global`）**：检测 `~`（或 `RULECAST_GLOBAL_HOME`）下的 `.cursor`、`.codex`、`.claude`、`.qoder` 与 `.copilot` 目录。

---

## 3. 命令详解（8 大核心命令）

| 命令 | 读写性质 | 核心职责 |
| --- | --- | --- |
| `rulecast init` | 写入（事务） | 交互式（`↑/↓` + `Space` + `Enter`）或命令行初始化作用域、领域、语言/框架、模块与目标 Agent |
| `rulecast add [modules...]` | 写入（事务） | 交互式多选或批量添加显式模块（支持自动补齐依赖与跨领域初始化）并增量同步产物 |
| `rulecast remove [modules...]` | 写入（事务） | 交互式多选或批量移除显式模块并清理不再被依赖的受管文件 |
| `rulecast list` | 只读 | 列出全部 27 个官方模块及当前 `enabled` / `available` 状态 |
| `rulecast target <subcmd>` | 读 / 写 | 查看（`list`）、交互式/批量新增（`add`）、移除（`remove`）或按锁定版本重建（`sync`）目标 Agent |
| `rulecast diff` | 只读 | 对比期望状态与磁盘实际文件，输出 `ADD/MODIFY/DELETE/SKIP` 计划（适合 CI 漂移门禁） |
| `rulecast doctor` | 只读 | 全面诊断配置、manifest 版本锁、SHA-256 哈希、自定义规则与文件漂移 |
| `rulecast update` | 写入（事务） | **唯一**允许升级 `manifest.json` 中官方 `catalog` 版本锁并迁移产物的命令 |

### 3.1 `rulecast init` — 初始化规则与目标编辑器

支持零门槛键盘交互式向导（`↑/↓` 移动、`Space` 勾选、`a` 全选、`Enter` 确认、`Esc` 取消）与多种非交互场景（全栈、无框架纯语言基线、Monorepo 子目录作用域、用户全局作用域）：

```bash
# 交互式初始化（TTY 终端下通过 ↑/↓ + Space + Enter 逐步选择作用域、领域、技术栈、模块与 Agent）
rulecast init
rulecast init -g

# 全栈项目（启用 common + Vue 3 前端 + Spring Boot 后端 + 附加生态模块）
rulecast init --common --frontend --backend \
  --modules frontend.vue-router,frontend.pinia,backend.java.mybatis-plus,backend.java.redis \
  --agents cursor,codex,claude \
  --with-deps --yes

# Monorepo 项目（仅项目模式：将前端/后端官方规则 globs 自动限定到对应子目录前缀下）
rulecast init \
  --frontend --frontend-root apps/web \
  --backend --backend-root services/order \
  --agents cursor,codex \
  --with-deps --yes

# React / Next.js + Tailwind CSS 前端项目（自动补齐 frontend.react 与 frontend.typescript）
rulecast init --common --frontend --frontend-framework nextjs \
  --modules frontend.tailwindcss \
  --agents cursor,claude,codex \
  --with-deps --yes

# 无特定框架前端 / 后端项目（--frontend-framework none 仅启用 TypeScript 基线 + shared 模块，不引入框架）
rulecast init --frontend --frontend-framework none \
  --modules frontend.vite,frontend.axios,frontend.storage \
  --agents cursor,claude \
  --with-deps --yes

# 全局模式初始化（一次性为全部 5 个编辑器生成用户级通用基线规则）
rulecast init -g --common --agents cursor,codex,claude,qoder,vscode --yes
```

### 3.2 `rulecast add [modules...]` — 添加规则模块

在 TTY 终端直接运行 `rulecast add`（或 `rulecast add -g`）会打开交互式多选菜单（`↑/↓` 导航、`Space` 勾选、`Enter` 确认）；也可在命令行传入一个或多个模块（支持逗号分隔或空格分隔，可写完整 canonical ID 或无歧义短名称）。在 TTY 交互模式或传入 `--with-deps` 时，会自动补齐必需依赖并在尚未启用 `frontend`/`backend` 领域时按需初始化对应领域。

```bash
# 交互式多选新增模块（TTY 终端使用 ↑/↓ + Space + Enter 勾选）
rulecast add
rulecast add -g

# 项目级添加单个或多个模块
rulecast add common.security --yes
rulecast add frontend.axios frontend.pinia --with-deps --yes

# 非交互模式下补齐传递依赖或自动启用缺失领域需显式传入 --with-deps
rulecast add backend.java.mybatis-plus --with-deps --yes
rulecast add backend.java.redis --with-deps --yes

# 全局级添加模块
rulecast add -g common.git --yes
```

### 3.3 `rulecast remove [modules...]` — 移除规则模块

在 TTY 终端无参数执行 `rulecast remove` 可通过键盘多选菜单一次勾选移除多个已启用的附加模块；也可在命令行传入一个或多个模块名。当前领域的基础语言/框架模块（如 `frontend.typescript`、`frontend.vue`、`backend.java`、`backend.java.spring-boot`）受保护，不可通过 `remove` 删除。

```bash
# 交互式多选移除已启用模块（TTY 终端使用 ↑/↓ + Space + Enter 勾选）
rulecast remove
rulecast remove -g

# 项目级移除单个或多个模块
rulecast remove frontend.axios --yes
rulecast remove frontend.axios,frontend.pinia --yes

# 全局级移除模块（若全局仅启用了 common，需至少保留一个已启用模块）
rulecast remove -g common.git --yes
```

### 3.4 `rulecast list` — 查看模块启用与可用状态

只读输出官方目录全部模块（`enabled` 表示已在配置中显式启用，`available` 表示可添加），在未初始化的目录中也可直接浏览模块清单：

```bash
# 查看当前项目模块状态
rulecast list

# 查看全局配置下的模块状态
rulecast list -g
```

### 3.5 `rulecast target <list|add|remove|sync>` — 管理目标编辑器

无需重新选择技术栈即可增删目标 Agent，或在修改 `.rulecast/rulecast.config.yaml` / `.rulecast/rules/custom/` 后按当前锁定版本重新同步所有已启用 Agent：

```bash
# 查看各 Agent 启用状态（enabled / available）
rulecast target list
rulecast target list -g

# 交互式多选增删目标 Agent（TTY 终端下使用 ↑/↓ + Space + Enter）
rulecast target add
rulecast target remove

# 命令行直接新增目标 Agent（支持多个，直接复用已有规则配置）
rulecast target add claude --yes
rulecast target add -g vscode --yes

# 移除目标 Agent（仅清理该 Agent 独占产物，保留共享文件中其他 Agent 区块与用户手写内容；至少保留 1 个 Agent）
rulecast target remove codex --yes
rulecast target remove -g codex --yes

# 按 manifest 锁定的 catalog 版本同步配置与自定义规则变更（绝不静默升级官方规则版本锁）
rulecast target sync --yes
rulecast target sync -g --yes
```

### 3.6 `rulecast diff` — 只读漂移检查与 CI 门禁

只读对比期望配置（含自定义规则）与磁盘实际文件，输出 `ADD / MODIFY / DELETE / SKIP` 计划，**永不修改任何文件**：

- **退出码 `0`**：全部受管产物与期望状态一致（无变化）。
- **退出码 `2`**：检测到未同步的配置变更、缺失产物或受管文件被手工修改（漂移）。

```bash
# 本地或 CI 流水线检查项目规则是否发生未同步漂移
rulecast diff

# 检查全局规则是否存在漂移
rulecast diff -g
```

### 3.7 `rulecast doctor` — 只读健康与完整性诊断

只读检查 `.rulecast/rulecast.config.yaml` 语法与作用域、`.rulecast/manifest.json` 目录版本锁与文件哈希、自定义规则目录/frontmatter/ID/glob 合法性以及磁盘漂移情况，**只报告不写入**：

- **退出码 `0`**：输出 `RuleCast 项目状态健康。` 或 `RuleCast 全局状态健康。`
- **退出码 `2`**：逐行输出问题代码、路径与原因。

```bash
# 诊断项目规则健康度
rulecast doctor

# 诊断全局规则健康度
rulecast doctor -g
```

### 3.8 `rulecast update` — 显式升级官方规则目录锁

升级 `rulecast` CLI 版本后，`target sync` 会锁定既有 `manifest.json` 中的 `catalog.version` 拒绝隐式跨版本改写；只有显式执行 `rulecast update` 才会更新 `catalog` 版本锁，并在同一事务中清理旧版拆分前的遗留受管文件、写入新版规则产物：

```bash
# 升级项目官方规则目录锁并同步产物
rulecast update --yes

# 升级全局官方规则目录锁并同步产物
rulecast update -g --yes
```

---

## 4. 选项参数速查表与安全模型

### 4.1 CLI 全量选项参数表

所有带值选项均支持 `--option <value>` 或 `--option=<value>` 两种写法：

| 选项 | 适用范围 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `-g, --global` | 全局 | `false` | 切换到用户级全局模式（默认 `~`，支持 `RULECAST_GLOBAL_HOME` 环境变量覆盖；与 `--cwd`、`--frontend-root`、`--backend-root` 互斥） |
| `--cwd <path>` | 全局（仅项目模式） | 最近 Git 根或当前目录 | 显式指定目标项目根目录（不能与 `-g` / `--global` 同时使用） |
| `--yes` | 所有写入命令 | `false` | 确认执行已打印的 `ADD/MODIFY/DELETE/SKIP` 写入计划（无 TTY 时必需） |
| `--with-deps` | `init` / `add` | TTY 下自动允许，非 TTY 下 `false` | 授权自动纳入模块声明的必需依赖（`requires`） |
| `--force` | 所有写入命令 | `false` | 当受管文件发生人工修改（哈希漂移）或目标路径已存在非受管同名文件时，授权先备份再覆盖 |
| `--common` | `init` | `false` | 启用跨栈通用领域（未通过 `--modules` 指定具体通用模块时默认启用全部 `stable` 的 `common.*` 模块） |
| `--frontend` | `init` | `false` | 启用前端领域规则 |
| `--frontend-language <lang>` | `init` | `typescript` | 指定前端语言（当前支持 `typescript`） |
| `--frontend-framework <fw\|none>` | `init` | `vue` | 指定前端框架（支持 `vue`、`react`、`nextjs`，或传 `none` 仅启用语言基线与所选 `shared` 模块） |
| `--frontend-root <path>` | `init`（仅项目模式） | — | 限定前端官方规则匹配范围的相对 POSIX 子目录（如 `apps/web`） |
| `--backend` | `init` | `false` | 启用后端领域规则 |
| `--backend-language <lang>` | `init` | `java` | 指定后端语言（当前支持 `java`） |
| `--backend-framework <fw\|none>` | `init` | `spring-boot` | 指定后端框架（支持 `spring-boot`，或传 `none` 仅启用 `backend.java` 语言基线） |
| `--backend-root <path>` | `init`（仅项目模式） | — | 限定后端官方规则匹配范围的相对 POSIX 子目录（如 `services/order`） |
| `--modules <ids>` | `init` | — | 逗号分隔的附加模块列表（支持 canonical ID 或当前领域短名） |
| `--agents <names\|auto>` | `init` | — | 逗号分隔的目标 Agent（`cursor,codex,claude,qoder,vscode`）或 `auto` |
| `--module <id>` | `add` / `remove` | — | 位置参数 `<module>` 的具名等价写法 |
| `--agent <name>` | `target add` / `remove` | — | 位置参数 `<agent>` 的具名等价写法 |
| `--rule-language <locale>` | `init` | `zh-CN` | 规则文档语言（当前固定为 `zh-CN`） |
| `--debug` | 全局 | `false` | 发生未预期错误时在 stderr 输出底层堆栈与内部原因 |
| `-h, --help` | 全局 | `false` | 显示 CLI 帮助信息并以 `0` 退出 |
| `-v, --version` | 全局 | `false` | 显示 CLI 版本号（`1.2.1`）并以 `0` 退出 |

### 4.2 安全写入模型与退出码约定

1. **先预览后执行（`ADD / MODIFY / DELETE / SKIP`）**：所有写入命令在落盘前均先计算完整候选产物并打印文件级变更计划；完全幂等无变化时直接跳过写入。
2. **三级显式授权边界（无隐式猜测）**：
   - `--yes`：**仅确认**终端展示的写入计划，绝不暗中放行未声明的依赖或覆盖人工修改。
   - `--with-deps`：非交互模式下显式授权补齐模块的必需依赖（终端会打印 `依赖补齐：...`；若存在如 `mybatis-plus` 与 `mybatis` 的职责重叠，会输出 `职责重叠：...` 提示）。
   - `--force`：当 RuleCast 通过 `manifest.json` 中的 `sha256` 检测到受管独占文件或受管区块被手工改动（`FILE_DRIFT`），或目标独占文件已存在且不属于 RuleCast（`FILE_CONFLICT`）时，默认拒绝写入（退出码 `2`）；审查 `rulecast diff` 后传入 `--force` 才会先完整备份原文件再执行覆盖。
3. **共享文件受管区块保护**：对于 `AGENTS.md`、`CLAUDE.md`、`.github/copilot-instructions.md`（以及全局模式对应的入口文件），RuleCast 仅更新 `<!-- rulecast:managed:start routing-v1 -->` 与 `<!-- rulecast:managed:end routing-v1 -->` 之间的路由区块，**区块外的用户手写文档内容逐字节保留**；移除对应 Agent 时也仅剥离受管区块而不误删用户正文。
4. **原子写入与事务日志回滚**：每次变更先在 `.rulecast/backups/<operationId>/`（或 `~/.rulecast/backups/<operationId>/`）保存修改前快照与 `operation.json` 事务日志，采用临时文件原子 `rename` 替换，并在最后一步提交 `manifest.json`。中途任何一步失败均按日志逆序自动恢复到操作前状态。
5. **稳定退出码契约**：
   - `0`：执行成功，或 `diff` / `doctor` 检查确认无差异、状态健康。
   - `1`：参数缺失/冲突、配置格式非法、未知模块/Agent、未授权依赖扩展或自定义规则校验错误。
   - `2`：检测到文件漂移/冲突、存在 `diff` 差异、`doctor` 发现异常、`catalog` 版本锁不匹配或无 TTY 缺少 `--yes` 确认。
   - `3`：文件系统写入失败且已触发事务回滚（或回滚异常），输出备份目录路径供核查。
   - `4`：未预期内部错误（可附加 `--debug` 查看详细原因）。

---

## 5. 内置官方模块清单（Catalog `v1.5.0`）

官方规则采用对称可扩展的 4 层目录架构（`rules/common/`、`rules/frontend/{shared,vue,react,nextjs}/`、`rules/backend/{shared,java}/`），当前 `v1.5.0` 共包含 **27 个正式模块**，展开为 **69 份按 `globs` 聚焦生效的规则文档**。

### 5.1 跨栈通用模块（`common.*`：2 个模块 / 2 份规则）

| Canonical ID | 领域内短名称 | 规则数 | 必需依赖 (`requires`) | 说明 |
| --- | --- | :---: | --- | --- |
| `common.security` | `security` | 1 | 无 | 跨技术栈密钥零硬编码、允许列表脱敏与外部输入边界校验约定 |
| `common.git` | `git` | 1 | 无 | 跨技术栈原子提交、提交信息风格继承、分支卫生与锁文件一致性约定 |

### 5.2 前端模块（`frontend.*`：15 个模块 / 31 份规则）

| Canonical ID | 领域内短名称 | 规则数 | 必需依赖 (`requires`) | 职责重叠提示 (`overlaps`) | 说明 |
| --- | --- | :---: | --- | --- | --- |
| `frontend.typescript` | `typescript` | 1 | 无 | 无 | TypeScript 类型、模块和错误处理约定（`--frontend` 默认语言基线） |
| `frontend.vue` | `vue` | 8 | `frontend.typescript` | `frontend.react`, `frontend.nextjs` | Vue 3 框架、项目结构、组件、响应式、组合式函数、可访问性、性能与测试约定（`--frontend` 默认框架） |
| `frontend.react` | `react` | 6 | `frontend.typescript` | `frontend.vue` | React 19 组件契约、Hooks 状态、并发性能、目录结构、无障碍与测试约定 |
| `frontend.nextjs` | `nextjs` | 5 | `frontend.react` | `frontend.vue`, `frontend.vite` | Next.js 15+ App Router、RSC 边界、并行获取与缓存、Server Actions 安全与资源 Metadata 约定 |
| `frontend.vite` | `vite` | 1 | 无 | `frontend.nextjs` | Vite 构建、环境变量与资源约定（跨框架共享） |
| `frontend.vue-router` | `vue-router` | 1 | `frontend.vue` | 无 | Vue Router 声明式/文件路由、守卫和元信息约定 |
| `frontend.axios` | `axios` | 1 | 无 | 无 | Axios 实例、错误归一化与请求生命周期（跨框架共享） |
| `frontend.pinia` | `pinia` | 1 | `frontend.vue` | 无 | Pinia Setup Store 状态、显式 `reset()` 与副作用边界 |
| `frontend.element-plus` | `element-plus` | 1 | `frontend.vue` | 无 | Element Plus 表单、反馈和危险操作约定 |
| `frontend.tailwindcss` | `tailwindcss` | 1 | 无 | `frontend.unocss` | Tailwind CSS v3/v4 版本对齐、静态完整类名、`cn()` 变体合并与语义主题（跨框架共享） |
| `frontend.unocss` | `unocss` | 1 | 无 | `frontend.tailwindcss` | UnoCSS 原子类、shortcuts、Vite/PostCSS 提取管道与主题约定（跨框架共享） |
| `frontend.echarts` | `echarts` | 1 | 无 | 无 | ECharts 生命周期、按需引入和可访问性约定（跨框架共享） |
| `frontend.i18n` | `i18n` | 1 | 无 | 无 | 前端文案、locale、格式化、回退和翻译资源约定（跨框架共享） |
| `frontend.storage` | `storage` | 1 | 无 | 无 | 浏览器存储选型、Token/Cookie 安全、版本迁移和容量约定（跨框架共享） |
| `frontend.interaction` | `interaction` | 1 | 无 | 无 | 异步按钮、语义操作、危险确认和通用交互反馈约定（跨框架共享） |

### 5.3 后端跨语言共享与 Java 模块（`backend.*`：10 个模块 / 36 份规则）

| Canonical ID | 领域内短名称 | 规则数 | 必需依赖 (`requires`) | 说明 |
| --- | --- | :---: | --- | --- |
| `backend.redis` | —（写完整 ID） | 3 | 无 | 跨语言 Redis 缓存建模、一致性、容量与运维约定 |
| `backend.openapi` | —（写完整 ID） | 3 | 无 | 跨语言 OpenAPI 端点契约、Schema、脱敏示例与兼容性治理约定 |
| `backend.java` | `java` | 6 | 无 | Java 语言、项目结构、异常、并发、测试和工程质量约定（`--backend` 默认语言基线） |
| `backend.java.spring-boot` | `spring-boot` | 8 | `backend.java` | Spring Boot 分层、API、配置、校验与错误模型、事务、韧性、可观测性和测试约定（`--backend` 默认框架） |
| `backend.java.mybatis` | `mybatis` | 3 | `backend.java` | MyBatis Mapper、动态 SQL、事务和查询性能约定 |
| `backend.java.mybatis-plus` | `mybatis-plus` | 3 | `backend.java.mybatis` | MyBatis-Plus CRUD、写安全和插件治理约定（与 `backend.java.mybatis` 声明职责重叠提示） |
| `backend.java.redis` | `redis` | 1 | `backend.java`, `backend.redis` | Java Spring Data Redis 客户端、RedisTemplate、CacheManager 与序列化类型安全约定 |
| `backend.java.redisson` | `redisson` | 3 | `backend.java.redis` | Redisson 分布式锁、协调原语和可靠性约定（传递包含 `backend.java.redis` 与 `backend.redis`） |
| `backend.java.spring-security` | `spring-security` | 5 | `backend.java.spring-boot` | Spring Security 认证、会话、授权、Web 防护、审计和测试约定 |
| `backend.java.openapi` | `openapi` | 1 | `backend.java.spring-boot`, `backend.openapi` | Java Springdoc 注解、Bean Validation 映射、分组导出与契约漂移校验约定 |

> **说明**：在启用了 Java 后端的配置中，短名称 `redis` 和 `openapi` 默认指向 `backend.java.redis` 与 `backend.java.openapi`，并通过依赖闭包自动组合跨语言共享层（`backend.redis` / `backend.openapi`）与 Java 客户端集成规则；若仅需跨语言契约层，显式指定完整 ID `backend.redis` 或 `backend.openapi` 即可。

---

## 6. 项目自定义规则与覆盖机制

除了官方模块，你可以在 `.rulecast/rules/custom/`（项目模式）或 `~/.rulecast/rules/custom/`（全局模式）下编写团队或个人专属的 UTF-8 Markdown 规则，目录名与文件名均使用小写 `kebab-case`（不允许符号链接或 `..` 越界路径）。

### 6.1 Frontmatter 契约与目录前缀映射

每份自定义规则必须包含 `id`、`title`、`description` 和非空相对路径 `globs` 四个 YAML frontmatter 字段，且 `id` 必须匹配所在子目录对应的前缀：

| 自定义规则相对路径（相对 `custom/`） | 要求的 `id` 前缀 |
| --- | --- |
| `common/<topic>.md` 或 `common/<subdir>/<topic>.md` | `custom.common`（如 `custom.common.security`、`custom.common.audit`） |
| `frontend/shared/<tech>/<topic>.md` 或 `frontend/<tech>/<topic>.md` | `custom.frontend.<tech>`（如 `custom.frontend.storage`） |
| `frontend/<framework>/core/<topic>.md` 或 `frontend/<framework>/<topic>.md` | `custom.frontend.<framework>`（如 `custom.frontend.vue.component-boundary`） |
| `frontend/<framework>/<module>/<topic>.md` | `custom.frontend.<module>`（如 `custom.frontend.pinia.persistence`） |
| `backend/shared/<tech>/<topic>.md` | `custom.backend.<tech>`（如 `custom.backend.redis.cache`） |
| `backend/<lang>/general/<topic>.md` | `custom.backend.<lang>`（如 `custom.backend.java.transaction`、`custom.backend.go.concurrency`） |
| `backend/<lang>/<tech>/<topic>.md` | `custom.backend.<lang>.<tech>`（如 `custom.backend.java.spring-boot.transactions`） |

### 6.2 新增追加规则 vs 精确覆盖同名官方规则

- **新增追加规则**：当去掉 `custom.` 前缀后的 ID 不与任何已启用官方展开规则重名时，作为补充规则一并编译到所有已启用 Agent。

  示例 `.rulecast/rules/custom/frontend/vue/core/component-boundary.md`：

  ```markdown
  ---
  id: custom.frontend.vue.component-boundary
  title: 组件职责边界
  description: 定义页面组件与业务组件的数据访问边界
  globs:
    - "**/src/**/*.vue"
  ---

  # 组件职责边界

  页面组件不得直接读写底层 `localStorage`，必须通过领域 composable 或 store 访问。
  ```

- **精确覆盖官方规则**：当 `custom.<official-rule-id>` 去掉 `custom.` 后与某条官方展开规则 ID 完全一致时，**自动替换**该条官方规则，而同一模块下的其他官方子规则继续保留。
  - 单文档模块覆盖示例：创建 `.rulecast/rules/custom/common/security/baseline.md` 并声明 `id: custom.common.security`，即可覆盖官方 `common.security`。
  - 多文档模块单主题覆盖示例：创建 `.rulecast/rules/custom/frontend/vue/core/project-structure.md` 并声明 `id: custom.frontend.vue.project-structure`（或 `.rulecast/rules/custom/backend/java/spring-boot/transactions.md` 声明 `id: custom.backend.java.spring-boot.transactions`），即可仅替换该子主题规则，保留 `frontend.vue` 或 `spring-boot` 的其余 7 份官方规则。

### 6.3 校验并同步自定义规则

编辑自定义规则文件后，先校验再同步到所有已启用编辑器：

```bash
# 项目模式：校验并同步自定义规则到所有已启用 Agent
rulecast doctor
rulecast target sync --yes

# 全局模式：校验并同步 ~/.rulecast/rules/custom/ 下的全局自定义规则
rulecast doctor -g
rulecast target sync -g --yes
```

---

## 7. 本地开发与贡献

贡献代码或本地调试 `rulecast` 需要 **Node.js 22 或 24**。

```bash
npm ci
npm run dev -- --help
npm run check
npm run build
npm start -- --help
```

常用开发与发布校验脚本：

- `npm run dev -- <参数>`：通过 `tsx` 直接运行 TypeScript 源码 `src/cli.ts`，适合本地开发调试。
- `npm start -- <参数>`：运行构建后的 `dist/cli.js`。
- `npm run build`：使用 `esbuild` 构建单文件 CLI 产物 `dist/cli.js`。
- `npm run check`：依次执行类型检查（`npm run typecheck`）、ESLint 检查（`npm run lint`）和全部测试（`npm test`）。
- `npm run test:unit`、`npm run test:integration`、`npm run test:package`：分别运行单元、集成和真实离线 tarball 安装冒烟测试。
- `npm run test:coverage`：运行单元与集成测试覆盖率检查。
- `npm run pack:check`：构建并校验 npm 发布包内容与无源码路径泄漏契约。

`npm pack` 会通过 `prepack` 自动触发构建；`npm publish --access public` 会通过 `prepublishOnly` 自动执行完整类型、Lint、测试、覆盖率与包契约检查。

---

## 8. 规格文档链接

完整设计契约与实现规格可在 GitHub 仓库查阅：

- [产品需求说明书（`需求说明书.md`）](https://github.com/lv-ling/rulecast/blob/master/%E9%9C%80%E6%B1%82%E8%AF%B4%E6%98%8E%E4%B9%A6.md)
- [规则模块目录（`docs/product/规则模块目录.md`）](https://github.com/lv-ling/rulecast/blob/master/docs/product/%E8%A7%84%E5%88%99%E6%A8%A1%E5%9D%97%E7%9B%AE%E5%BD%95.md)
- [规则生成与 Agent 适配规格（`docs/specs/规则生成与-Agent-适配规格.md`）](https://github.com/lv-ling/rulecast/blob/master/docs/specs/%E8%A7%84%E5%88%99%E7%94%9F%E6%88%90%E4%B8%8E-Agent-%E9%80%82%E9%85%8D%E8%A7%84%E6%A0%BC.md)
- [npm 发布清单（`docs/release/npm-发布清单.md`）](https://github.com/lv-ling/rulecast/blob/master/docs/release/npm-%E5%8F%91%E5%B8%83%E6%B8%85%E5%8D%95.md)
- [变更日志（`CHANGELOG.md`）](https://github.com/lv-ling/rulecast/blob/master/CHANGELOG.md)
