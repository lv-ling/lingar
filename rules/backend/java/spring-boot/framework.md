# Spring Boot 规则

- Controller 只处理协议映射和校验，业务事务位于 Service，持久化位于 Repository/Mapper。
- 配置使用类型安全的 `@ConfigurationProperties`，密钥只来自外部安全配置。
- REST 资源、HTTP 状态和错误响应保持一致；全局异常处理不得泄露堆栈。
- 构造器注入依赖，禁止字段注入和隐藏的静态服务定位。
