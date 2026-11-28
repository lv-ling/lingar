# Spring Boot 框架基础规则

## 适用范围

适用于 Spring Boot 应用启动、Bean 组装、构造器依赖注入、分层职责与框架边界。项目已声明的 Spring Boot 基线优先，禁止依赖框架非公开内部类。

## 分层职责与构造器注入

- Controller 只负责 HTTP 协议映射、参数校验触发与响应转换；用例编排与事务边界位于 Application Service / UseCase，持久化实现位于 Repository / Mapper。
- 领域模型与核心业务规则不得耦合 `HttpServletRequest`、`HttpSession`、Spring `ApplicationContext` 静态查找或外部传输 DTO。
- **强制使用构造器注入**：应用主代码中的组件依赖必须声明为 `private final` 字段并通过构造器注入（单一构造器省略 `@Autowired`）；**严禁在业务与基础设施代码中使用字段 `@Autowired` 或字段 `@Resource` 注入**，也禁止静态持有 `ApplicationContext` 充当隐藏服务定位器。
- 可选扩展点使用 `ObjectProvider<T>`、类型化集合注入或 `@ConditionalOn...` 配置类显式组装，不通过传入 `null` 或 `Autowired(required = false)` 可变字段隐藏分支。
- Singleton Bean 必须保持线程安全无状态，严禁在成员变量中保存请求级、用户级或租户级可变数据。

## 启动、配置与无环依赖

- 启动类位于清晰的根包，显式控制 `@ComponentScan`、Mapper 扫描与自动配置边界，避免误扫测试或无关模块包。
- `@Configuration` 类只负责声明式组装，`@Bean` 方法不得发起阻塞式远程请求、全量数据迁移或不可重试的外部副作用；启动期初始化使用幂等、可观测且带超时保护的生命周期钩子。
- 严禁 Bean 循环依赖；出现循环引用时必须重新拆解职责边界或提取领域事件/中间端口，禁止开启 `spring.main.allow-circular-references=true` 掩盖设计缺陷。

## 正确示例

```java
@Service
public class CreateOrderService {
    private final OrderRepository orderRepository;
    private final Clock clock;

    public CreateOrderService(OrderRepository orderRepository, Clock clock) {
        this.orderRepository = orderRepository;
        this.clock = clock;
    }
}
```

## 反例

```java
@Service
public class OrderService {
    @Autowired private OrderMapper orderMapper; // 违规：字段注入
    private static Long currentUserId;          // 违规：Singleton 保存请求可变状态
}
```

该反例使用字段 `@Autowired` 隐藏必需依赖、破坏不可变性与纯单元测试构造，并在单例中造成跨请求串号风险。

## 自检清单

- [ ] Controller、Application Service、领域层和持久化层是否单向清晰解耦？
- [ ] 应用代码是否全部采用 `private final` 构造器注入，且零字段 `@Autowired`/`@Resource`？
- [ ] Singleton Bean 是否无请求/用户可变状态，且不存在循环依赖？
- [ ] 启动配置与 `@Bean` 组装是否幂等、范围明确且无隐藏远程阻塞？
