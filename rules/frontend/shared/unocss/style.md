# UnoCSS 样式规则

## 适用范围

适用于 Vue、React、Next.js 等前端项目的 `uno.config.*` 配置、Vite/PostCSS 提取管道、语义化 theme token 与 shortcuts 治理。

## 提取管道与语义 Token 治理

- 保持单一清晰的 `uno.config.*` 入口，显式声明 `presets`（如 `presetWind3` / `presetWind4`）与 `transformers`：
  - **Vite 栈（Vue / React SPA）**：`@unocss/vite` 默认通过构建模块图的 `content.pipeline` 自动提取类名，在入口导入 `virtual:uno.css`，仅当需扫描模块图之外的外部模板时按需配置 `content.filesystem`。
  - **Next.js / PostCSS 栈**：通过 `@unocss/postcss` 在全局 CSS 写入 `@unocss all;`（或按层指令），并在 `uno.config.*` 的 `content.filesystem` 中精准限定 `app/**`、`components/**`、`src/**` 等源码目录（严禁扫描 `node_modules` 或 `.next`/`dist`）。
- 颜色、字号、间距、圆角、阴影与断点统一映射语义化 `theme` token（如 `primary`、`surface`、`danger`）及 CSS 变量，暗色与多品牌切换由 token 驱动；同一前端子应用内避免与 Tailwind CSS 混用，多应用或全局规则下按各自配置文件分别生效。
- 明确 `preflights` 与 CSS `layers` 层叠顺序，与组件库共存时通过主题变量对齐优先级，禁止滥用 `!important`。

## 静态类名映射、Shortcuts 与可访问性

- **类名必须可静态提取**：动态状态一律使用完整类名映射表（如 `statusBadgeClass[status]`），严禁使用 `` `bg-${color}-500` `` 字符串拼接或将外部不可信数据拼入类名/任意 URL utility。
- `safelist` 仅收录极少数编译期无法静态识别的确定类名，禁止将整套色阶塞入 `safelist` 导致产物膨胀。
- `shortcuts` 仅提炼跨组件高频复用的稳定设计语义组合（如按钮基座、徽章），不为偶发样式造无语义别名；交互样式须覆盖 `hover`、`focus-visible`、`disabled` 并尊重 `prefers-reduced-motion`。

## 正确示例

```ts
// uno.config.ts
import { defineConfig, presetWind3 } from 'unocss'

export default defineConfig({
  presets: [presetWind3()],
  theme: {
    colors: {
      primary: 'var(--color-primary)',
      danger: 'var(--color-danger)',
    },
  },
  shortcuts: {
    'btn-base': 'inline-flex items-center justify-center rounded-md px-4 py-2 focus-visible:outline-2 disabled:opacity-50',
  },
})

export const statusBadgeClass: Record<'online' | 'offline', string> = {
  online: 'bg-emerald-600 text-white',
  offline: 'bg-slate-200 text-slate-700',
}
```

## 反例

```tsx
export function StatusTag({ color, effect }: { color: string; effect: string }) {
  return <span className={`bg-${color}-500 hover:${effect}`} />
}
```

该反例动态拼接类名碎片导致构建期静态提取失效，生产环境将丢失样式或被外部输入注入异常类名。
