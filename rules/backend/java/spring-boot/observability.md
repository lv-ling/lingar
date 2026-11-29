# Spring Boot 可观测性规则

## 适用范围

适用于结构化日志、Micrometer 指标、分布式追踪传播与健康探针隔离。

## 日志、指标与探针

- 输出含 `traceId`、事件名与错误码的结构化日志，严禁记录密码、Token、Cookie、私钥或未脱敏隐私；预期业务拒绝用 `INFO`/`WARN` 且不打冗余堆栈。
- **Micrometer 指标标签必须严格保持低基数**（渠道、状态枚举、路由模板），**严禁将 `userId`、`orderId`、原始 URL 或异常文本作为 Tag**，防止时间序列爆炸耗尽内存。
- 跨 HTTP、MQ 与异步线程显式传播 Observation/Trace 上下文并确保 Span 闭合。
- 隔离 `liveness` 与 `readiness`：**严禁将外部下游或瞬时数据库抖动接入 `liveness`**，防止触发集群级联重启风暴；公开健康端点隐藏内部拓扑细节。

## 正确示例

```java
log.atInfo().addKeyValue("event", "order.created").addKeyValue("channel", ch.name()).log("ok");
meterRegistry.counter("orders.created", "channel", ch.name(), "result", "ok").increment();
```

## 反例

```java
log.error("Failed body={}", rawJsonWithPassword);
meterRegistry.counter("http.err", "userId", userId, "url", req.getRequestURI()).increment();
```

该反例泄露敏感凭据，并用无界高基数标签打爆监控系统内存。
