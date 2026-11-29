# Vue 组件设计规则

## 适用范围

适用于 Vue 3.5+ 单文件组件（SFC）的职责边界、响应式 props 解构、类型化 emits/slots/model、模板引用与跨组件通信。

## 组件职责与类型化契约（Vue 3.5+）

- 页面组件负责路由级编排，业务组件聚焦单一稳定用例，基础组件保持无业务依赖的通用交互；不按固定行数机械拆分透传空壳，也不把网络协议或存储细节塞入展示组件。
- **优先使用 Vue 3.5+ 响应式 Props 解构**：通过 `const { selectedId = '', items } = defineProps<Props>()` 直接声明类型与默认值，替代冗长的 `withDefaults`；子组件严禁修改输入数据，将解构出的 prop 传给 `watch` 或外部 composable 时须包装为 getter `() => selectedId`。
- 使用类型化 `defineEmits`、`defineSlots` 与 `defineModel` 定义最小公开契约：事件名表达已发生的业务事实（如 `selected`、`submitted`），`defineModel` 仅用于父子协同维护的单一受控值；互斥状态优先采用判别联合或 `variant` 字面量类型，避免堆叠互斥布尔 prop。
- DOM 节点或子组件引用优先采用 Vue 3.5+ `useTemplateRef()`；默认不调用 `defineExpose`，确需命令式交互（如 `focus`/`validate`）时仅暴露最小方法集，严禁将内部状态整体暴露。

## 通信与依赖边界

- 父子通信遵循单向数据流（props 向下、emits 向上、slots 扩展结构）；跨层级稳定上下文使用带 `InjectionKey<T>` 的类型化 `provide`/`inject` 并明确缺失兜底，跨路由共享业务状态使用 Pinia，禁止事件总线或跨组件直接篡改实例。

## 正确示例

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'

const { items, selectedId = '' } = defineProps<{
  items: readonly { id: string; label: string }[]
  selectedId?: string
}>()

const emit = defineEmits<{
  selected: [id: string]
}>()

const groupEl = useTemplateRef<HTMLDivElement>('groupEl')
</script>

<template>
  <div ref="groupEl" role="group">
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      :aria-pressed="item.id === selectedId"
      @click="emit('selected', item.id)"
    >
      {{ item.label }}
    </button>
  </div>
</template>
```

## 反例

```vue
<script setup lang="ts">
const props = defineProps<any>()
props.items.sort()
defineExpose({ props })
</script>
```

该反例用 `any` 放弃组件契约、原地篡改父级传入数组，并将内部属性全量暴露给外部。
