# Pinia 状态规则

## 适用范围

适用于 Pinia store 的共享状态边界、Setup Store 建模、显式 `reset()` 重置、异步 action 竞态控制与受控持久化。

## 状态边界与 Setup Store 重置规范

- 仅跨组件或跨路由协同且具业务生命周期的客户端状态进入 Pinia；单组件局部交互态留在组件内，需通过链接分享或刷新保留的筛选/分页以路由 URL 为权威源；禁止将 DOM 节点、组件实例、Router 或 `AxiosResponse` 存入 state。
- 按业务领域拆分 store，保持唯一稳定 store ID 与单向无环依赖，禁止 store 反向导入页面组件或直接触发弹窗/路由跳转；组件解构 state 与 getter 必须使用 `storeToRefs`，对外优先暴露 `readonly` 状态引用与语义化 action，getter 保持无副作用纯派生计算。
- **Setup Store 必须显式实现 `reset()`**：**采用函数式 Setup Store（`defineStore('id', () => ...)`）时，Pinia 内置不提供默认 `$reset()`，直接调用 `store.$reset()` 会在运行期抛出异常**；必须显式定义并导出 `reset()` 方法（或通过统一插件实现），在登出、切换账号或切换租户时中止在途请求并彻底清空敏感状态。

## 异步 Action、持久化与 SSR

- action 封装状态转换与并发一致性（底层传输委托 API 服务层），使用 `AbortController` 或请求序号防止慢响应覆盖新状态；取消分支静默收尾，真实异常回滚半完成修改并向上抛出归一化错误。
- 默认不持久化 store；确需跨刷新保留非敏感偏好时仅挑选最小字段集、附带版本号并在恢复时按 `unknown` 校验 schema，严禁直接序列化完整 `$state` 或长期认证秘密（遵循 `frontend.storage`）。
- 启用 SSR/同构渲染时每请求独立创建 `createPinia()` 实例，防止跨请求状态泄漏；单元测试每个用例挂载独立 Pinia 实例。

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
      if (controller.signal.aborted) return
      status.value = 'error'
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
export const useSessionStore = defineStore('session', () => {
  const profile = ref<any>(null)
  const refreshToken = ref(localStorage.getItem('refresh_token'))
  return { profile, refreshToken }
})

// 登出时直接调用 useSessionStore().$reset() —— Setup Store 未实现重置函数将直接抛运行期异常
```

该反例在 store 与 `localStorage` 中暴露长期凭证、使用 `any` 放弃建模，且依赖 Setup Store 不存在的内置 `$reset()` 导致登出崩溃。
