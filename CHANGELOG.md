# Changelog

## 1.2.1

- 解除非必要的前端模块硬互斥限制，改为温和的 `overlaps` 职责重叠提示：`frontend.tailwindcss` 与 `frontend.unocss`、`frontend.nextjs` 与 `frontend.vite`、`frontend.vue` 与 `frontend.react`/`frontend.nextjs` 均支持按需共存安装（覆盖全局模式 `-g`、多应用 Monorepo 与渐进迁移场景），在 `rulecast init` 中按 `a` 全选不再因 `MODULE_CONFLICT` 报错。
- 修复跨版本升级 CLI 后的 `CATALOG_VERSION_MISMATCH` 交互体验：`rulecast init` 重新初始化时自动允许同步升级至当前 CLI 内置目录版本（仍保留写入前完整变更计划预览与确认）；交互式 `rulecast add` / `remove` / `target add` / `target remove` 在打开选择菜单前即主动检测旧版本锁并询问是否一并升级，避免选完所有模块才报错（`target sync` 与非交互 CI 模式仍严格遵守版本锁）。

## 1.2.0

- 扩展现代前端规则生态（官方规则目录升级至 `v1.5.0`，共 **27 个模块 / 69 份聚焦规则**）：
  - 新增 **`frontend.react`**（6 份规则：`components`、`hooks-state`、`performance`、`project-structure`、`accessibility`、`testing`）：覆盖 React 19 `ref` prop、禁止渲染体嵌套定义子组件、三元条件防数字 `0` 渲染、渲染期派生状态（禁用 `useEffect` 同步派生）、`startTransition`/`useDeferredValue`、`useRef` 瞬态值、`<button type="button">`、`useId` 及 React Testing Library 行为测试。
  - 新增 **`frontend.nextjs`**（5 份规则：`app-router`、`server-client-boundary`、`data-fetching-caching`、`server-actions-route-handlers`、`performance-metadata`）：依赖 `frontend.react` 并自动传递 `frontend.typescript`，覆盖 Next.js 15+ 异步 `params`/`searchParams`/`cookies()`/`headers()`、RSC `'use client'` 叶子下沉与 `server-only`、消除服务端串行瀑布流与 `React.cache()` / `<Suspense>` 流式渲染、Server Actions 独立认证/租户授权/Schema 校验与 `after()`、`next/image` / `next/font` / `next/dynamic` 与 Metadata 契约。
  - 新增 **`frontend.tailwindcss`**（`frontend/shared/tailwindcss/style.md`）：跨 React / Next.js / Vue 通用，覆盖 Tailwind CSS v4（`@import "tailwindcss"` + `@theme`）与 v3（`tailwind.config.*`）版本对齐、静态完整类名提取、`clsx` + `tailwind-merge`（`cn()`）变体合并与语义设计 token。
  - 升级 **`frontend.unocss`** 并建立对称互斥保护：补齐 Vite（`@unocss/vite` `content.pipeline`）与 Next.js / PostCSS（`@unocss/postcss` + `content.filesystem`）双栈指引，并与 `frontend.tailwindcss` 互设 `conflicts`；同步建立 `frontend.vue` 与 `frontend.react`/`frontend.nextjs` 互斥，以及 `frontend.nextjs` 与 `frontend.vite` 互斥。
- 升级交互式 CLI 元框架与互斥过滤能力：`rulecast init` 与 `rulecast add` 自动按当前选定框架的依赖闭包与互斥声明过滤冲突模块（如选择 Next.js 时自动隐藏 Vite 与 Vue 专属模块，启用 Tailwind CSS 后自动隐藏 UnoCSS），并修正 `inferDomainAutoInit` 对元框架（如 `frontend.nextjs`）的精准推断。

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
