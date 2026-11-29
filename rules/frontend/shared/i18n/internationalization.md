# 前端国际化规则

## 适用范围

适用于启用多语言能力的前端项目或模块的文案组织、locale 协商、插值复数及 `Intl` 日期/数字/货币格式化（单语言项目仍须遵守时区与货币显式格式化约定）。

## Locale 独立建模与文案提取边界

- 源码与语言包统一使用 UTF-8，切换语言时同步更新根元素合法的 BCP 47 `lang` 属性（支持 RTL 语言时同步设置 `dir="rtl"` 并优先采用 CSS 逻辑属性）。
- `locale`、`currency` 与 `timeZone` 语义相互独立，必须分别建模；严禁仅凭当前界面 `locale` 臆断交易币种或业务时区。
- **按项目 i18n 启用范围约束文案提取**：在已启用 i18n 的产品或模块中，所有用户可见文案与无障碍属性（按钮、表单提示、空态、`aria-label`）均须使用稳定业务命名空间 key（如 `order.checkout.submit`），静态路由表与菜单元信息须存储翻译 key（如 `meta.titleKey`）并在渲染期动态求值；未启用 i18n 的单语模块保持文案清晰一致即可，无需机械套用空壳 key。
- 译文必须保持完整句子语义并使用具名变量插值，数量变化采用 `Intl.PluralRules` 或 i18n 库复数语法，禁止碎片字符串拼接或硬编码 `count === 1`；内部错误码、路由 `name` 与自动化测试定位符不得耦合翻译后文本。

## 格式化、按需加载与渲染安全

- 日期、数字、百分比与货币统一使用 `Intl.DateTimeFormat`、`Intl.NumberFormat`、`Intl.Collator` 格式化，显式传入 `locale`、业务数据携带的 ISO 4217 `currency` 及跨时区 `timeZone`，禁止手写分隔符或货币符号拼接。
- 翻译资源按 locale 与业务模块按需加载，缺失 key 在开发/CI 阶段报错、在生产环境走回退链且不向用户裸露内部 key；界面布局须预留译文伸缩与换行弹性。
- 翻译内容默认按纯文本渲染；含链接或强调样式的富文本采用受控组件插槽组合，严禁将未净化的翻译字符串直接传入 `v-html` 或 `dangerouslySetInnerHTML`。

## 正确示例

```ts
export function formatMoney(
  value: number,
  locale: string,
  currency: string,
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(value)
}
```

## 反例

```ts
const summary = count + (count === 1 ? ' item' : ' items')
const price = locale === 'zh-CN' ? `￥${amount}` : `$${amount}`
```

该反例硬编码英语单复数拼接，并错误地随界面语言篡改真实业务交易币种。
