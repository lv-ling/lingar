# Pinia 状态规则

## 适用范围

适用于 Pinia store 的设计、共享状态所有权、异步 action、持久化、SSR、插件和测试。Pinia 用于跨组件共享且具有业务生命周期的客户端状态，不是所有数据的默认容器。

## 是否使用 Store

- 仅组件内部使用的交互状态留在组件或 composable；需要跨组件共享、跨路由保留或由多个功能协调的状态才进入 store。
- URL 可表达和可分享的筛选、分页、排序应以路由为主数据源，不在 store 中维护无方向的双份副本。
- 服务端数据若需要缓存、失效、去重和后台刷新，应优先评估专用服务端状态方案；不得因“方便”把所有响应永久放入全局 store。
- 表单草稿默认由表单或功能级 composable 持有；只有明确需要跨步骤、跨路由恢复时才进入专用 store。
- 不得把 DOM 节点、组件实例、路由实例、AxiosResponse 或不可序列化第三方对象放入 state。

## Store 边界与组织

- store 按业务能力和状态所有权拆分，不按页面控件或接口数量机械拆分，也不创建包含整个应用的巨型 store。
- store ID 必须全局唯一且稳定；文件名、导出名和 ID 应能明确对应。
- store 的公开 API 只暴露调用方需要的只读状态、getter 和 action；内部集合和中间状态尽量保持私有。
- store 间依赖必须单向、显式并避免初始化循环；跨多个 store 的业务流程由明确的编排层或拥有该用例的 action 协调。
- 禁止 store 直接导入页面组件或依赖视图实现；通知、确认框和路由跳转通常由调用层决定。

## State 设计

- state 必须可初始化、类型稳定并能恢复到确定默认值；同一字段不得在运行期切换不相关类型。
- 使用规范化结构存储大型实体集合，例如 `byId` 与有序 ID 列表，避免在多个 store 中复制可变实体。
- 只保存源状态；可推导值使用 getter，不得在 action 中手工同步多个派生字段。
- 对外暴露状态时保持响应性；组件解构 store 使用 `storeToRefs`，action 可直接解构。
- 直接写 state 只允许简单、局部且公开约定的变更；涉及校验、多个字段或副作用时必须通过 action。
- `$reset` 或等价重置行为必须清楚区分登出、切换租户、离开流程和普通刷新，防止残留跨用户数据。

## Getters

- getter 必须是无副作用的确定性派生值，不发请求、不写存储、不记录埋点，也不修改其他 store。
- getter 返回集合时要考虑引用稳定性和计算成本；高成本查询应规范化数据或设计参数化选择器，而不是反复全量过滤。
- 不得用 getter 隐藏异步行为；异步数据通过 action 加载并以明确状态呈现。
- getter 命名表达结果而非动作，例如 `activeUsers`、`canSubmit`，避免 `getUsers()` 式命名混淆属性与函数。

## Actions 与异步状态

- action 表达业务操作并维护所拥有状态的一致性；请求传输细节由 API 服务层封装。
- 异步 action 必须明确 idle/loading/success/error 等状态，并在 `finally` 或状态机中保证收尾。
- 对相同资源的并发请求必须定义覆盖、合并、排队或取消策略；旧响应不得覆盖新请求结果。
- action 失败不得写入半完成状态；多字段更新应在校验成功后一次提交，必要时保留并恢复先前状态。
- 乐观更新必须保存回滚数据、处理重复操作与服务端冲突，并在失败时提供一致恢复。
- action 不得吞错或只弹消息；应返回稳定结果或抛出规范化错误，让调用层选择交互反馈。

## 持久化与生命周期

- 默认不持久化。确需跨刷新保留时，只保存最小允许字段，并明确存储介质、有效期、版本和清除条件。
- token、密码、密钥、完整用户档案和高敏感业务数据不得因使用方便写入普通 localStorage。
- 持久化数据是外部不可信输入，恢复时必须验证 schema、处理版本迁移，并在失败时安全回退默认状态。
- 登出、切换账号/租户、权限变化和数据过期时必须清除相关 state 与持久化副本。
- 多标签页同步必须定义冲突策略和来源标识，避免 storage 事件形成写回循环。

## SSR 与实例隔离

- SSR 每个请求必须创建独立 Pinia 实例，禁止模块级单例让不同用户共享状态。
- 服务端注入的初始状态在客户端使用前必须安全序列化、转义和验证，防止 XSS 与原型污染。
- store 在组件外使用时必须传入或激活正确 pinia 实例，避免依赖导入顺序和隐式全局状态。
- 仅浏览器可用的存储和 API 必须在客户端阶段访问，服务端渲染路径不得无条件引用 `window`。

## 插件

- Pinia 插件只处理真正横切的能力，例如受控持久化、审计或开发诊断；业务规则应留在具体 store。
- 插件新增的属性必须类型化、命名隔离并有清理机制，不得静默修改所有 action 的成功/失败语义。
- 插件不得默认记录完整 state 或 action 参数；日志与监控使用允许字段清单并排除敏感信息。

## 测试

- store 单元测试使用新实例隔离用例，覆盖默认状态、getter、action 成功、失败、取消、竞态和重置。
- API 服务使用替身注入或模块 mock，但必须保留真实异步和错误语义。
- 持久化测试覆盖无数据、旧版本、损坏数据、过期、登出清除和多标签页冲突。
- SSR 项目必须测试请求间状态隔离和 hydration 一致性。

## 正确示例

```ts
export const useUserStore = defineStore('user', () => {
  const usersById = ref<Record<string, User>>({})
  const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
  let activeRequest: AbortController | undefined

  async function loadUser(userId: string): Promise<void> {
    activeRequest?.abort()
    activeRequest = new AbortController()
    status.value = 'loading'

    try {
      const user = await getUser(userId, activeRequest.signal)
      usersById.value = { ...usersById.value, [user.id]: user }
      status.value = 'ready'
    } catch (error) {
      if (!activeRequest.signal.aborted) status.value = 'error'
      throw error
    }
  }

  return { usersById: readonly(usersById), status: readonly(status), loadUser }
})
```

## 反例

```ts
export const useAppStore = defineStore('app', {
  state: () => ({ data: {}, token: localStorage.getItem('token') }),
  actions: {
    async load(url: string) {
      this.data = await axios.get(url)
      localStorage.setItem('app', JSON.stringify(this.$state))
    },
  },
})
```

该反例形成巨型无类型状态，持久化凭证和完整 state，接受任意 URL，并把 AxiosResponse 泄露进全局状态。

## 自检清单

- [ ] 该状态是否确实需要跨组件共享，而不是局部或 URL 状态？
- [ ] store 是否按业务所有权拆分且依赖方向无环？
- [ ] 派生值是否只存在于无副作用 getter？
- [ ] 异步 action 是否处理 loading、失败、取消、乱序和回滚？
- [ ] 公开 API 是否阻止外部任意修改内部集合？
- [ ] 持久化是否最小、版本化、可迁移且排除敏感信息？
- [ ] SSR 是否做到每请求实例隔离和安全 hydration？
- [ ] 默认状态、失败、竞态、重置和持久化是否有测试？
