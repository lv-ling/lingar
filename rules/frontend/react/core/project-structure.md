# React 项目目录与模块边界规则

## 适用范围

适用于 React SPA 与组件库项目的目录组织、特性共置、依赖方向和文件命名；仓库已有稳定约定（如 Next.js App Router）时优先沿用。

## 特性共置与清晰分层

- 推荐按业务领域/特性组织目录（如 `src/features/<domain>/{components,hooks,api,types.ts}`）或清晰分层目录（`src/{pages,components,hooks,services}`），保持同一业务域的界面、专属 Hook 与请求适配器就近共置。
- 页面或单一特性私有的子组件与 Hook 留在特性目录内；仅当被两个及以上独立特性稳定复用且不依赖特定业务模型时，才提升至共享 `components/` 或 `hooks/`。
- 展示型 UI 组件与数据传输（HTTP/GraphQL）、浏览器存储及全局状态解耦，通过 props 与回调交互，确保组件可独立预览与测试。

## 命名与单向依赖

- React 组件文件使用 `PascalCase.tsx`（如 `OrderSummaryCard.tsx`），自定义 Hook 文件使用 `useCamelCase.ts`（如 `useDebounce.ts`），纯工具与类型文件使用 `camelCase.ts` 或 `kebab-case.ts` 并保持仓库一致。
- 严格保持单向依赖：`pages/app -> features -> shared(components/hooks/lib)`；严禁跨特性内部私有文件相互引用、循环依赖，以及通过 `index.ts` 的 `export *` 制造隐式全量导出。

## 正确示例

```text
src/
├── features/
│   └── orders/
│       ├── components/OrderDetailDrawer.tsx
│       ├── hooks/useOrderActions.ts
│       └── api/orderApi.ts
├── components/
│   └── StatusBadge.tsx
└── hooks/
    └── useMediaQuery.ts
```

## 反例

```ts
// src/features/orders/index.ts — 严禁机械桶文件与跨特性反向依赖
export * from './components/OrderDetailDrawer'
export * from '../billing/internal/InvoiceHelper'
```

该反例通过 `export *` 破坏打包 tree-shaking，并跨特性直接耦合其他模块的内部私有实现。
