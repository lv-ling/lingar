# Vue Router 规则

## 适用范围

适用于 Vue Router 的路由声明、导航守卫、URL 状态、元信息契约和路由级代码分包。真正的业务授权始终由服务端执行，前端路由只负责体验与入口控制。

- 本文路由结构与 `views/`/`pages/` 页面映射仅适用于 Vue Router 项目；React Router、Next.js、Nuxt 等须使用各自规则。

## 路由设计与组织

- 优先沿用仓库既有的路由拆分结构：中大型多模块应用按业务域拆分为 `src/router/modules/<module>.ts`，中小型应用可直接维护清晰的 `src/router/routes.ts` 或 `src/router/index.ts`；禁止在页面组件运行期随意篡改公共路由表。
- 模块路由优先使用单文件 `src/router/modules/<module>.ts` 导出类型化 `RouteRecordRaw[]`；不必为单文件机械套用 `<module>/index.ts` 目录，也不强制额外维护纯转发的 `modules/index.ts` 桶文件——根 `src/router/index.ts` 可直接显式组合各模块路由（若已有 `modules/index.ts` 则须显式具名导入，禁止 `export *` 或隐式全目录扫描）。
- path 使用稳定、可读的 kebab-case 资源语义；`name` 必须全局唯一，内部跳转优先使用 `{ name, params }` 而非手写路径拼接。
- 必须明确首页、无权限、404 与异步 chunk 加载失败的降级去向；通配 404 置于末尾。
- 路由懒加载必须指向页面级入口（如 `views/<module>/<page-name>/index.vue` 或 `views/<module>/<PageName>View.vue`），禁止将页面私有子组件直接注册为独立路由页。

## 参数、查询和 URL 状态

- `params`、`query`、`hash` 和 `history.state` 均按不可信外部输入解析、校验并赋予明确默认值，禁止多个页面对同一参数使用不兼容的数组或空值格式。
- 需要分享链接、刷新恢复或前进后退保留的筛选、分页、选中态应由 URL 承载；纯瞬时交互留在组件内。
- 同一路由组件在参数变化而实例复用时，必须监听参数变化并取消过期请求，不能只依赖首次 `onMounted`。
- 禁止在 URL 中传递令牌、密码或个人敏感标识。

## Meta 契约与导航守卫

- 通过 `declare module 'vue-router'` 扩展 `RouteMeta` 类型，集中定义 `requiresAuth`、`title`、`roles`、`keepAlive` 等字段，不存放可变实例或魔法字段。
- 全局守卫保持单一职责与确定顺序，只做最小准入判断或重定向；使用返回值控制导航，禁止混用旧式 `next()` 回调。
- 守卫必须避免目标与当前位置相同时的死循环重定向；登录后 `redirect` 回跳参数必须校验为合法站内相对路径，严防开放重定向与 `javascript:` 伪协议。
- 动态注册路由（`addRoute`）仅用于受控权限或插件场景，服务端菜单标识必须映射到客户端白名单组件表，严禁动态 `import()` 任意外部路径。

## 导航结果与测试

- 依赖导航完成后再执行的埋点、菜单收起或焦点切换，必须 `await router.push/replace` 并判断返回结果是否为导航取消/失败。
- 路由测试应覆盖唯一 `name`、404 兜底顺序、守卫放行/拦截/安全回跳、参数边界及懒加载恢复。

## 正确示例

```ts
declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    title: string
  }
}

export const userRoutes: RouteRecordRaw[] = [
  {
    path: '/users/:userId',
    name: 'user-detail',
    component: () => import('@/views/user/user-detail/index.vue'),
    meta: { requiresAuth: true, title: '用户详情' },
  },
]

router.beforeEach((to) => {
  if (to.meta.requiresAuth && !auth.isAuthenticated()) {
    return { name: 'sign-in', query: { redirect: to.fullPath } }
  }
})
```

## 反例

```ts
router.beforeEach(async (to, _from, next) => {
  const menu = await fetch(to.query.menu as string).then((r) => r.json())
  router.addRoute({ path: menu.path, component: () => import(menu.component) })
  next(to.query.redirect as string)
})
```

该反例盲信外部查询参数与动态组件路径，混用 `next` 并造成开放重定向、任意模块加载与重复注册风险。

## 自检清单

- [ ] 路由组织是否尊重仓库既有结构并避免无意义的多余 `index.ts` 桶文件？
- [ ] `name` 是否全局唯一，且懒加载仅指向页面级入口（`index.vue` 或 `*View.vue`）？
- [ ] `RouteMeta` 是否类型化，且未将前端路由显隐当作服务端授权边界？
- [ ] 守卫是否使用返回值、阻断循环跳转，并对 `redirect` 执行站内白名单校验？
- [ ] 参数复用刷新、chunk 加载失败和 navigation failure 是否妥善处理？
