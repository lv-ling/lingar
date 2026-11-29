# Vue 测试规则

## 适用范围

适用于 Vue 组件、组合函数与关键用户流程的自动化测试；测试目录、文件后缀与组件测试运行器（如 `vitest` 搭配项目已安装的 `@vue/test-utils` 或 `@testing-library/vue`）优先沿用仓库既有配置，禁止未检查依赖即假定安装了特定测试封装库。

## 面向公开契约断言

- 沿用项目已安装的测试工具（`@vue/test-utils` 的 `mount` 或 `@testing-library/vue` 的 `render`）测试公开行为：输入 props/slots、用户交互、可感知的文本/角色/无障碍状态及发出的 emits，禁止耦合组件私有内部 `ref` 名称或 `wrapper.vm` 未暴露字段。
- 纯计算与转换用轻量单测覆盖；组件交互（含 `loading`、`empty`、`error`、防重复提交）用组件测试验证；跨路由鉴权与核心提交链路用精简端到端测试兜底，缺陷修复须补齐最小防回归用例。
- 含生命周期或 `onScopeDispose` 的 composable 在 `effectScope()` 或最小宿主组件中运行，验证响应式输入变化、异步取消与副作用销毁；禁止 mock Vue 核心响应式原语。

## 用例隔离与异步确定性

- 每个测试用例独立创建 Pinia、Router 实例及受控时钟/网络替身，在 `afterEach` 中彻底恢复 fake timers、全局监听与 mock，严禁跨用例共享可变状态。
- 异步断言须等待明确的 DOM 状态或 Promise 结算，禁止用固定时长 `sleep` 掩盖竞态；快照仅限短小稳定的结构化输出，禁止对整棵复杂组件 DOM 生成大体积快照。

## 正确示例

```ts
// 沿用仓库已安装的 @vue/test-utils（或 @testing-library/vue）验证可见反馈与事件契约
const wrapper = mount(UserEmailForm)
await wrapper.find('input[type="email"]').setValue('invalid')
await wrapper.find('form').trigger('submit')

expect(wrapper.text()).toContain('请输入有效邮箱')
expect(wrapper.emitted('submitted')).toBeUndefined()
```

## 反例

```ts
expect(wrapper.vm.internalForm.email).toBe('invalid')
expect(wrapper.html()).toMatchSnapshot()
```

该反例直接断言组件内部私有字段，并用脆弱的全量 HTML 快照替代真实用户可见行为校验。
