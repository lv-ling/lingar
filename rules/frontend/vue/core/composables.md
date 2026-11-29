# Vue 组合函数规则

## 适用范围

适用于 Vue 组合函数（composable）的职责命名、`MaybeRefOrGetter` 输入契约、外部资源清理与共享状态隔离。

## 职责、输入与返回值契约

- 封装可复用有状态逻辑的函数以 `use` 开头（camelCase），每个 composable 聚焦单一清晰能力；纯数据转换保持普通函数，禁止拼凑返回海量无关字段的“万能 composable”。
- 响应式参数优先声明为 `MaybeRefOrGetter<T>` 并在 `computed`、`watch` 或 `watchEffect` 内通过 `toValue()` 读取；返回值优先采用由 `ref`（对只读输出包裹 `readonly`）组成的普通对象，支持调用方直接解构且不丢失响应性。

## 作用域清理与状态隔离

- composable 必须在 `<script setup>`、`setup()` 或显式 `effectScope()` 内同步调用（同步创建的 `computed`/`watch`/`watchEffect` 会随当前活跃作用域自动停止，**无需冗余包裹 `onScopeDispose(stop)`**）。
- 注册的浏览器事件、`MediaQueryList`、`ResizeObserver`、定时器或连接等非 Vue 外部资源，必须通过 `onScopeDispose` 注册清理回调（同时兼容组件与独立 `effectScope`），并对 `window`/`document` 访问加 `typeof window !== 'undefined'` 客户端守卫以兼容单测与 SSR。
- 默认每次调用创建独立状态；确需跨组件共享且具业务生命周期的状态交由 Pinia 管理，严禁使用模块顶层可变 `ref` 制造无法重置或跨 SSR 请求串扰的隐式全局单例。

## 正确示例

```ts
import { onScopeDispose, readonly, ref } from 'vue'

export function useMediaQuery(query: string) {
  const matches = ref(false)

  if (typeof window !== 'undefined') {
    const mediaQuery = window.matchMedia(query)
    matches.value = mediaQuery.matches
    const onChange = (event: MediaQueryListEvent) => {
      matches.value = event.matches
    }
    mediaQuery.addEventListener('change', onChange)
    onScopeDispose(() => mediaQuery.removeEventListener('change', onChange))
  }

  return { matches: readonly(matches) }
}
```

## 反例

```ts
const sharedState = ref({})

export function useEverything() {
  window.addEventListener('resize', recalculate)
  return { sharedState, router, apiClient }
}
```

该反例引入无法隔离的模块级单例、在顶层/无守卫环境直接绑事件且从未在作用域销毁时移除监听。
