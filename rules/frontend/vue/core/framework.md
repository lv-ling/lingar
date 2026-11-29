# Vue 3 框架基础规则

## 适用范围

适用于 Vue 3 单页应用（SPA）及按需同构项目的启动入口、插件注册、生命周期清理与框架职责边界（默认采用 Composition API 与 `<script setup lang="ts">`）。

## 应用入口与全局注册

- 应用实例在唯一启动入口通过 `createApp` 创建，路由、状态管理、国际化与全局错误处理器（`app.config.errorHandler`）集中安装且保持顺序幂等、可独立测试。
- 全局组件与指令注册仅限全站高频基础能力，业务组件一律按需显式导入；新代码优先通过显式导入、`provide`/`inject` 或组合函数注入能力，避免扩展 `app.config.globalProperties` 或把可变状态挂到 `window`。

## 生命周期与框架边界

- DOM 监听、定时器、观察器与在途请求必须绑定清晰所有者，在组件卸载、`<KeepAlive>` 失活（`onDeactivated`）或依赖切换时确定性清理；`onMounted` 仅编排挂载期副作用，纯数据计算保持普通纯函数。
- 页面聚焦路由级编排，组件负责交互与展示，Pinia 管理跨组件共享状态，API 层隔离传输协议；严禁将职责全部堆入巨型 SFC，也严禁将 `Ref`/`Reactive` 响应式代理直接泄露至网络 DTO 或持久化载荷。
- 启用 SSR/同构渲染的项目中，模块顶层禁止无条件访问 `window`、`document` 或浏览器存储，且首屏客户端初值须与服务端输出一致以避免 hydration 不匹配；禁止耦合 Vue 未公开内部实例结构。

## 正确示例

```ts
const app = createApp(App)

app.use(router)
app.use(pinia)
app.config.errorHandler = (error, instance, info) => {
  reportVueError({ error, component: instance?.$options.name, info })
}

app.mount('#app')
```

## 反例

```ts
window.appState = reactive({ user: null })
createApp(App).mount('#app')
```

该反例将响应式状态暴露在全局 `window` 上，破坏模块所有权与单测隔离。
