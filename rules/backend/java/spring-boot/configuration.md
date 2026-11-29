# Spring Boot 配置规则

## 适用范围

适用于外部化配置、`@ConfigurationProperties` 校验、Profile 隔离与敏感凭据管理。

## 类型安全绑定与敏感保护

- 使用 `@ConfigurationProperties`（优先 `record`）配合 `@Validated` 集中绑定，避免散落 `@Value`；时长与容量统一用 `Duration`、`DataSize` 强类型，禁用无单位裸整数。
- 默认值仅限全环境安全参数；生产密钥、数据库与外部网关地址缺失必须启动即失败（Fail-Fast），禁止硬编码凭据。
- Profile 仅组合环境配置差异，禁止在业务代码中写 `if ("prod".equals(profile))`。
- 生产默认关闭或严格鉴权隔离 `/actuator/env` 与 `/actuator/configprops`；配置热刷新须校验合法性并保证单请求内配置一致。

## 正确示例

```java
@Validated
@ConfigurationProperties(prefix = "client.payment")
public record PaymentClientProperties(
    @NotNull URI baseUrl,
    @NotNull @DurationMin(millis = 100) Duration readTimeout
) {}
```

## 反例

```java
@Value("${payment.timeout:0}") int timeout;
private static final String API_KEY = "sk_live_secret";
```

该反例缺少单位与安全默认值，并将生产密钥固化在源码中。
