# Vue 响应式与副作用规则

## 适用范围

适用于 Vue 3.5+ 的响应式状态所有权、props 与 Pinia 解构响应性、`computed`/`watch` 约束及异步请求竞态清理。

## 状态所有权与安全解构

- 保持最小可变源状态与单一数据源，可由现有状态派生的值一律使用无副作用 `computed`，禁止维护手动同步的冗余 `ref` 副本。
- 大型只读数据集与第三方重型实例（图表、编辑器、地图）优先使用 `shallowRef` 或 `markRaw`，避免无意义的深层 Proxy 追踪；严禁把响应式代理直接传入网络 DTO 或持久化存储。
- **保持解构响应性**：Vue 3.5+ 中 `const { userId = 'guest' } = defineProps<Props>()` 在模板与 `computed` 内自动保留响应性，但将其传给 `watch` 或外部 composable 时必须传递 getter `() => userId`；解构 Pinia store 的状态与 getter 必须使用 `storeToRefs(store)`。

## Watcher 边界与异步取消

- `computed` getter 严禁发起请求、写存储或修改其他状态；`watch` 仅用于确需响应数据变化的真实副作用，必须监听最窄依赖，禁止默认对大对象开启 `{ deep: true }` 或让多个 watcher 相互写回形成循环。
- 监听源变化触发异步请求时，必须使用 `AbortController` 配合 `onCleanup`（或 Vue 3.5+ `onWatcherCleanup`）中止过期请求，并在 `try/catch` 中先判断 `if (controller.signal.aborted) return` 静默退出，防止取消请求产生未处理的 Promise rejection 或旧错误覆盖新状态。

## 正确示例

```ts
const { userId = 'guest' } = defineProps<{ userId?: string }>()
const user = shallowRef<User | null>(null)
const errorMessage = ref<string | null>(null)

watch(
  () => userId,
  async (id, _previous, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    errorMessage.value = null
    try {
      user.value = await getUser(id, controller.signal)
    } catch (error) {
      if (controller.signal.aborted) return
      errorMessage.value = normalizeErrorMessage(error)
    }
  },
  { immediate: true },
)
```

## 反例

```ts
watch(state, async () => {
  state.result = await loadEverything(state)
}, { deep: true })
```

该反例深度监听并回写同一响应式对象，且缺少取消与异常隔离，极易引发死循环更新、乱序覆盖与未捕获拒绝。
