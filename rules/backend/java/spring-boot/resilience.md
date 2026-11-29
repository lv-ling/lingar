# Spring Boot 韧性与资源保护规则

## 适用范围

适用于出站超时层级、单层有界重试、熔断舱壁隔离与优雅停机。

## 超时、重试与优雅停机

- 所有网络、数据库与队列调用必须配置有限连接与读取超时，满足 `上游总 Deadline > 单次超时 × 最大尝试次数`。
- 仅对幂等或带幂等键的瞬时故障执行有界重试（配退避与抖动）；**整条链路只由单一层负责重试**，严禁网关、客户端与业务层叠加重试放大雪崩。
- 易抖动下游配置舱壁隔离与熔断快速失败；降级必须显式标识兜底语义，不得伪造写入成功。
- 限制请求体、连接池与批量上限；开启优雅停机（`server.shutdown=graceful`）排空在途请求后再关闭资源。

## 正确示例

```java
@Bean
RestClient payClient(RestClient.Builder builder, PaymentClientProperties p) {
    var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();
    var factory = new JdkClientHttpRequestFactory(http);
    factory.setReadTimeout(p.readTimeout());
    return builder.baseUrl(p.baseUrl().toString()).requestFactory(factory).build();
}
```

```yaml
server: { shutdown: graceful }
spring: { lifecycle: { timeout-per-shutdown-phase: 25s } }
```

## 反例

```java
while (true) { try { return client.call(); } catch (Exception ignored) {} }
```

该反例无超时、无重试上限且吞异常死循环，下游抖动即引发全站线程耗尽。
