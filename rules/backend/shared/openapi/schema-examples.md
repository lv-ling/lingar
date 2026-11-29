# OpenAPI Schema 与示例规则

## 适用范围

适用于请求/响应 Schema、必填与可空、枚举、时间、金额、分页与脱敏示例。

## Schema 语义约束

- 请求与响应 Schema 分离建模，禁止复用含服务端只读字段的同一对象。
- 严格区分字段必传（`required`）与值可为 `null`（`nullable: true` 或 `type: [string, 'null']`）。
- 字符串长度/正则、数值范围与数组上下限须与服务端校验规则一致。
- 枚举使用稳定业务字符串，严禁暴露内部常量偶发命名或整数枚举序号，并约定未知枚举回退行为。
- 时间点使用带时区的 ISO-8601 `date-time`；金额使用定点十进制字符串配合 `currency`，严禁用 `float`/`double`。
- 分页统一建模 `items`、游标/页码与 `hasMore`/`total`，不泄露底层框架分页结构；多态显式声明 `oneOf` 与 `discriminator`。
- 示例须通过 Schema 校验且仅含合成脱敏数据，禁止复制生产报文或真实凭据。

## 正确示例

```yaml
Money:
  type: object
  required: [amount, currency]
  properties:
    amount: { type: string, pattern: '^\d+(\.\d{1,2})?$', example: '199.00' }
    currency: { type: string, enum: [CNY, USD], example: CNY }
createdAt: { type: string, format: date-time, example: '2026-01-15T08:30:00Z' }
```

## 反例

```yaml
amount: { type: number, format: double }
status: { type: integer, description: 对应内部整数枚举序号 }
createdAt: { type: string, example: '01/02/03' }
```

该反例对金额使用浮点数，暴露脆弱的整数枚举序号，且时间无时区语义。
