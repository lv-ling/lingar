# React 组件契约与组合规则

## 适用范围

适用于 React 19+（及存量 React 18 项目）函数组件的 props 契约、`ref` 传递、条件渲染、静态常量提升与组合边界；优先遵循项目 `package.json` 声明的 `react` 主版本。

## 组件定义与 Props 契约

- **React 19 默认直接将 `ref` 作为普通 prop 传递**（如 `function Input({ ref, ...props }: InputProps)`），不再为新组件包裹冗长的 `forwardRef`（仅在项目锁定 React <=18 时按需使用 `forwardRef`）。
- **严禁在组件函数体内嵌套定义子组件**：每次父组件渲染都会生成新组件类型引用，导致子树被卸载重挂载并丢失表单焦点与内部状态；一律提升至模块顶层并通过 props 传参。
- 将 `props` 视为只读不可变数据，严禁原地 `sort`/`push` 或修改入参属性；非原始默认 props（如 `const EMPTY_ITEMS: readonly Item[] = []`）与无动态依赖的静态 JSX 片段提取至模块顶层，避免每次渲染创建新引用击穿缓存。
- 优先使用 `children` 与显式具名插槽 prop（如 `header`、`footer`）组合 UI，避免通过堆叠大量布尔开关（`isCompact`、`hasIcon`、`noBorder`）制造组合爆炸；互斥外观使用判别联合或 `variant` 字面量。

## 条件渲染与导入卫生

- **数值条件渲染使用三元表达式或显式布尔判断**：严禁写 `items.length && <List />`（当长度为 `0` 时会在 DOM 中渲染出字面量 `0`），改为 `items.length > 0 ? <List /> : null`。
- 禁止为每个子目录机械创建 `index.ts` 并 `export *`（桶文件会阻碍 tree-shaking 与按需编译），直接从具体模块文件导入。

## 正确示例

```tsx
import type { Ref } from 'react'

interface TagOption {
  readonly id: string
  readonly label: string
}

const EMPTY_OPTIONS: readonly TagOption[] = []

interface TagPickerProps {
  options?: readonly TagOption[]
  selectedId: string
  onSelect: (id: string) => void
  ref?: Ref<HTMLDivElement>
}

export function TagPicker({ options = EMPTY_OPTIONS, selectedId, onSelect, ref }: TagPickerProps) {
  return (
    <div ref={ref} role="group">
      {options.length > 0 ? (
        options.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === selectedId}
            onClick={() => onSelect(item.id)}
          >
            {item.label}
          </button>
        ))
      ) : (
        <span>暂无可选项</span>
      )}
    </div>
  )
}
```

## 反例

```tsx
export function BrokenPanel({ items = [], count }: { items?: string[]; count: number }) {
  function Row({ text }: { text: string }) {
    return <div>{text}</div>
  }
  return <div>{count && items.map((x) => <Row key={x} text={x} />)}</div>
}
```

该反例在渲染函数内定义子组件导致每次重渲染丢失子树状态，默认 `[]` 每次新建引用，且 `count === 0` 时会在页面渲染出字面量 `0`。
