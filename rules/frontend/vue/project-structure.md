# Vue 项目目录与命名规则

## 适用范围

仅适用于 Vue 项目的页面、页面私有组件、目录、入口和命名。React 等技术栈不得继承本文的 `index.vue` 结构。

## 命名规范的确定顺序

- 新增目录、文件或符号前，必须先检查项目文档、Lint 配置以及相邻模块的现有命名；已有一致规范时必须沿用。
- 判断现有规范时，以同领域、同层级、仍在维护的多数文件为依据，不以单个历史文件或生成目录为标准。
- 现有命名不一致时，新代码采用本规则默认值，但不得顺带重命名无关文件；存量统一必须作为独立迁移。
- 无明确规范时，目录和普通 TypeScript 文件使用 kebab-case，Vue 组件符号使用 PascalCase。
- 名称必须表达业务领域和职责，禁止 `new-page`、`common-component`、`temp` 等模糊名称。

## Views 页面目录

- `views/` 下先按业务模块分组，再按具体页面分组；`<module>` 和 `<page-name>` 是占位符。
- 页面入口固定为 `src/views/<module>/<page-name>/index.vue`。
- 一个页面目录对应一个路由级页面职责；仅参数不同且结构一致时复用同一页面。
- 除页面入口和实际存在的私有组件外，不得预创建空目录或占位文件。
- 禁止把页面全部平铺在 `views/` 根目录，也禁止添加无业务含义的 `views/modules/pages/` 包装层。

```text
src/views/
└── <module>/
    ├── <page-name>/
    │   ├── index.vue
    │   └── components/              # 页面存在私有组件时按需创建
    │       ├── index.ts
    │       └── <component-name>/
    │           └── index.vue
    └── <another-page>/
        └── index.vue
```

## 页面私有组件

- 只服务单个页面的组件放在 `components/<component-name>/index.vue`。
- `components/index.ts` 是唯一聚合出口，必须显式具名导出。
- 无既有规范时，组件目录使用 kebab-case，组件符号和导出名使用 PascalCase。
- 其他页面不得深层引用页面私有组件；稳定跨页面复用时提升到当前业务模块，共享且无业务依赖时才提升为全局组件。

```ts
export { default as UserSummaryCard } from './user-summary-card/index.vue'
export { default as UserActivityTable } from './user-activity-table/index.vue'
```

## Index 文件与组件名

- 页面和私有组件使用 `index.vue` 时，必须声明明确、全局可辨识的 PascalCase 名称，避免 DevTools、错误栈和 KeepAlive 中全部显示为 `Index`。
- 页面名称使用“模块 + 页面职责 + View”，例如 `UserDetailView`；私有组件使用完整职责，例如 `UserActivityTable`。
- `index.ts` 只聚合当前边界的公开 API，禁止无差别 `export *`。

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
├── new-page.vue
└── common-component.vue
```

该结构缺少业务边界，页面和组件职责不可辨识，也无法稳定扩展模块路由。

## 自检清单

- [ ] 是否先确认并沿用了项目现有命名规范？
- [ ] 页面是否遵循 `views/<module>/<page-name>/index.vue`？
- [ ] 私有组件是否按需创建并通过 `components/index.ts` 显式导出？
- [ ] 是否阻止其他页面深层引用私有组件？
- [ ] 每个 `index.vue` 是否具有可辨识组件名？
- [ ] 是否避免空目录、占位文件和模糊命名？
