# Vue Router 规则

## 适用范围

适用于 Vue Router 的声明式路由或类型化文件路由组织、URL 状态校验、`RouteMeta` 契约与导航守卫（真实权限控制始终由服务端强制执行）。

## 路由组织与页面懒加载

- **尊重既有方案并支持文件路由**：**类型化文件路由**（如 `unplugin-vue-router` 基于 `src/pages/users/[id].vue` 自动生成类型安全路由表）与**声明式模块路由**（按业务域拆分为 `src/router/modules/<module>.ts` 或集中于 `src/router/routes.ts`）均为一等合规方案，同一仓库内保持一致，禁止在页面组件运行期随意篡改公共路由表。
- 声明式模块路由在根路由入口显式具名导入合并，不机械套用纯转发的 `modules/index.ts` 桶文件，严禁 `export *`；应用内跳转优先使用类型化路由路径或全局唯一 `{ name, params }`，避免手写字符串拼接。
- 路由懒加载仅指向页面级入口（`src/pages/**` 路由页、`src/views/<module>/<page-name>/index.vue` 或 `<PageName>View.vue`），禁止将页面私有子组件注册为独立路由；须明确配置末尾 404 兜底、无权限页与异步 chunk 加载失败恢复。

## URL 参数、Meta 契约与导航守卫

- `params`、`query`、`hash` 一律按不可信外部输入解析校验并赋予明确默认值；需刷新恢复或分享链接的筛选/分页由 URL 承载，复用同一组件实例切换路由参数时须监听参数变化并取消过期请求；严禁在 URL 中携带令牌或敏感隐私。
- 通过 `declare module 'vue-router'` 集中扩展类型化 `RouteMeta`（如 `requiresAuth`、`title` / `titleKey`、`roles`、`keepAlive`）。
- 全局守卫保持单一职责，**统一使用返回值控制放行、拦截或重定向**，禁止混用旧式 `next()` 回调；阻断同目标死循环重定向，登录后 `redirect` 回跳参数必须校验为合法站内相对路径（单斜杠 `/` 开头且非 `//`）以阻断开放重定向；动态 `addRoute` 须将服务端菜单标识映射到客户端白名单组件表，严禁动态 `import()` 外部不可信路径。

## 正确示例

```ts
declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    titleKey?: string
  }
}

function isSafeInternalPath(target: unknown): target is string {
  return typeof target === 'string' && target.startsWith('/') && !target.startsWith('//')
}

router.beforeEach((to) => {
  if (to.meta.requiresAuth && !auth.isAuthenticated()) {
    return {
      name: 'sign-in',
      query: isSafeInternalPath(to.fullPath) ? { redirect: to.fullPath } : undefined,
    }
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

该反例混用已不推荐的 `next()`，盲信外部参数执行任意模块动态导入并造成开放重定向漏洞。
