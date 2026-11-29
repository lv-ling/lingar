# ECharts 图表规则

## 适用范围

适用于前端项目中 Apache ECharts 的按需引入、实例生命周期管理、纯函数 `option` 构建、容器自适应与可访问性。

## 实例生命周期与按需引入

- 仅在挂载容器具备有效宽高后调用 `init` 创建唯一实例，并在组件卸载或销毁钩子中调用 `dispose()` 释放画布、事件与定时器；严禁在数据更新回调中对同一容器重复 `init`。
- 使用 `ResizeObserver`（配合节流或 `requestAnimationFrame`）响应父容器伸缩、侧栏折叠及组件缓存激活/页签切换后的尺寸变化，不单靠 `window.resize` 或固定 `setTimeout` 猜测布局时机。
- 按需导入实际使用的图表类型、坐标系组件、渲染器（Canvas/SVG）及 `AriaComponent`，确保打包 tree-shaking 生效；色板、字号与暗色主题统一读取设计系统 token。

## 纯函数数据映射与渲染控制

- 数据清洗、单位换算、时区对齐与空值处理收敛在纯函数 `option` builder 中完成，优先采用 `dataset` + `encode` 声明映射；明确区分 `loading`、`empty`、`error` 与正常态，禁止把加载失败伪装成零值坐标轴。
- 动态增删系列或切换图表类型时为 `series` 指定稳定 `id` 并按需配置 `replaceMerge`，防止旧系列残留；实时流式图表必须限制滑动窗口点数上限，大数据量优先服务端聚合分桶并按需开启 `sampling`/`large`。
- 坐标轴须标明单位与特殊刻度说明，颜色不作为唯一区分维度（辅以线型、标记形状或贴花 `decal`）并启用 `aria` 摘要；`tooltip.formatter` 默认返回纯文本，确需返回 HTML 字符串时必须严格转义全部动态字段以阻断 XSS。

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
export function updateChart(container: HTMLElement, rawRows: any) {
  const chart = echarts.init(container)
  chart.setOption({
    tooltip: { formatter: (params: any) => params[0].data.rawHtml },
    series: [{ data: rawRows }],
  })
}
```

该反例在每次更新时重复初始化实例造成内存泄漏，直接传入未清洗数据，并在 HTML `formatter` 中拼接未转义字段引发 XSS。
