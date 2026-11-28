# OpenAPI Schema 与示例规则

## 适用范围

适用于 request/response schema、required/nullable、枚举、时间、金额、分页、多态和脱敏示例。

## Schema 语义

- 输入与输出建模分离，不为减少类型数量复用包含服务端只读字段的同一 schema。
- required 表示字段是否必须出现，nullable 表示值是否可为 null，两者不得混为同一概念。
- 字符串长度、模式、数值范围、数组数量和嵌套深度与运行时校验一致。
- 枚举值是公开契约，不直接暴露服务端内部枚举常量名或整数序号（ordinal）；新增枚举前评估客户端未知值兼容。
- 时间明确是 date、date-time 还是 duration，时间点含时区/偏移；金额声明币种与精度语义。
- 分页 schema 统一建模 items、页/cursor、排序和是否还有下页，不暴露框架页类型。
- 多态 schema 使用明确 discriminator/分支并保证客户端能识别未知类型。

## 示例安全

- 示例必须通过 schema 校验，覆盖典型成功与关键失败。
- 只使用明显合成的姓名、地址、凭据和证件数据，禁止从生产日志或工单复制真实 payload。

## 正确示例

```yaml
createdAt: { type: string, format: date-time, example: '2026-01-15T08:30:00Z' }
currency: { type: string, enum: [CNY, USD], example: CNY }
```

## 反例

```yaml
amount: { type: number, format: double }
createdAt: { type: string, example: '01/02/03' }
```

该反例对金额使用浮点语义，时间示例也无法确定格式、时区和年月日顺序。

## 自检清单

- [ ] required、nullable、默认值和只读/只写是否分别准确？
- [ ] 枚举、时间、金额、数组和多态语义是否明确？
- [ ] 分页和 DTO 是否没有泄露框架/持久化类型？
- [ ] 示例是否有效、明显合成且无真实凭据/个人数据？
