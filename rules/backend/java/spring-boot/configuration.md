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

- 密码、token、私钥和证书只来自经批准的外部密钥源，不进入代码、默认配置、镜像或日志。
- 配置输出、Actuator 和错误报告必须对敏感字段做允许列表式脱敏。
- 动态配置要定义原子生效、校验、版本、审计和回滚；不得让一次刷新产生半新半旧状态。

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
