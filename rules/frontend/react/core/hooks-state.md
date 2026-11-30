# React 状态与 Hooks 边界规则

## 适用范围

适用于 React 组件与自定义 Hooks 的状态建模、派生计算、`useEffect` 副作用边界、异步取消及 React 19 Actions。

## 派生状态与更新边界

- **派生值必须在渲染期直接计算**：凡可由已有 `props` 或 `state` 推导的值（筛选列表、计数、拼接文案），直接在渲染体计算或仅在实测昂贵时使用 `useMemo`；**严禁使用 `useEffect` + `setState` 同步派生数据**，避免无谓的二次渲染与瞬时不一致。
- **用户交互触发的副作用放在事件处理器或 React 19 Actions 中**：提交表单、触发请求、埋点与路由跳转由 `onClick`/`onSubmit` 或 `useActionState`/`useOptimistic` 驱动，不得通过修改标志位 state 再由 `useEffect` 间接监听执行。
- 昂贵同步初始化使用惰性函数 `useState(() => parseSavedFilter())`，禁止在渲染期直接传调用结果 `useState(parseSavedFilter())` 导致每次渲染重复计算；依赖前值的更新统一使用函数式更新 `setItems((prev) => [...prev, item])`。
- 严格遵守 Hooks 规则：仅在组件或自定义 Hook 顶层无条件调用，严禁放入 `if`、循环或提前 `return` 之后。

## `useEffect` 同步外部系统与清理

- `useEffect` 仅用于与外部系统同步（DOM 观察器、浏览器事件监听、定时器、非 Suspense 客户端拉取）；依赖数组必须诚实完整，优先拆分为稳定的原始类型依赖，禁止为消除告警随意禁用 `exhaustive-deps`。
- 在 `useEffect` 中发起异步请求或订阅时，必须返回清理函数取消 `AbortController` 或解除订阅，并在 `catch` 中判断 `controller.signal.aborted` 忽略正常取消，防止竞态覆盖与卸载后报错。

## 正确示例

```tsx
import { useEffect, useState } from 'react'

export function useOrderDetail(orderId: string) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; data?: Order }>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })

    fetchOrder(orderId, controller.signal)
      .then((data) => setState({ status: 'ready', data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({ status: 'error' })
        console.error('load order failed', error)
      })

    return () => controller.abort()
  }, [orderId])

  return state
}
```

## 反例

```tsx
function UserHeader({ firstName, lastName }: { firstName: string; lastName: string }) {
  const [fullName, setFullName] = useState('')
  useEffect(() => {
    setFullName(`${firstName} ${lastName}`)
  }, [firstName, lastName])
  return <h1>{fullName}</h1>
}
```

该反例用 `useEffect` + `setState` 维护可直接推导的 `fullName`，强行引发多余一次重渲染并在首帧展示空标题。
