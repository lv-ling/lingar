# Vue 组合函数规则

## 适用范围

适用于 Vue composable 的命名、输入、返回值、副作用、共享状态、SSR 和测试边界。

## 职责与命名

- 可复用有状态逻辑使用以 `use` 开头的 camelCase 名称；纯转换保持普通函数。
- 一个 composable 只封装一个可描述能力，禁止返回包含无关状态和操作的巨型对象。
- 提取 composable 可以用于复用或组织复杂组件，但不得只为减少组件行数制造无边界转发层。

## 输入与返回值

- 公共 composable 的响应式输入应明确接受值、ref 或 getter，并在需要时使用 `toValue` 统一读取。
- 输入变化需要触发副作用时，必须在 watcher 或 watchEffect 内读取，保证依赖可追踪。
- 返回值应保持来源清晰；需要调用方解构并保持响应性时优先返回 refs 组成的普通对象。
- 不得把内部可变集合、第三方实例或未经约束的 stop handle 无差别暴露。

## 调用与副作用

- composable 必须在 `<script setup>` 或 `setup()` 的有效上下文同步调用，不得在普通事件回调中按条件创建。
- composable 创建的事件、订阅、观察器、定时器和请求必须自行清理，或返回明确停止函数并声明所有权。
- DOM 专属副作用在客户端生命周期执行，模块顶层不得访问浏览器 API。
- 网络、路由、存储等外部依赖必须通过明确模块或参数获得，不得偷偷修改无关全局状态。

## 共享状态

- 仅复用行为而不共享状态时，每次调用创建独立状态。
- 确需跨组件共享且具有业务生命周期时使用 Pinia；禁止模块级 ref 意外形成无法重置的全局单例。
- 当项目启用 SSR/同构渲染时，共享状态必须按请求隔离。

## 正确示例

```ts
export function useDocumentTitle(title: MaybeRefOrGetter<string>) {
  const stop = watchEffect(() => {
    document.title = toValue(title)
  })

  onScopeDispose(stop)
}
```

## 反例

```ts
const state = ref({})

export function useEverything() {
  window.addEventListener('resize', update)
  return { state, router, apiClient, update }
}
```

该反例隐藏全局单例、泄露无关依赖，并且没有清理事件监听。

## 自检清单

- [ ] composable 是否具有单一职责且命名以 `use` 开头？
- [ ] 响应式输入和返回值契约是否明确？
- [ ] 所有副作用是否会自动或显式清理？
- [ ] 是否避免隐藏全局状态和无关依赖？
- [ ] SSR 是否能够隔离状态并避免浏览器顶层 API？
