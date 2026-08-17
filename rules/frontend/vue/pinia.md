# Pinia 状态规则

- store 按业务领域拆分，服务端临时数据不因方便而全部放入全局状态。
- state、getter 和 action 保持类型化；异步 action 明确 loading、error 和最终清理。
- 组件通过 store API 修改状态，不从外部任意写入内部集合。
- 持久化只保存必要字段，并处理 schema 迁移和敏感信息排除。
