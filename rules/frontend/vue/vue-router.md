# Vue Router 规则

## 适用范围

适用于 Vue Router 的路由声明、导航、URL 状态、守卫、权限前置判断、滚动行为和路由级代码分包。真正的业务授权始终由服务端执行，前端路由只负责体验和入口控制。

- 本文的 `router/modules/<module>.ts` 与 `views/<module>/<page-name>/index.vue` 映射只适用于 Vue Router 项目。
- React Router、Next.js、Nuxt 文件路由等必须使用各自独立规则，禁止直接复用本文目录结构或守卫模型。
- 路由名称唯一、外部输入校验、开放重定向防护和导航可访问性等框架无关原则可以共享，但实现入口由对应路由模块定义。

## 路由设计

- 路由记录必须集中在明确的路由模块中，按业务功能或部署边界拆分；禁止由页面组件在运行时随意修改公共路由表。
- path 使用稳定、可读、面向资源的 kebab-case 结构，不暴露实现类名、数据库主键语义或敏感数据。
- route name 必须全局唯一并使用稳定命名；内部导航优先使用 name 与类型化 params，避免在各处拼接路径字符串。
- 嵌套路由用于表达共享布局和 URL 层级，不得仅为减少重复代码制造与信息架构不一致的深层 URL。
- 必须提供明确的首页、无权限、未找到和路由加载失败去向；通配 404 放在规则末尾并避免吞掉合法动态路由。
- 路由变更涉及公开链接、书签、搜索索引或外部系统时，必须提供兼容跳转或迁移说明。

## 路由目录与模块导出

- 路由必须按业务模块拆分，并与 `views/<module>/` 的模块边界保持对应；`<module>` 是占位符，实际名称沿用项目已有的同级命名规范，无稳定规范时默认使用 kebab-case。
- 默认每个业务模块使用单文件 `src/router/modules/<module>.ts`，导出该模块类型化的 `RouteRecordRaw[]`；只有一份路由表时禁止为了 `index.ts` 增加无意义目录层级。
- 只有模块确实包含多份子路由或路由专属辅助文件时，才可升级为 `src/router/modules/<module>/index.ts`；不得预先创建空目录，也不得同时保留同名 `<module>.ts` 与 `<module>/`。
- `src/router/modules/index.ts` 显式汇总各业务模块路由；`src/router/index.ts` 只负责创建 router、组合基础路由与模块路由、安装全局能力。
- 模块路由文件不得创建 router 实例、安装全局守卫或修改其他模块路由；这些能力由根路由入口统一拥有。
- 聚合文件必须使用显式导入和导出，禁止依赖不透明的全目录自动扫描，也禁止无差别 `export *` 扩大公共接口。
- 页面懒加载路径必须指向页面入口 `views/<module>/<page-name>/index.vue`，不得深层引用页面私有组件作为路由页面。
- 路由模块不得反向成为业务模块的公共依赖；页面和领域代码不能通过导入路由表获取业务配置。

```text
src/router/
├── index.ts
└── modules/
    ├── index.ts
    ├── user.ts
    └── order.ts
```

```ts
// src/router/modules/user.ts
import type { RouteRecordRaw } from 'vue-router'

export const userRoutes: RouteRecordRaw[] = [
  {
    path: '/users/:userId',
    name: 'user-detail',
    component: () => import('../../views/user/user-detail/index.vue'),
    meta: { requiresAuth: true, title: '用户详情' },
  },
]
```

```ts
// src/router/modules/index.ts
import { orderRoutes } from './order'
import { userRoutes } from './user'

export const moduleRoutes = [...userRoutes, ...orderRoutes]
```

## 路由模块与页面边界

- 路由配置负责组件映射和导航元数据，页面组件负责页面编排；数据访问、权限算法和领域规则不得实现于路由配置文件。
- 页面组件默认使用动态导入；首屏或极小公共页面可基于测量结果直接加载，不能机械地为每个组件创建 chunk。
- 路由 chunk 加载失败必须有可恢复策略，例如错误页、受控刷新提示或重新加载，禁止无限自动刷新。
- 动态增加路由只用于明确的插件、微前端或权限菜单场景，并必须处理重复注册、注销、刷新恢复和 404 顺序。
- 不得根据后端菜单直接执行任意组件路径；服务端标识必须映射到客户端维护的允许组件表。

## 参数、查询和 URL 状态

- params、query、hash 和 history state 都是不受信任的外部输入，进入业务层前必须解析、校验、规范化并设置边界。
- URL 应保存需要分享、刷新恢复或浏览器前进后退的页面状态，例如筛选、分页和选中资源；纯瞬时 UI 状态留在组件内部。
- query 的默认值、数组格式、空值和序列化规则必须统一，禁止多个页面各自实现不兼容的解析方式。
- 参数变化但组件复用时，必须显式响应 route params/query 的变化并取消旧请求，不能只依赖首次 mounted。
- 禁止在 URL 中放置 token、密码、完整个人信息和其他会进入历史、日志或 referrer 的敏感数据。

