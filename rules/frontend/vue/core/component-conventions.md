# Vue 组件设计规则

## 适用范围

适用于 Vue 单文件组件的职责、props、emits、slots、双向绑定和组件通信。

## 组件职责

- 页面组件负责页面编排；业务组件负责一个稳定用例；基础组件负责无业务依赖的交互或展示。
- 组件拆分以职责、复用和独立测试价值为依据，不按固定行数机械拆分。
- 网络协议、持久化实现和跨领域编排不得隐藏在展示组件中。
- 不得用过多无语义包装组件增加实例层级，也不得用巨型组件承载整个页面业务。

## 组件 API

- props、emits、slots 和 `defineModel` 必须类型化，并保持最小、稳定和可理解。
- props 表达输入，emits 表达已经发生的事实，slots 表达结构扩展；子组件不得修改 props。
- 事件名称应表达业务事实，例如 `submitted`、`selectionChanged`，禁止含糊的 `changeData`、`handleEvent`。
- 双向绑定只用于父子共同维护的单一值；复杂状态使用显式 props 与事件，避免多个隐式 `v-model` 形成循环。
- 布尔 props 应具有清晰默认语义；多个互斥布尔值应改为判别联合或单一 variant。
- 组件不得依赖父组件内部实例、DOM 结构或未声明属性。

## 通信与依赖

- 父子通信使用 props、emits 和 slots；跨层共享业务状态使用明确 store 或组合函数。
- provide/inject 只用于稳定上下文能力，key 必须类型化，注入缺失必须有明确失败或默认策略。
- 禁止事件总线、挂载到 `window` 的可变状态和跨组件 ref 操作作为常规通信方式。
- 组件对外暴露实例方法必须最小且有明确交互理由，不能把内部状态整体 expose。

## 正确示例

```vue
<script setup lang="ts">
const props = defineProps<{
  items: readonly { id: string; label: string }[]
  selectedId?: string
}>()

const emit = defineEmits<{
  selected: [id: string]
}>()
</script>

<template>
  <button
    v-for="item in props.items"
    :key="item.id"
    type="button"
    @click="emit('selected', item.id)"
  >
    {{ item.label }}
  </button>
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

该反例绕过类型、修改输入，并把组件内部契约整体泄露给父组件。

## 自检清单

- [ ] 组件是否只有一个清晰职责？
- [ ] props、emits、slots 和 model 是否类型化且最小？
- [ ] 是否避免修改 props 和隐藏双向状态？
- [ ] 事件名是否表达已经发生的业务事实？
- [ ] 跨层通信和 expose 是否具有明确边界？
