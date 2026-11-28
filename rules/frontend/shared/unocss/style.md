# UnoCSS 样式规则

## 适用范围

适用于 `uno.config.*` 配置、presets、语义 theme token、shortcuts、静态类名提取、样式层共存与可访问性验证。

## 配置与语义 Token 治理

- 保持单一清晰的 `uno.config.*` 入口，显式声明 presets、transformers 与扫描 `content` 范围（覆盖真实源码包并排除 `node_modules`/`dist`）。
- 颜色、字号、间距、圆角、阴影和断点统一源自语义化 theme token（如 `primary`、`surface`、`danger`）及设计系统 CSS 变量；暗色与品牌主题通过 token/variant 切换，避免散落魔法任意值（频繁出现的任意值须提升为 token）。
- 明确 `preflights` 与 CSS `layers`（reset、tokens、components、utilities）优先级，与组件库共存时通过主题变量协调，禁止滥用 `!important` 对抗层叠冲突。

## 静态提取、Shortcuts 与安全边界

- **类名必须可静态提取**：动态视觉状态使用完整类名映射表（如 `statusClassMap[status]`），严禁使用 `` `bg-${color}-500` `` 字符串拼接或将外部不可信输入直接拼入 `class`/任意 URL utility。
- `safelist` 仅收录编译期无法扫描到的极少数确定类名，严禁把整套色阶或无界集合塞入 `safelist` 导致产物膨胀。
- `shortcuts` 仅提炼跨处重复且具稳定设计语义的组合（如按钮基线、标签徽章），不为偶发两三个原子类创建无语义别名；复杂伪元素与第三方局部覆盖保留在 `<style scoped>` 或 CSS Modules 中。
- 交互样式须同时覆盖 `hover`、`focus-visible`、`disabled` 并尊重 `prefers-reduced-motion`；不得无替代移除键盘焦点轮廓。

## 正确示例

```ts
export default defineConfig({
  theme: {
    colors: {
      primary: 'var(--color-primary)',
      danger: 'var(--color-danger)',
    },
  },
  shortcuts: {
    'btn-base': 'inline-flex items-center justify-center rounded-md px-4 py-2 focus-visible:outline-2 disabled:opacity-50',
  },
  safelist: ['badge-online', 'badge-offline'],
})
```

## 反例

```vue
<div :class="`bg-${userColor}-500 hover:${dynamicEffect}`" />
```

该反例破坏构建期静态提取，导致生产样式丢失或被外部输入注入不可控样式。

## 自检清单

- [ ] 颜色、间距与断点是否统一使用语义 token 而非散落任意值？
- [ ] 动态状态类名是否使用完整静态映射，且 `safelist` 保持最小可追踪？
- [ ] `shortcuts`、原子类与局部 scoped CSS 的职责边界是否清晰且零滥用 `!important`？
- [ ] `focus-visible`、对比度、`prefers-reduced-motion` 与生产 CSS 体积是否经过验证？
