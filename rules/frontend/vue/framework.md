# Vue 3 框架规则

- 使用 Composition API 与 `<script setup lang="ts">`，组件只承担一个清晰职责。
- props 与 emits 必须类型化；父子通信使用数据下传、事件上抛，不直接修改 props。
- 可复用状态逻辑提取为 `use*` composable，页面请求和副作用在卸载时清理。
- 模板保持声明式；复杂计算进入 computed，禁止在模板表达式中执行有副作用逻辑。
