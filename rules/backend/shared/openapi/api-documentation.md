# OpenAPI 端点文档规则

## 适用范围

适用于公共 HTTP 端点、operationId、参数、状态码、错误、安全要求和业务描述。

## 端点契约

- 所有对外端点具有全局唯一且稳定的 operationId，命名表达业务操作而非服务端函数或处理器的偶然命名。
- path、query、header、cookie 和 body 参数分别声明来源、必填性、格式、范围和编码。
- 每个成功与可预期失败状态都有响应 schema，包括校验、未认证、无权、不存在、冲突、限流和服务端故障。
- 错误模型包含稳定业务 code、安全消息、字段级细节和 request ID，不暴露堆栈、SQL 和内部实现类名。
- 端点级安全要求与运行时一致；公开端点显式标记，不依赖全局默认的偶然结果。
- 分页、幂等键、条件请求、重试和限流 header 必须记录完整语义。
- 描述业务约束、副作用和前置条件，不只重复字段名和编程语言类型。

## 正确示例

```yaml
operationId: cancelOrder
responses:
  '204': { description: Order cancelled }
  '409': { description: Order state conflict, content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } } }
```

## 反例

```yaml
operationId: method1
responses: { '200': { description: ok } }
```

该反例没有稳定业务命名、响应 schema、失败契约和安全要求。

## 自检清单

- [ ] operationId、参数来源和资源语义是否稳定？
- [ ] 成功与所有可预期失败是否都有 schema？
- [ ] 安全、幂等、分页和限流契约是否与运行时一致？
- [ ] 描述是否补充业务约束而非复述类型？
