# React 渲染与包体积性能规则

## 适用范围

适用于 React 应用的异步并行度、并发过渡渲染、重渲染隔离、动态分包与长列表性能治理。

## 消除瀑布流与控制重渲染

- **并行启动独立异步任务**：在客户端加载或事件提交中，无相互依赖的异步调用一律通过 `Promise.all` 并行发起，避免串行 `await` 放大等待延迟。
- **区分紧急与非紧急更新**：输入框打字等高优先级交互保持同步更新，将触发大规模列表过滤、Tab 切换或图表重绘的次级状态包裹在 `startTransition` 或配合 `useDeferredValue` 延迟渲染，保持输入流畅。
- **高频瞬态值存入 `useRef`**：滚动偏移、拖拽坐标、定时器句柄或仅在回调中读取的最新值不应写入 `useState`，避免每帧触发全子树重渲染。
- **尊重 React Compiler 现状**：若仓库已启用 React Compiler，勿手写大量机械性的 `useMemo`/`useCallback`；未启用编译器时，仅针对实测昂贵的子树或保持稳定依赖引用的场景使用 `memo`/`useMemo`，不为简单原始运算套 `useMemo`。

## 代码分割与长列表渲染

- 图表、富文本编辑器、地图与大体积弹窗内容使用 `lazy(() => import('./HeavyChart'))` 配合 `<Suspense>` 按需加载，避免拖慢首屏 JS 解析。
- 上千行长列表或复杂数据表格必须采用分页、虚拟滚动（如 `@tanstack/react-virtual`）或 `content-visibility: auto`，严禁一次性将数千 DOM 节点全量挂载；列表 `key` 必须使用稳定业务主键而非数组下标。

## 正确示例

```tsx
import { lazy, Suspense, useDeferredValue, useState } from 'react'

const AnalyticsChart = lazy(() => import('./AnalyticsChart'))

export function OrderExplorer({ rows }: { rows: readonly { id: string; title: string }[] }) {
  const [keyword, setKeyword] = useState('')
  const deferredKeyword = useDeferredValue(keyword)
  const visibleRows = rows.filter((row) => row.title.includes(deferredKeyword))

  return (
    <section>
      <input value={keyword} onChange={(e) => setKeyword(e.target.value)} aria-label="筛选订单" />
      <ul>{visibleRows.map((row) => <li key={row.id}>{row.title}</li>)}</ul>
      <Suspense fallback={<div>加载图表…</div>}>
        <AnalyticsChart count={visibleRows.length} />
      </Suspense>
    </section>
  )
}
```

## 反例

```tsx
import HeavyChart from './HeavyChart'

export function SlowList({ rows }: { rows: { title: string }[] }) {
  const [scrollY, setScrollY] = useState(0)
  return (
    <div onScroll={(e) => setScrollY(e.currentTarget.scrollTop)}>
      {rows.map((row, idx) => <HeavyChart key={idx} title={row.title} offset={scrollY} />)}
    </div>
  )
}
```

该反例同步打入重型图表组件、在滚动事件高频 `setState` 触发全量重绘，且以数组下标作为 `key` 导致复用错乱。