## Meta 契约

- route meta 必须通过 TypeScript 扩展 `RouteMeta` 统一声明；权限、标题、布局、缓存和分析标识不得使用散落的魔法字段。
- meta 字段必须表达稳定声明，不存放组件实例、可变业务对象或需要异步计算的值。
- 权限 meta 表达“该入口期望什么条件”，不得被视为服务端授权结果；按钮显隐同样不能替代接口鉴权。
- 标题、面包屑和分析信息应从匹配路由和明确业务数据组合得出，不在多个守卫中重复修改。

## 导航守卫

- 守卫只做导航所需的最小判断、重定向或取消；耗时数据请求优先放在页面数据层，确需进入前加载时必须展示全局进度并处理失败。
- 全局守卫按认证、授权前置、页面准备等单一职责拆分，并保持可预测顺序；禁止一个巨型 `beforeEach` 承担全部业务初始化。
- 使用返回值完成放行、取消和重定向；不得混用旧式 `next` 与返回值造成重复解析。
- 守卫必须覆盖未登录、会话过期、权限不足、依赖失败和重定向循环；目标地址与当前地址相同时不得再次重定向。
- 登录后回跳地址只能接受站内、已验证的位置，禁止把未经校验的 query 直接赋给 `window.location` 或外部 URL。
- 导航期间的请求应可取消；旧导航完成后不得覆盖新页面状态。

## 导航结果与用户体验

- 依赖导航完成后执行的操作必须 `await router.push/replace` 并识别 navigation failure，不能假设调用即成功。
- 菜单关闭、埋点、焦点恢复和页面通知应在导航结果明确后执行，取消或重定向不能被记录为正常到达。
- 页面切换必须管理标题、滚动和主内容焦点；返回导航应在合理场景恢复滚动位置。
- 加载、无权限、404 和异常页必须可键盘操作并提供明确恢复路径。
- 分析事件使用稳定 route name 或受控业务标识，不得直接上报包含敏感查询参数的完整 URL。

## 安全

- 前端路由守卫不是安全边界；后端接口和资源必须独立鉴权。
- 重定向、下载地址和外链必须验证协议、主机和允许范围，防止开放重定向与 `javascript:` URL。
- 不得通过动态 `import()` 加载用户提供的模块路径，也不得执行服务端返回的任意路由脚本。
- 路由错误日志必须对 params 和 query 进行字段级脱敏。

## 测试

- 路由表测试必须覆盖唯一 name、关键 path、404 顺序、meta 必填字段和动态导入可解析性。
- 守卫测试覆盖放行、取消、回跳、权限不足、会话过期、异常和循环重定向。
- 参数解析测试覆盖缺失、重复、非法编码、超长值和边界数字。
- 关键流程使用内存 history 或端到端浏览器验证前进、后退、刷新、深链接和子路径部署。

## 正确示例

```ts
declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth: boolean
    title: string
  }
}

const routes = [
  {
    path: '/users/:userId',
    name: 'user-detail',
    component: () => import('../views/user/user-detail/index.vue'),
    meta: { requiresAuth: true, title: '用户详情' },
  },
]

router.beforeEach(to => {
  if (to.meta.requiresAuth && !auth.isAuthenticated()) {
    return { name: 'sign-in', query: { redirect: to.fullPath } }
  }
})
```

## 反例

```ts
router.beforeEach(async (to, _from, next) => {
  const menu = await fetch(to.query.menu as string).then(r => r.json())
  router.addRoute({ path: menu.path, component: () => import(menu.component) })
  next(to.query.redirect as string)
})
```

该反例信任 query 和服务端组件路径，可能形成开放重定向、任意模块加载、重复注册和导航循环。

## 自检清单

- [ ] route name、path、404 和兼容跳转是否稳定明确？
- [ ] 路由是否按业务模块拆分，并与 `views/<module>/` 边界一致？
- [ ] 单一路由表是否使用 `modules/<module>.ts`，并避免无意义的 `<module>/index.ts` 目录？
- [ ] 聚合 `modules/index.ts` 与根 `router/index.ts` 是否职责分离？
- [ ] 路由页面是否只指向对应页面的 `index.vue` 入口？
- [ ] 路由参数和 query 是否集中解析、校验并避免敏感数据？
- [ ] meta 是否类型化且没有被当作真正授权？
- [ ] 页面是否按合理边界懒加载并处理 chunk 失败？
- [ ] 守卫是否单一职责、可取消且不会循环重定向？
- [ ] 是否正确等待和处理 navigation failure？
- [ ] 深链接、前进后退、刷新和子路径部署是否经过测试？
