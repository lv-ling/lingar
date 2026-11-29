# Spring Boot 框架基础规则

## 适用范围

适用于启动装配、构造器依赖注入、单例线程安全与循环依赖治理。

## 构造器注入与装配边界

- **强制构造器注入**：组件依赖声明为 `private final` 字段并经构造器注入（单构造器省略 `@Autowired`）；**严禁主代码使用字段 `@Autowired`/`@Resource` 注入**，严禁静态持有 `ApplicationContext` 作服务定位器。
- 可选扩展点用 `ObjectProvider<T>`、类型集合或 `@ConditionalOnProperty` 装配，禁用 `@Autowired(required = false)` 可变字段。
- Singleton Bean 必须无状态线程安全，严禁在字段中保存请求、用户或租户级可变数据。
- 启动类收敛扫描包范围，`@Bean` 方法禁止发起无超时远程阻塞请求；**严禁循环依赖**，禁止开启 `spring.main.allow-circular-references=true`。

## 正确示例

```java
@Service
public class CreateOrderService {
    private final OrderRepository orders;
    private final Clock clock;

    public CreateOrderService(OrderRepository orders, Clock clock) {
        this.orders = orders;
        this.clock = clock;
    }
}
```

## 反例

```java
@Service
public class OrderService {
    @Autowired private OrderMapper mapper; // 违规：字段注入
    private Long currentTenantId;          // 违规：单例保存请求态导致串租户
}
```

该反例隐藏强依赖并在单例中保存请求可变状态，并发下会造成跨请求串号。
