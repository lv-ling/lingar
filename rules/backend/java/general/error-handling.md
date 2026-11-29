# Java 异常与错误处理规则

## 适用范围

适用于业务异常建模、故障转换、中断传播与重试边界；HTTP 序列化见 Spring Boot 校验与错误规则。

## 错误传播与重试边界

- 区分参数非法、资源不存在、权限不足、状态冲突、瞬时外部故障与程序缺陷；跨边界靠稳定错误码分支，禁止解析异常消息文本。
- 严禁用返回 `null`、空集合或假成功掩盖失败；转换异常必须保留 `cause` 链并附带脱敏资源标识。
- 严禁捕获 `Throwable`、`Error` 或宽泛 `Exception` 后静默吞掉；捕获 `InterruptedException` 必须恢复中断标志。
- 同一失败仅在最终决策边界记录一次日志，避免逐层打印又重抛。
- 仅对幂等或可重放的瞬时故障做有界重试；校验、鉴权、冲突等确定性业务拒绝严禁重试。

## 正确示例

```java
try {
    return paymentGateway.queryStatus(orderId);
} catch (GatewayTimeoutException cause) {
    throw new DependencyUnavailableException("PAYMENT_TIMEOUT", orderId, cause);
}
```

## 反例

```java
try { gateway.charge(orderId, amt); } catch (Exception ignored) { return ChargeResult.ok(); }
```

该反例吞掉未知故障与根因堆栈并伪造成功，直接破坏资金与业务状态一致性。
