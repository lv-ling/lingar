# Changelog

## 1.1.1

- 全面修正规则库（官方规则目录升级至 `v1.4.1`）中的 9 处 P0 技术与示例缺陷：修复 MyBatis-Plus `update(null, wrapper)` 导致 `@Version` 乐观锁与自动填充静默失效、补充多租户/逻辑删除前置注入 `WHERE` 后 `BlockAttackInnerInterceptor` 对空业务条件失明的防护断言、区分 Java 17 与 Java 21+ `switch` 类型模式匹配语法基线与 POJO 布尔字段禁 `is` 前缀约定、阐明 Redisson 传入正数 `leaseTime` 关闭 Watchdog 续期的互斥边界、补充 JDK 21+ 虚拟线程防 pinning 与禁池化红线、修复 Vue `watch` 取消请求未捕获 `AbortError`、去除 `watchEffect` 冗余 `onScopeDispose` 与 SSR 未保护 `document` 访问、修正异步交互按钮响应式 `loading` 状态、补充 Pinia Setup Store 无内置 `$reset()` 警示，以及修正 UnoCSS `content.pipeline` 机制描述与 Vite 共享规则框架中立化。
- 重构 `rules/catalog.json` 触发路由与规则瘦身提效：移除全量 57 份规则末尾纯复述性质的 `## 自检清单` 与跨文件重复教条（整体规则体积缩减约 25%–35%），彻底消除 `{a,b}` 花括号 glob 在跨 Agent 逗号拼接下的截断风险；移除 `frontend.vite` 的 `**/src/**/*`、前后端 `testing` 规则的主代码路径与后端宽泛的 `**/src/main/resources/**/*`，补齐 `*Config.java`、`*Dto.java`/`*Vo.java`、`*Dao.java`、`*TypeHandler.java`、`hooks/**`、`use*.ts`、`utils/request.ts`、`settings.gradle(.kts)` 及无 `src/` 根目录前端结构。
- 优化 Claude Code 与 GitHub Copilot 根文件受管路由块体积（改用精简规则清单替代重复打印全量 glob 列表），并将交互式 `init` / `add` 技术栈菜单升级为 `catalog.domains` 元数据动态驱动且支持元框架依赖闭包过滤，为后续扩展 React / Next.js / Tailwind CSS 等多技术栈解除耦合。

## 1.1.0

- 新增零外部依赖的终端交互式 TUI 选择器模块（`src/ui/prompts.ts`）：基于原生 ANSI 与 `node:readline` 提供支持 `↑/↓` 移动、`Space` 勾选/取消、`a` 全选切换、超长列表滑动视口滚动（默认 12 行分页防折行）、必填防空提示与 `Esc`/`Ctrl+C` 安全取消的 `select`、`multiselect` 与 `confirm` 组件。
- 全面升级 `rulecast init` 交互式引导体验：在未传 `-g`/`--cwd` 时支持交互式选择项目级或全局级作用域，按步骤完成领域、前后端技术栈（含无框架纯语言基线过滤）、可选模块与自动探测预勾选的目标 Agent 选择，并通过交互式 `confirm` 确认写入计划。
- 升级 `rulecast add`、`rulecast remove` 与 `rulecast target add/remove` 交互式多选菜单与批量参数支持：在 TTY 终端下无参数执行可直接打开键盘多选面板，同时支持命令行传入多个模块或 Agent（逗号分隔或空格分隔，单事务原子提交）。
- 消除交互式 `rulecast add` 的跨领域与依赖阻力：在 TTY 交互模式或携带 `--with-deps` 时，自动允许补齐必需依赖闭包并透明打印 `依赖补齐：...`，对尚未启用的 `frontend` / `backend` 领域按目标模块的依赖闭包自动初始化对应语言与可选框架，并为 `MODULE_UNKNOWN` 提供清晰的恢复指引。

## 1.0.0

- 发布 `@linglab/rulecast`（CLI 命令 `rulecast`）首个正式版本（官方规则目录 `v1.4.0`，共 24 个模块、57 份聚焦规则），支持 Cursor、Codex、Claude Code、Qoder 与 VS Code/GitHub Copilot 五种目标 Agent 适配。
- 提供 `init`、`add`、`remove`、`list`、`update`、`diff`、`doctor` 与 `target list/add/remove/sync` 八个命令族，内置依赖闭包解析、漂移检测、共享受管区块保留、操作备份与失败自动回滚。
- 建立对称可扩展的 4 层规则目录（`common/`、`frontend/{shared,vue}/`、`backend/{shared,java}/`）：新增跨栈 `common.security` 与 `common.git` 基线，拆分跨语言 `backend.redis`、`backend.openapi` 与 Java 专属 Spring Data Redis、Springdoc 集成规则。
- 交付前端通用与 Vue 3 规则体系：Vue 核心拆分为 8 份聚焦主题，配套框架无关的 TypeScript、Vite、Axios、UnoCSS、ECharts、国际化、浏览器存储（区分 Cookie 长期凭证与短期访问令牌）与通用交互反馈规则。
- 深化 Java 后端规则体系：覆盖 Java 17/21（`record`、`sealed interface`、穷尽 `switch`）、Spring Boot 构造器注入、MyBatis/MyBatis-Plus（标准拦截器顺序与逻辑删除唯一索引安全模式）、Redisson 与 Spring Security，并支持 Maven/Gradle 多模块与前端嵌套工作区 glob 匹配。
- 实现由 catalog 元数据驱动的多语言与可选框架配置模型，支持 `--frontend-framework none` / `--backend-framework none`、Monorepo 领域子目录 `root` 作用域前缀以及多语言自定义规则覆盖。
- Cursor 适配器精准对 `common.*` 与 `custom.common.*` 启用 `alwaysApply: true`，Claude Code 适配器对全局 `**/*` 规则自动省略 `paths` 限制，Codex 适配器使用根 `AGENTS.md` 路由至 `.rulecast/rules/codex/` 详细正文。
- 支持 `--global` / `-g` 用户级全局规则安装与全命令生命周期管理（`~/.rulecast/` 状态隔离、`~/.rulecast/rules/custom/` 全局自定义规则、`RULECAST_GLOBAL_HOME` 沙箱覆盖，以及 `-h`/`-v` 短选项）：按各 Agent 真实全局发现机制输出至 `~/.claude/{CLAUDE.md,rules/rulecast/*.md}`、`~/.codex/AGENTS.md` + `~/.rulecast/rules/codex/`、`~/.cursor/skills/rulecast-*/SKILL.md`、`~/.qoder/{AGENTS.md,rules/rulecast/*.md}` 与 `~/.copilot/{copilot-instructions.md,instructions/*.instructions.md}`。
- 提供 Node.js 22/24 × Windows、macOS、Linux CI 矩阵和离线 tarball 安装验证门禁。
