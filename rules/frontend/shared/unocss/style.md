# UnoCSS 样式规则

## 适用范围

适用于 Vue、React、Next.js 等前端项目的 `uno.config.*` 配置、语义化 theme token、构建期静态提取与 shortcuts 治理。

## 提取管道与语义 Token 治理

- 保持单一清晰的 `uno.config.*` 入口，显式声明 `presets` 与 `transformers`；UnoCSS（`@unocss/vite`、`@unocss/postcss` 及 Next.js 集成）默认通过构建模块图的 `content.pipeline` 自动提取类名，仅在扫描未进入模块图的外部模板文件时按需配置 `content.filesystem`（严禁扫描 `node_modules` 或构建输出目录）。
- 颜色、字号、间距、圆角、阴影与断点统一映射语义化 `theme` token（如 `primary`、`surface`、`danger`）及设计系统 CSS 变量，暗色与多品牌切换通过 token/variant 驱动，避免散落魔法任意值。
- 明确 `preflights` 与 CSS `layers`（reset、tokens、components、utilities）层叠顺序，与组件库共存时通过主题变量对齐优先级，禁止滥用 `!important`。

## 静态类名映射、Shortcuts 与可访问性

- **类名必须可静态提取**：动态状态一律使用完整类名映射表（如 `statusClassMap[status]`），严禁使用 `` `bg-${color}-500` `` 字符串拼接或将外部不可信数据拼入类名/任意 URL utility。
- `safelist` 仅收录极少数编译期无法静态识别的确定类名，禁止将整套色阶塞入 `safelist` 导致产物膨胀。
- `shortcuts` 仅提炼跨组件高频复用的稳定设计语义组合（如按钮基座、徽章），不为偶发的少量原子类造无语义别名；复杂伪元素或局部特殊选择器交由 CSS Modules 或组件局部样式文件承载。
- 交互样式须完整覆盖 `hover`、`focus-visible`、`disabled` 并尊重 `prefers-reduced-motion`；禁止无替代移除键盘焦点轮廓。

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
