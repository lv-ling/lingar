# Vue 项目目录与命名规则

## 适用范围

仅适用于 Vue 项目的页面目录、页面私有组件、模块导出边界和命名约定。React 等其他技术栈不得套用本文的 `.vue` 目录规范。

## 尊重既有约定优先

- 新增目录、文件或符号前，必须先检查仓库既有目录（如 `src/views/` 或 `src/pages/`）、Lint 配置及同模块维护中的文件命名；项目已有一致规范时优先沿用，禁止在局部混入第二套目录风格。
- 存量命名不一致时，新模块采用本规则默认约定，但不得在功能提交中顺带重命名无关历史文件。
- 无既有规范时，目录与普通 TypeScript 文件使用 kebab-case，Vue 组件符号与类型使用 PascalCase。
- 名称必须准确表达业务领域与职责，禁止 `new-page`、`common-component`、`temp` 等模糊命名。

## 页面目录与入口形态

- 页面目录按业务模块分组（如 `src/views/<module>/` 或仓库既有的 `src/pages/<module>/`），禁止把所有页面平铺在顶层目录或叠加无意义的 `views/modules/pages/` 包装层。
- 页面入口支持以下两种明确形态，同一仓库或同一业务域内应保持一致：
  1. 目录入口：`src/views/<module>/<page-name>/index.vue`（适合包含页面私有子组件或局部 composable 的复杂页面）。
  2. 具名单文件：`src/views/<module>/<PageName>View.vue`（适合无私有子组件的独立页面，避免为单个文件额外套一层目录）。
- 除实际存在的页面和私有子组件外，禁止预创建空目录或占位文件。

```text
src/views/
└── <module>/
    ├── <page-name>/
    │   ├── index.vue                # 含私有子组件时采用页面目录
    │   └── components/
    │       └── UserSummaryCard.vue  # 或 user-summary-card/index.vue
    └── UserAuditLogView.vue         # 简单独立页面可直接采用具名 View 文件
```

## 页面私有组件与 Barrel 边界

- 只服务单个页面的子组件放在该页面目录的 `components/` 下；其他页面不得跨目录深层引用私有子组件。
- 禁止在内部目录机械创建 `index.ts` 桶文件（barrel file）：页面内部优先按明确相对路径直接导入子组件；仅在跨模块公开边界确需稳定入口时才建立显式具名导出的 `index.ts`，且严禁无差别 `export *`（与 `frontend.typescript` 模块边界规则保持一致）。
- 当子组件在多个页面稳定复用时，提升到所属业务模块公共目录；脱离具体业务语义后才提升到全局 `src/components/`。

## 组件名可辨识性

- 凡使用 `index.vue` 作为文件名的页面或组件，必须显式声明全局可辨识的 PascalCase 组件名（如 `defineOptions({ name: 'UserDetailView' })`），避免在 Vue DevTools、错误栈和 `<KeepAlive>` 缓存匹配中全部退化为 `Index`。
- 页面组件名建议使用“业务域 + 页面职责 + `View`”，普通组件使用完整业务职责名。

```vue
<script setup lang="ts">
defineOptions({ name: 'UserDetailView' })
</script>
```

## 反例

```text
src/views/
├── index.vue
├── page1.vue
└── components/
    └── index.ts   # export * from './a'; 无差别重导出全部内部组件
```

该反例缺少业务模块边界，页面命名不可辨识，并通过 `export *` 桶文件放大耦合和影响构建摇树。

## 自检清单

- [ ] 是否优先检查并沿用了仓库既有的 `views/`/`pages/` 与文件命名规范？
- [ ] 页面入口是否清晰采用 `src/views/<module>/<page-name>/index.vue` 或 `<PageName>View.vue`？
- [ ] 使用 `index.vue` 的组件是否均通过 `defineOptions({ name })` 声明了明确名称？
- [ ] 是否避免了不必要的内部 `index.ts` 桶文件、无差别 `export *` 及跨页面私有引用？
