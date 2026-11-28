# Spring Boot 配置规则

## 适用范围

适用于外部化配置、`@ConfigurationProperties`、profile、密钥、默认值和动态变更。

## 建模与来源

- 按能力使用类型安全的 `@ConfigurationProperties` 集中绑定和校验，避免大量散落 `@Value` 和字符串 key。
- 单位、格式、范围和必填性通过类型和校验表达；时长、数据量不使用无单位裸整数。
- 默认值只用于所有环境都安全的行为；生产端点、密钥和权限配置缺失时必须启动失败。
- 明确配置源优先级和环境差异，不在同一位置混用 properties/YAML 造成不直观覆盖。
- profile 表达可组合的运行能力，不把所有环境逻辑编码为大量 `if (prod)` 分支。

## 密钥与变更

- 外部凭证注入与日志/Actuator 允许列表脱敏遵循 `common.security`；公开 `/actuator/env` 或 `/actuator/configprops` 必须严格受限并验证敏感键遮蔽。
- 动态配置刷新（如配置中心推送）必须定义原子生效边界、合法性校验、版本号审计和回滚路径，不得让单次请求处于半新半旧的不一致配置状态。

## 正确示例

```java
@ConfigurationProperties("client.payment")
public record PaymentClientProperties(URI baseUrl, Duration timeout) {}
```

## 反例

```java
@Value("${timeout:0}") int timeout;
private static final String API_KEY = "real-secret";
```

该反例缺少单位和安全默认值，并将密钥固化进代码。

## 自检清单

- [ ] 配置是否类型安全、集中、校验且单位明确？
- [ ] 默认值和覆盖顺序是否安全可预期？
- [ ] 密钥是否外部化且不会出现在输出中？
- [ ] 动态变更是否可校验、审计和回滚？
