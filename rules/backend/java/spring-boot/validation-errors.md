# Spring Boot 校验与错误响应规则

## 适用范围

适用于 Bean Validation、领域不变式、全局异常映射和公共错误响应。

## 校验边界

- Controller 校验格式、必填、长度和基本结构；领域层校验跨字段、状态转换、权限和存储相关不变式。
- 所有外部输入包括 header、path、query、body、消息和配置都按不可信数据处理。
- 字符串明确区分缺失、空字符串和纯空白；集合同时校验数量上限和元素。
- 校验不得产生远程副作用；需查库的业务约束在用例/领域边界处理并依靠数据库约束保证竞争正确性。

## 错误契约

- 全局异常处理器映射稳定业务错误码、HTTP 状态、可定位的字段错误和 request/correlation ID。
- 用户消息与诊断信息分离；响应不包含堆栈、SQL、类名、内部 URL、密钥或完整输入。
- 未知异常统一返回安全的服务端错误，同时在日志中保留脱敏语境和 cause。
- 同一错误码的含义不随 endpoint 变化，客户端不需解析自然语言消息。

## 正确示例

```json
{"code":"ORDER_STATE_CONFLICT","message":"订单状态已变更","requestId":"req-..."}
```

## 反例

```json
{"code":500,"message":"NullPointerException at OrderService.java:87; SQL=select ..."}
```

该反例泄露内部实现和 SQL，且没有稳定的业务语义。

## 自检清单

- [ ] 格式校验与领域不变式是否分层处理？
- [ ] 数量、字符串、枚举和嵌套对象是否有界？
- [ ] 错误码、HTTP 状态和 request ID 是否稳定？
- [ ] 响应是否排除堆栈、SQL、凭据和敏感输入？
