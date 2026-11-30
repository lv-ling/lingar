# React 表单、语义与可访问性规则

## 适用范围

适用于 React 组件中的原生 HTML 语义、表单受控边界、`useId` 关联标签、对话框焦点管理与安全渲染。

## 原生语义与按钮陷阱

- **所有非提交按钮必须显式声明 `type="button"`**：HTML 与 React 中 `<button>` 默认等同 `type="submit"`，遗漏 `type` 在嵌套 `<form>` 中会导致点击普通操作按钮意外触发表单提交。
- 使用原生 `<button>`、`<a>`、`<input>` 等语义元素承载交互，严禁给 `<div>`/`<span>` 绑定 `onClick` 假冒按钮而缺失键盘聚焦、`Enter`/`Space` 触发与屏幕阅读器角色。
- 严禁将未经可信白名单净化的 HTML 字符串传入 `dangerouslySetInnerHTML`，普通文本始终依赖 JSX 默认转义渲染。

## 表单受控一致性与无障碍状态

- **保持表单受控/非受控状态一致**：受控输入初始值须为确定字符串（如 `''` 而非 `undefined`），严禁在生命周期中由 `undefined` 切换为字符串触发 React 受控切换告警。
- 使用 React `useId()` 生成唯一 ID 关联 `<label htmlFor={id}>` 与 `aria-describedby` 错误提示，确保 SSR 水合两端 ID 完全一致且多实例不冲突。
- 异步视图显式呈现互斥的 `loading`、`empty`、`error` 与就绪态；弹窗/抽屉须支持 `Escape` 关闭、焦点锁定与关闭后焦点归还触发按钮。

## 正确示例

```tsx
import { useId } from 'react'

export function EmailField({ value, error, onChange }: { value: string; error?: string; onChange: (v: string) => void }) {
  const inputId = useId()
  const errorId = `${inputId}-error`

  return (
    <div>
      <label htmlFor={inputId}>工作邮箱</label>
      <input
        id={inputId}
        type="email"
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? <p id={errorId} role="alert">{error}</p> : null}
    </div>
  )
}
```

## 反例

```tsx
export function BadToolbar({ onReset }: { onReset: () => void }) {
  return (
    <form>
      <div onClick={onReset}>重置</div>
      <button onClick={onReset}>取消</button>
    </form>
  )
}
```

该反例用不可键盘访问的 `<div>` 充当按钮，且未声明 `type="button"` 的 `<button>` 在表单内点击时会意外触发表单提交。
