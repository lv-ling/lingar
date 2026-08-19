# Vue 响应式与副作用规则

## 适用范围

适用于 `ref`、`reactive`、`computed`、watcher、异步竞态和响应式资源清理。

## 状态所有权

- 最小化可变源状态；能从已有状态推导的值必须使用 `computed`，不得维护同步副本。
- 同一状态只能有一个所有者。props、store、本地 ref 和 URL 之间同步时必须定义主数据源和方向。
- 根据语义选择 `ref`、`reactive`、`shallowRef` 和普通常量；大型不可变数据和第三方实例不应被深度代理。
- 解构响应式对象时必须保持响应性；需要解构 store 时使用 `storeToRefs`。
- 不得把响应式代理直接传入持久化、网络 DTO 或领域模型。

## Computed 与 Watcher

- `computed` getter 必须无副作用，不得请求、写存储、埋点或修改其他状态。
- watcher 必须监听最窄依赖，并说明为何不能用 computed 或显式事件替代。
- 禁止默认深度监听大型对象；应监听稳定标识或拆分状态。
- watcher 创建的请求、定时器和订阅必须在失效时通过 cleanup 取消。
- 多个 watcher 不得相互写入形成隐式状态机或循环更新。

## 异步与竞态

- 参数变化触发异步任务时，必须取消旧任务或使用序号保证旧结果不能覆盖新状态。
- loading、success、error 和 cancelled 必须具有明确互斥语义。
- 组件卸载后不得继续写入页面状态或显示过期错误。

## 正确示例

```ts
watch(
  () => props.userId,
  async (userId, _previous, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    user.value = await getUser(userId, controller.signal)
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

该反例深度监听并修改同一对象，容易形成重复请求、循环更新和旧响应覆盖。

## 自检清单

- [ ] 是否只有最小源状态和单一所有者？
- [ ] 派生值是否使用无副作用 computed？
- [ ] watcher 是否必要且监听最窄依赖？
- [ ] watcher 资源是否在失效和卸载时清理？
- [ ] 异步结果是否防止乱序覆盖？
