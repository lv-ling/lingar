# 前端国际化规则

## 适用范围

适用于 Vue、React 等前端项目的用户可见文案、locale 协商、翻译资源组织、插值与复数、`Intl` 日期/数字/货币格式化及多语言测试。本规则不绑定具体 i18n 库。

## Locale 与基础建模

- 源码、翻译资源与 HTML 统一使用 UTF-8，并在根元素同步更新合法的 BCP 47 `lang` 属性。
- `language`、`locale`、`region`、`currency` 与 `timeZone` 语义相互独立，必须分别建模，禁止仅凭 `locale` 推断交易币种或业务时区。
- 支持列表、默认 locale 与回退链集中声明；优先级为“用户显式选择 > 账号偏好 > 受控浏览器协商 > 产品默认值”。

## 文案提取、插值与复数

- 所有面向用户的可见文本与可访问性文本（按钮、标题、校验提示、空态、`aria-label`、导出表头）均须进入稳定业务命名空间（如 `order.checkout.submit`），禁止以源语言整句或无语义序号做 key。
- 内部错误码、日志、路由 `name`、CSS 类名和自动化测试定位符不得依赖翻译后文案。
- 必须以完整语义单元编写译文并使用具名变量插值，禁止通过字符串拼接组合句子；涉及数量变化时使用 `Intl.PluralRules` 或库内置复数语法，不得硬编码 `count === 1`。
- 前后端通过稳定业务错误码与结构化参数协作，由前端映射本地化提示，不直接把后端原始异常消息当作唯一文案契约。

## 日期、数字与货币格式化

- 日期、时间、数字、百分比、列表与货币统一使用 `Intl.DateTimeFormat`、`Intl.NumberFormat`、`Intl.Collator` 或受控本地化封装，禁止手写分隔符和货币符号拼接。
- 传输与存储使用标准时间格式及明确时区，展示层显式传入 `locale`（跨时区业务同时显式传入 `timeZone`）；货币格式化必须传入业务数据携带的 ISO 4217 `currency` 代码。

## 资源加载、安全与布局弹性

- 翻译资源按 locale 与业务域按需加载，避免将全量语言包打入首屏；缺失 key 在开发/CI 阶段报错，在生产环境走回退链并脱敏告警，不向用户裸露内部 key。
- 翻译内容默认按纯文本渲染；富文本采用组件插槽受控组合，严禁把未净化的翻译字符串直接传入 `v-html` 或 `dangerouslySetInnerHTML`。
- 界面布局须容忍译文长度伸缩与换行，避免固定像素宽度裁切关键操作文案；语言切换器使用目标语言自称而非仅用国旗图标。
- 当支持 RTL（从右到左）语言时，切换 locale 须同步根元素 `dir="rtl"`、优先采用 CSS 逻辑属性（如 `margin-inline-start`）并对混排编号/代码做 bidi 隔离；仅面向 LTR 语言的产品无需额外引入复杂的双向排版改造。

## 测试与门禁

- 单测必须显式固定 `locale`、`timeZone` 与测试时钟，覆盖回退、缺失 key、复数与格式化边界；CI 校验各语言资源 key 对齐与合法插值变量。
- 当多语言布局复杂度较高或覆盖长词语言/RTL 语言时，补充伪本地化（pseudo-localization）或长文本视觉回归检查。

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
const message = count + (count === 1 ? ' item' : ' items')
const price = locale === 'zh-CN' ? `￥${amount}` : `$${amount}`
```

该反例硬编码英语单复数拼接，并错误地根据界面语言篡改真实交易币种。

## 自检清单

- [ ] `locale`、`currency` 与 `timeZone` 是否独立建模且未相互臆断？
- [ ] 用户可见与无障碍文案是否均使用完整语义 key 与具名插值，无碎片拼接？
- [ ] 日期、数字与货币是否统一通过显式传入参数的 `Intl` API 格式化？
- [ ] 是否阻止了未净化翻译进入 `v-html`，并在支持 RTL 语言时正确处理 `dir` 与逻辑属性？
- [ ] 测试是否固定了 `locale`/`timeZone`，且 CI 校验翻译 key 完整性？
