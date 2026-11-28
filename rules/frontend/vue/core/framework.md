# Vue 3 框架基础规则

## 适用范围

适用于 Vue 3 客户端单页应用（SPA）及按需同构项目的启动入口、单文件组件（SFC）基础约定、插件安装、运行时边界与生命周期。默认使用 Composition API 与 `<script setup lang="ts">`；存量 Options API 可渐进迁移，但同一组件内不得维护两套相互复制的状态。

- 本规则仅适用于 Vue。React、Angular、Svelte 等技术栈必须使用各自独立的框架规则。
- 跨框架只共享 TypeScript、网络、国际化、存储、安全和构建等明确声明为框架无关的规则。

## 应用启动与全局能力

- 应用实例必须在唯一启动入口创建；插件、全局错误处理、路由、状态和国际化能力在入口集中安装。
- 全局注册只用于全应用稳定高频的基础能力；业务组件按需显式导入，不得全部注册为全局组件。
- 插件安装必须幂等、顺序明确并可测试，不得依靠文件导入副作用隐式修改应用行为。
- `app.config.globalProperties` 仅用于必要兼容层，新代码优先使用显式导入、`provide`/`inject` 或组合函数。
- 开发调试能力必须在生产构建中关闭，不得把调试入口或 mock 状态挂到 `window`。

## 生命周期与运行环境

- DOM 监听、订阅、定时器、观察器和异步请求只能在其所有者生命周期内存在，组件卸载、`KeepAlive` 失活或依赖变化时必须清理。
- `onMounted` 不应成为所有初始化逻辑的杂糅容器；纯数据转换保持普通函数，业务加载由页面或领域 composable 拥有。
- 应用级异常处理（`app.config.errorHandler`）用于监控上报和受控降级，不得吞掉异常后让界面继续停留在假成功状态。
- 当项目启用 SSR/同构渲染时，模块顶层不得无条件访问 `window`、`document` 或浏览器存储，且客户端 hydration 初值必须与服务端输出一致；纯客户端 SPA 无需引入 SSR 抽象负担。

## 框架边界

- 页面负责路由级编排，组件负责交互和展示，store 负责跨组件共享状态，API 服务负责传输协议；不得把所有职责堆入单个巨型 SFC。
- Vue 运行时对象、组件实例和响应式代理（`Ref`/`Reactive`）不得泄露到纯领域模型、API DTO 或持久化载荷中。
- 禁止依赖 Vue 私有内部属性、组件内部实例结构或未公开编译产物；框架升级须同步验证编译器、类型工具与测试套件兼容性。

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

该反例通过全局对象隐藏状态所有权，破坏测试隔离并可能导致跨会话状态残留。

## 自检清单

- [ ] 应用实例、插件和全局错误处理是否集中在唯一入口？
- [ ] 全局注册和全局属性是否保持最小范围？
- [ ] 生命周期副作用是否具有明确所有者和卸载清理路径？
- [ ] 若启用 SSR，是否隔离了浏览器全局对象与 hydration 不稳定初值？
- [ ] Vue 响应式代理与实例细节是否被限制在视图/状态适配层？
