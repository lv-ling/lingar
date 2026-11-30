# Tailwind CSS 样式与主题规则

## 适用范围

适用于 React、Next.js、Vue 等前端项目的 Tailwind CSS（v3 与 v4）配置对齐、静态类名提取、变体合并与语义化主题治理。

## 版本对齐（v4 vs v3）与语义主题

- **先核对 `package.json` 与全局 CSS 入口再写配置**：
  - **Tailwind CSS v4**：采用 CSS-first 架构，在全局样式中使用 `@import "tailwindcss";` 与 `@theme { ... }` 声明设计 token，配合 `@tailwindcss/vite` 或 `@tailwindcss/postcss`（默认自动发现源码，无需额外生成 `tailwind.config.js`）。
  - **Tailwind CSS v3**：使用 `@tailwind base; @tailwind components; @tailwind utilities;` 与 `tailwind.config.{js,ts}` 的 `content` 白名单（覆盖真实源码目录并排除 `node_modules`）。严禁在 v4 仓库盲目生成 v3 配置或在 v3 仓库写入 `@theme` 指令。
- 颜色、圆角、间距与暗色模式统一绑定语义化设计 token（如 `bg-background`、`text-foreground`、`border-border` 与 CSS 变量），避免在组件中散落大量魔法任意值 `bg-[#1f2937]`。
- 同一前端子应用内避免同时混用 Tailwind CSS 与 UnoCSS，防止层叠顺序冲突与产物体积膨胀；多应用仓库或全局规则模式下按各自配置文件分别生效。

## 静态完整类名、变体合并与 `@apply` 节制

- **类名必须可静态扫描提取**：严禁动态字符串插值拼接类名碎片（如 `` `text-${color}-600` ``、`grid-cols-${cols}`）；状态与尺寸变体一律映射到完整静态类名表（如 `Record<Variant, string>` 或 `cva`）。
- 接收外部 `className` 覆盖的可复用组件，通过 `clsx` + `tailwind-merge`（如 `cn(...)`）安全合并原子类，避免同类属性冲突与滥用 `!important`。
- 节制使用 `@apply`：跨组件复用的 UI 结构优先抽象为框架组件配合变体映射，仅在极少数无法直接挂类的第三方 DOM/富文本容器中局部使用语义样式；交互态须覆盖 `hover:`、`focus-visible:`、`disabled:` 并尊重 `motion-reduce:`。

## 正确示例

```tsx
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const BADGE_VARIANTS = {
  success: 'bg-emerald-600 text-white',
  danger: 'bg-rose-600 text-white',
  neutral: 'bg-slate-100 text-slate-800',
} as const

export function StatusBadge({
  variant,
  className,
  children,
}: {
  variant: keyof typeof BADGE_VARIANTS
  className?: string
  children: string
}) {
  return (
    <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium', BADGE_VARIANTS[variant], className)}>
      {children}
    </span>
  )
}
```

## 反例

```tsx
export function BrokenBadge({ color, size }: { color: string; size: number }) {
  return <span className={`bg-${color}-600 text-[${size}px] !p-2`} />
}
```

该反例动态拼接类名碎片导致 Tailwind CSS 构建期扫描不到对应原子类而在生产环境样式丢失，且滥用 `!` 破坏样式可覆盖性。
