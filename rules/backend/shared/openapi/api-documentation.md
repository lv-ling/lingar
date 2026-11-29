# OpenAPI 端点文档规则

## 适用范围

适用于 HTTP 端点的 `operationId`、参数、状态码、错误响应与安全声明。

## 端点契约

- 对外端点声明全局唯一且稳定的业务语义 `operationId`，不暴露控制器方法偶然命名。
- `path`、`query`、`header`、`cookie` 与 `requestBody` 分别声明来源、必填性、格式与边界。
- 成功与可预期失败状态码（`400`/`401`/`403`/`404`/`409`/`429`/`5xx`）均须绑定响应 Schema；错误模型含稳定业务 `code`、安全消息、字段明细与 `requestId`。
- 端点级 `security` 与运行时一致，公开端点显式标注 `security: []`。
- 分页参数、`Idempotency-Key`、`If-Match` 与 `Retry-After` 须写明语义约束。

## 正确示例

```yaml
/api/v1/orders/{orderId}/cancel:
  post:
    operationId: cancelOrder
    security: [{ bearerAuth: [] }]
    parameters:
      - { name: orderId, in: path, required: true, schema: { type: string, maxLength: 64 } }
      - { name: Idempotency-Key, in: header, required: true, schema: { type: string, format: uuid } }
    responses:
      '204': { description: 订单已取消 }
      '409':
        description: 状态冲突
        content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } }
```

## 反例

```yaml
/cancelOrder:
  post:
    operationId: method1
    responses: { '200': { description: ok } }
```

该反例缺少参数契约、失败状态 Schema 与安全声明，且 `operationId` 无业务语义。
