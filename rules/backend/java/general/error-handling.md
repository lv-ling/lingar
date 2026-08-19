# Java 异常与错误处理规则

## 适用范围

适用于业务错误、技术故障、异常转换、重试决策和中断/取消。HTTP 错误序列化由 Spring Boot 边界规则负责。

## 错误模型与传播

- 区分业务拒绝、输入无效、资源不存在、权限不足、临时依赖故障和程序缺陷。
- 跨边界错误使用稳定代码和受控元数据，不依赖异常消息文本进行分支。
- 不得用 `null`、空集合、空对象或假成功表示失败。
- 只在能恢复、转换、补充语境或履行边界责任的层捕获异常。
- 转换异常必须保留 cause，添加不含敏感数据的操作和资源语境。
- 不得捕获 `Throwable`、`Error` 或过宽的 `Exception` 后继续正常流程。
- 捕获 `InterruptedException` 时向上传播或恢复中断标记；取消不得被记为未知故障。
- 由最终决策边界记录一次失败，避免多层既记录又重抛。

## 重试与降级

- 只有瞬时故障才能重试，且操作可安全重放、尝试次数有界、总时限有界。
- 校验、权限、冲突和确定性业务拒绝不得重试。
- fallback 不得用旧数据、空值或默认成功隐藏关键失败。

## 正确示例

```java
try {
    return gateway.load(orderId);
} catch (GatewayTimeoutException cause) {
    throw new DependencyUnavailable("ORDER_GATEWAY_TIMEOUT", orderId, cause);
}
```

## 反例

```java
try { charge(); } catch (Exception ignored) { return ChargeResult.success(); }
```

该反例吞掉未知故障并伪造成功，破坏正确性且无法追查根因。

## 自检清单

- [ ] 错误类别、代码和调用者行为是否稳定？
- [ ] 转换是否保留 cause 且避免敏感语境？
- [ ] 中断、取消和重试是否正确传播？
- [ ] 是否避免吞异常、假成功和重复记录？
