# React 组件与 Hook 测试规则

## 适用范围

适用于 React 组件单元测试、自定义 Hook 测试与关键用户流程测试；优先使用项目 `package.json` 已安装的测试栈（Vitest/Jest、React Testing Library、Playwright）。

## 行为驱动测试与查询优先级

- 以用户可感知行为为核心编写断言，按可访问性角色与语义查询元素（`getByRole`、`getByLabelText`、`getByText`），仅在无合理语义锚点时回退 `data-testid`；严禁依赖组件内部状态字段、DOM 层级或易变样式类名断言。
- 交互操作优先使用 `userEvent.setup()` 模拟真实键盘/点击事件流，验证禁用防重、表单校验提示、错误恢复与焦点流转。
- 异步视图使用 `findBy*` 或 `waitFor` 等待状态收敛，严禁使用固定 `setTimeout` 睡眠等待导致 CI 偶发抖动。

## Hook 生命周期与外部依赖隔离

- 自定义 Hook 通过 `renderHook` 或轻量宿主组件测试初始值、依赖变更、`AbortController` 取消竞态以及卸载后的资源清理（无卸载后报错或泄漏）。
- 网络与外部服务在边界处通过 MSW 或注入依赖进行确定性模拟，禁止测试直接访问真实远程接口或共享可变全局状态。

## 正确示例

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { SubscribeForm } from './SubscribeForm'

test('submits valid email and disables button while pending', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  render(<SubscribeForm onSubmit={onSubmit} />)

  await user.type(screen.getByLabelText('工作邮箱'), 'dev@example.com')
  await user.click(screen.getByRole('button', { name: '订阅' }))

  expect(onSubmit).toHaveBeenCalledWith('dev@example.com')
})
```

## 反例

```tsx
test('brittle test', async () => {
  const { container } = render(<SubscribeForm onSubmit={() => Promise.resolve()} />)
  await new Promise((r) => setTimeout(r, 500))
  expect(container.querySelector('.submit-btn-v2')).toBeTruthy()
})
```

该反例依赖脆弱的 CSS 类名与固定 `setTimeout` 等待，既无法验证用户真实提交行为，又极易在重构或慢速 CI 上误报。
