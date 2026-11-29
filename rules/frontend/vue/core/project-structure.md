# Vue 项目目录与命名规则

## 适用范围

适用于 Vue 3 项目的页面组织（声明式视图目录或类型化文件路由）、页面私有子组件边界、反桶文件约束与组件命名。

## 既有约定与一等页面组织形态

- 新增目录或文件前先对齐仓库既有结构（`src/pages/`、`src/views/` 或特性模块 `src/features/`），同一项目保持单一目录规范，禁止在功能提交中顺带混入另一套风格或重命名无关存量文件。
- 页面入口支持以下一等合法形态（按项目路由方案选定并保持一致）：
  1. **类型化文件路由**（如 `unplugin-vue-router`）：按路由路径组织于 `src/pages/`（如 `src/pages/users/index.vue`、`src/pages/users/[id].vue`），页面私有实现放入路由扫描排除目录以免被误生成路由。
  2. **声明式模块目录入口**：`src/views/<module>/<page-name>/index.vue`（适合带私有 `components/` 或局部 composable 的复杂页面）。
  3. **声明式具名单文件**：`src/views/<module>/<PageName>View.vue`（适合无私有子组件的独立页面，避免单文件多套一层目录）。

## 私有组件边界、反桶文件与组件名

- 仅服务单个页面的子组件就近置于所属页面的私有 `components/` 目录，禁止其他页面跨目录深层引用；多页面稳定复用时提升至业务模块公共目录，完全脱离具体业务语义后才进入全局 `src/components/`。
- **禁止机械创建 `index.ts` 桶文件（barrel file）**：模块与页面内部统一按明确相对路径导入具体文件；仅在跨模块公开边界确需稳定入口时才建立显式具名导出的 `index.ts`，严禁无差别 `export *`。
- 凡以 `index.vue` 或动态路由段（如 `[id].vue`）命名的组件，必须通过 `defineOptions({ name: 'UserDetailView' })` 显式声明全局唯一 PascalCase 名称，确保 Vue DevTools 调试栈与 `<KeepAlive>` `include` 匹配准确。

## 正确示例

```vue
<!-- src/pages/users/[id].vue 或 src/views/user/user-detail/index.vue -->
<script setup lang="ts">
defineOptions({ name: 'UserDetailView' })
</script>
```

## 反例

```text
src/views/
├── page1.vue
└── components/
    └── index.ts   # export * from './UserCard.vue' —— 无差别重导出全部内部组件
```

该反例页面命名缺乏业务语义，并通过 `export *` 桶文件放大跨页耦合、削弱构建 tree-shaking。
