# ECharts 图表规则

## 适用范围

适用于 Apache ECharts 的按需引入、实例生命周期、纯函数 `option` 构建、动态更新、大数据渲染、可访问性与安全测试。

## 实例生命周期与按需引入

- 仅在容器挂载且具备有效宽高后 `init` 实例，组件卸载前必须调用 `dispose()` 释放 DOM、事件与动画；单个容器严禁在响应式回调中重复 `init`。
- 使用 `ResizeObserver`（配合节流）监听父容器、侧栏伸缩与 `KeepAlive` 激活后的尺寸变化，不单靠 `window.resize` 或固定 `setTimeout` 猜测布局。
- 按需导入实际使用的图表、组件、渲染器（Canvas/SVG）及 `AriaComponent`，通过构建体积报告确认 tree-shaking 生效；色板、字号和暗色切换统一消费设计系统 token。

## 纯函数数据映射与更新策略

- 数据清洗、单位换算、时区对齐和空值/异常值处理放在确定性纯函数 `option` builder 中完成，不直接读取 DOM 或隐式全局可变状态；二维数据优先使用 `dataset` + `encode`。
- 明确区分 `loading`、`empty`、`error` 与正常态：空数据展示明确空态而非空白坐标轴，加载失败不得伪装成零值。
- 多系列增删或类型切换时为 series 指定稳定 `id`/`name` 并合理设置 `replaceMerge`，防止旧系列残留；实时流式数据必须限制滑动窗口上限。
- 大数据量优先由服务端聚合/分桶，前端按需评估 `sampling`、`large`、关闭首屏重动画与离屏延迟渲染，避免在 `formatter` 热路径做复杂查找。

## 视觉准确、无障碍与安全

- 图表标题、轴名称、单位、对数/截断刻度说明必须完整，时间轴与 tooltip 共享统一 `Intl`/时间格式器；颜色不作为唯一区分维度（辅以线型、形状或贴花 `decal`），启用 `aria` 摘要并为关键数据提供表格/导出等价入口。
- `tooltip.formatter` 默认使用文本模式；确需返回 HTML 字符串时必须对所有动态字段执行严格转义，禁止直接拼接服务端或用户输入内容造成 XSS。
- 点击、框选与联动事件映射到稳定业务 ID（不依赖数组下标），注册前避免重复绑定。

## 正确示例

```ts
export function buildSalesOption(rows: readonly SalesRow[]): EChartsOption {
  return {
    aria: { enabled: true },
    dataset: {
      dimensions: ['month', 'revenue'],
      source: rows.map((row) => [row.month, row.revenue]),
    },
    xAxis: { type: 'category', name: '月份' },
    yAxis: { type: 'value', name: '收入（元）' },
    series: [{ id: 'revenue', name: '收入', type: 'line', encode: { x: 'month', y: 'revenue' } }],
  }
}
```

## 反例

```ts
watchEffect(() => {
  const chart = echarts.init(document.querySelector('#chart')!)
  chart.setOption({
    tooltip: { formatter: (params: any) => params[0].data.rawHtml },
    series: [{ data: rawResponse.value }],
  })
})
```

该反例在每次变更时重复创建且泄漏实例，直接绑定未清洗响应，并在 HTML `formatter` 中引入 XSS 风险。

## 自检清单

- [ ] 实例是否唯一挂载、响应容器 `ResizeObserver` 并在卸载时 `dispose`？
- [ ] `option` 是否由纯函数生成，且完整区分 `loading`/`empty`/`error` 与旧系列清理？
- [ ] 单位、时区、大数据窗口上限、`aria` 描述与非颜色编码是否完备？
- [ ] 自定义 HTML `formatter` 与外部资源 URL 是否经过严格转义与白名单校验？
