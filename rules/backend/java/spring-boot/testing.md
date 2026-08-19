# Spring Boot 测试规则

## 适用范围

适用于 Spring slice、应用上下文、HTTP、配置、事务、安全和外部依赖集成测试。Java 通用测试原则同时适用。

## 测试边界

- Controller 测试覆盖序列化、校验、状态码、错误契约和安全过滤，不用 mock 跳过 MVC 边界。
- slice 测试只加载所需层；全上下文测试用于证明组装、配置、数据库迁移和跨层用例。
- 至少有一组使用生产同类型数据库/中间件的集成测试，不只依赖不同方言的内存替代。
- 外部 HTTP 使用协议级 stub/mock server，覆盖超时、无效 payload、重试、慢响应和断开。
- 配置测试覆盖必填缺失、无效范围、覆盖优先级和敏感值不泄露。

## 隔离与可维护性

- 测试使用独立数据或可验证清理的事务策略，不依赖框架测试默认回滚掩盖真实提交行为。
- 不得为提高 context cache 命中而在测试间共享可变 Bean 或身份状态。
- 测试 profile 不得放宽生产安全不变式；凭据、CORS、CSRF、权限和序列化应保持同类语义。

## 正确示例

```java
mockMvc.perform(post("/orders").content(invalidJson).contentType(APPLICATION_JSON))
    .andExpect(status().isBadRequest())
    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
```

## 反例

```java
@SpringBootTest @Test void contextLoads() {}
```

该反例只启动上下文，没有验证任何用例、契约、失败或安全行为。

## 自检清单

- [ ] slice 与全上下文测试是否各自验证正确边界？
- [ ] HTTP、配置、事务和安全契约是否有失败测试？
- [ ] 真实方言和协议是否在集成层被验证？
- [ ] 数据、应用上下文和外部替身是否隔离可重复？
