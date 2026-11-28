# Pinia 状态规则

## 适用范围

适用于 Pinia store 的状态边界、所有权划分、getter、异步 action、受控持久化与测试。Pinia 用于跨组件共享且具有业务生命周期的客户端状态，不是所有数据的默认容器。

## 何时放入 Store

- 仅单组件或父子局部使用的交互状态留在组件或局部 composable；确需跨路由保留或多处协同的客户端状态才进入 store。
- 可分享、可刷新的筛选、分页和排序以路由 URL 为权威源，不在 store 中维护易失步的双份状态。
- 服务端列表缓存、失效与轮询优先评估专用请求/缓存层，避免把全部接口响应永久堆积在全局 store。
- 禁止将 DOM 节点、组件实例、Router、`AxiosResponse` 或不可序列化实例放入 state。

## Store 组织、State 与 Getters

- 按业务领域和状态所有权拆分 store，保持唯一稳定 store ID；store 间依赖单向无环，且禁止 store 反向导入页面组件或直接触发路由跳转/弹窗。
- state 必须类型稳定并具备确定初始值；大型实体集合优先使用 `byId` + 有序 ID 列表规范化建模。
- 组件解构状态与 getter 必须使用 `storeToRefs`；对外优先暴露只读引用与明确业务语义的 action，防止调用方随意篡改内部集合。
- getter 必须是无副作用的纯派生计算，不发请求、不写存储、不改其他状态；命名表达名词/布尔结果（如 `activeUsers`、`canSubmit`）。
- 登出、切换账号或切换租户时必须提供明确的重置路径（`$reset` 或显式清理函数），彻底清除跨身份残留数据。

## 异步 Actions 与持久化

- action 封装状态转换与并发一致性，底层 HTTP 协议细节委托给 API 服务层；显式管理 `idle | loading | ready | error` 状态并在异常时回滚半完成变更。
- 同一资源的并发触发须明确采用取消（`AbortController`）、合并或忽略旧响应策略，防止慢请求覆盖新状态；action 返回结果或抛出规范化错误，不静默吞错。
- 默认不持久化 store。确需跨刷新保留非敏感偏好或草稿时，只持久化最小字段集，带版本号并在恢复时按 `unknown` 校验 schema，禁止直接持久化完整 `$state` 或长期认证秘密（凭证要求见 `frontend.storage`）。
- 当项目启用 SSR/同构渲染时，必须做到每请求独立创建 Pinia 实例、组件外显式传入 `pinia` 实例并对注水状态做安全转义；纯客户端 SPA 无需额外包裹 SSR 上下文。

## 测试

- 每个测试创建独立 Pinia 实例，覆盖初始态、getter 派生、异步成功/失败/取消竞态、身份切换重置及损坏持久化恢复。

## 正确示例

```ts
export const useUserStore = defineStore('user', () => {
  const usersById = ref<Record<string, User>>({})
  const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
  let activeController: AbortController | undefined

  async function loadUser(userId: string): Promise<void> {
    activeController?.abort()
    const controller = new AbortController()
    activeController = controller
    status.value = 'loading'
    try {
      const user = await getUser(userId, controller.signal)
      usersById.value = { ...usersById.value, [user.id]: user }
      status.value = 'ready'
    } catch (error) {
      if (!controller.signal.aborted) status.value = 'error'
      throw error
    }
  }

  function reset(): void {
    activeController?.abort()
    usersById.value = {}
    status.value = 'idle'
  }

  return { usersById: readonly(usersById), status: readonly(status), loadUser, reset }
})
```

## 反例

```ts
export const useAppStore = defineStore('app', {
  state: () => ({ data: {}, refreshToken: localStorage.getItem('refresh_token') }),
  actions: {
    async load(url: string) {
      this.data = await axios.get(url)
      localStorage.setItem('app', JSON.stringify(this.$state))
    },
  },
})
```

该反例将长期刷新凭证与完整 `$state` 落入 `localStorage`，并把原始 `AxiosResponse` 塞进无类型全局状态。

## 自检清单

- [ ] 该状态是否确需跨组件共享，而非局部组件状态或 URL 查询状态？
- [ ] store 拆分是否单向无环，且未直接耦合视图弹窗或路由实例？
- [ ] getter 是否保持纯计算，异步 action 是否处理了并发取消、失败回滚与身份重置？
- [ ] 持久化是否最小化、带版本校验且排除了敏感凭证？
- [ ] 若项目启用 SSR，是否保证了每请求独立 Pinia 实例？
