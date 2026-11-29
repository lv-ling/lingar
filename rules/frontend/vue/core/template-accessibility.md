# Vue 模板与可访问性规则

## 适用范围

适用于 Vue 单文件组件 `<template>` 的声明式表达、列表 `key`、原生语义元素、键盘无障碍与动态 HTML 安全。

## 声明式模板与状态表达

- 模板保持简洁声明式，复杂筛选、排序与格式转换收敛至具名 `computed` 或纯函数；禁止在模板表达式中发起请求、写存储或产生隐式状态变更。
- `v-for` 必须绑定源于业务身份的稳定唯一 `:key`，可增删或重排列表严禁使用数组 `index`；按子树挂载成本与切换频率合理选择 `v-if` 与 `v-show`，不得在同一元素上混用 `v-if` 与 `v-for`。
- 异步视图须完整呈现 `loading`、`empty`、`error`（含可操作重试入口）与正常态，不只实现成功路径。

## 原生语义、键盘与动态内容安全

- 优先使用原生 `<button type="button">`、`<a>`、`<input>` 与语义地标元素，禁止用无角色 `<div @click>` 伪造交互控件；自定义交互组件必须补齐键盘触发（Enter/Space）、可见 `focus-visible` 焦点、`role` 与 `aria-*` 状态。
- 表单控件必须关联明确 `<label>`（`placeholder` 不能替代 `label`），校验错误须与对应控件建立可访问关联。
- 默认使用 `{{ }}` 文本插值；`v-html` 仅限渲染经严格白名单净化的受控内容，严禁直接传入服务端错误文本、用户输入或未净化的第三方富文本。

## 正确示例

```vue
<button
  type="button"
  :disabled="submitting"
  :aria-busy="submitting"
  @click="submit"
>
  {{ submitting ? '提交中…' : '提交' }}
</button>
```

## 反例

```vue
<div @click="submit">
  <span v-html="serverLabel" />
</div>
```

该反例使用 `<div>` 丢失键盘可达性与按钮语义，并通过 `v-html` 直接渲染未净化的服务端字符串引发 XSS。
