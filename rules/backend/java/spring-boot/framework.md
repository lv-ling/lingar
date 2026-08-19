# Spring Boot 框架基础规则

## 适用范围

适用于 Spring Boot 应用启动、Bean 组装、依赖注入、分层和框架边界。项目已声明的 Spring Boot/Framework 基线优先，禁止依赖框架内部 API。

## 组件与分层

- Controller 只处理协议映射、边界校验和响应组装；用例编排位于 Application Service，持久化位于 Repository/Mapper。
- 业务核心不得依赖 Servlet、HTTP session、Spring Bean 查找或传输 DTO。
- 使用构造器注入必要依赖，字段不可变；禁止字段注入、静态 ApplicationContext 和隐藏服务定位。
- 可选依赖用明确策略或条件 Bean 表达，不通过接受 `null` 的构造器隐藏。
- Bean 默认无状态；Singleton 不得保存请求、用户或租户的可变数据。

## 启动与扩展

- 启动类放在可控的根包，组件扫描和配置导入范围必须明确，不扫描无关包。
- 配置类只负责组装，`@Bean` 方法不执行远程调用、数据修复或长时间阻塞。
- 启动任务必须幂等、可观测且有失败策略；不得在静态初始化器中执行业务副作用。
- 禁止循环依赖；出现时应重新划分职责或引入事件/契约，不开启循环引用开关规避。

## 正确示例

```java
@Service
final class CreateOrderService {
    private final OrderRepository orders;
    CreateOrderService(OrderRepository orders) { this.orders = orders; }
}
```

## 反例

```java
@Service class OrderService { @Autowired OrderMapper mapper; static User currentUser; }
```

该反例使用字段注入并在 Singleton 中保存用户状态，无法隔离测试且会产生跨请求泄漏。

## 自检清单

- [ ] Controller、应用、领域和持久化职责是否分离？
- [ ] 依赖是否显式、不可变且无循环？
- [ ] Singleton Bean 是否避免请求级可变状态？
- [ ] 启动与配置组装是否无隐藏长耗时副作用？
