# Vue 性能规则

## 适用范围

适用于 Vue 应用的按需代码分包、响应式代理深度控制、稳定 props 传递与大数据列表渲染性能治理。

## 度量先行与按需加载

- 优化前须基于生产构建、浏览器 Performance 面板与 Vue DevTools 定位真实瓶颈并对比前后指标，不在无性能问题的路径盲目堆叠脆弱缓存。
- 非首屏路由页与重型交互模块（富文本、图表、代码编辑器、复杂弹窗）通过路由懒加载或 `defineAsyncComponent` 按需拆包，同时避免在首屏关键路径串联多层动态导入瀑布。

## 响应式开销与列表渲染控制

- 大体积只读列表、GeoJSON 或复杂快照数据优先采用 `shallowRef` / `shallowReactive`，避免深层响应式追踪与全树 `deep` watch 开销。
- 传给高频或重型子组件的 props 保持引用稳定，避免在 `v-for` 模板内联每次渲染新建对象或匿名函数导致子组件无谓重渲染；确有实测瓶颈的热点行可配合 `v-memo` 收敛更新条件。
- 超长列表采用服务端分页、客户端分片或虚拟滚动，严禁一次性挂载失控数量的 DOM 节点；滚动、拖拽与 `resize` 高频事件按交互语义做节流或 `requestAnimationFrame` 合并。

## 正确示例

```ts
const allRecords = shallowRef<readonly AuditRecord[]>([])
const visibleRecords = computed(() =>
  allRecords.value.slice(pageStart.value, pageStart.value + pageSize.value),
)
```

## 反例

```vue
<ExpensiveRow
  v-for="(row, index) in tenThousandRows"
  :key="index"
  :options="{ editable: true }"
/>
```

该反例一次性挂载海量节点、使用不稳定索引 `key`，并在每次重渲染时为每行新建内联对象破坏子组件更新跳过。
