# Spring Data Redis 集成规则

## 适用范围

适用于 Java 与 Spring Boot 项目中的 Lettuce 客户端配置、`StringRedisTemplate`、`RedisTemplate`、`CacheManager`/`@Cacheable` 集成及序列化类型安全。通用缓存建模、一致性与容量治理见 `backend.redis` 模块。

## 客户端与模板边界

- 默认优先使用 Lettuce 客户端，显式配置连接超时、命令超时、有界连接池/客户端资源与优雅停机释放；集群环境开启自适应拓扑刷新（如周期刷新与 MOVED/ASK 重定向刷新），禁止使用无限等待的默认超时。
- 业务代码不直接操作底层原生连接或散落拼接字节数组；按领域封装类型化仓储或缓存网关，将 `StringRedisTemplate`/`RedisTemplate` 限制在基础设施层。
- 阻塞命令、Pub/Sub 监听或长连接消费必须使用独立连接策略与有界执行器，不得占用常规业务读写共享连接导致请求饥饿。

## 序列化与类型安全

- 严禁使用 `RedisTemplate` 默认的 `JdkSerializationRedisSerializer`，也禁止启用基于全量类名白名单缺失的多态反序列化（如 Jackson `activateDefaultTyping` 放开任意类型或 Fastjson autoType），防止反序列化远程代码执行与跨版本类名耦合。
- Key 与 HashKey 统一使用 `StringRedisSerializer`（UTF-8 明文可读）；Value 优先使用 `StringRedisTemplate` 配合显式对象映射（绑定具体 `record`/DTO 类型），或为特定类型定制专用 `Jackson2JsonRedisSerializer<T>`。
- 反序列化失败或旧版本字段不兼容时必须捕获并按缓存损坏降级处理（记录脱敏告警、安全清理问题 key 并回源重建），不得让序列化异常直接击穿主业务接口。

## Spring Cache 与事务协同

- 使用 `@Cacheable`/`@CacheEvict` 时，必须按缓存名称（cacheName）显式声明有限 TTL、前缀命名空间与空值策略，禁止所有缓存共用永不过期的全局默认 `RedisCacheConfiguration`。
- 禁止多参数或跨类方法依赖默认 `SimpleKeyGenerator` 裸参数组合作为全局 key；必须显式声明包含业务语义和参数的 `key` 表达式或受控 `KeyGenerator`，避免不同方法产生同值 key 碰撞覆盖。
- 涉及数据库写事务时，禁止在事务尚未提交前直接执行同步缓存写入或不可补偿删除；优先在事务提交后回调（如 `TransactionSynchronization.afterCommit` 或事务后事件）触发缓存失效。

## 正确示例

```java
@Repository
public final class OrderSummaryCache {
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;

    public OrderSummaryCache(StringRedisTemplate redis, ObjectMapper mapper) {
        this.redis = redis;
        this.mapper = mapper;
    }

    public Optional<OrderSummaryDto> find(String tenantId, String orderId) {
        String key = "orders:summary:v1:" + tenantId + ":" + orderId;
        String json = redis.opsForValue().get(key);
        if (json == null) return Optional.empty();
        try {
            return Optional.of(mapper.readValue(json, OrderSummaryDto.class));
        } catch (JsonProcessingException ex) {
            redis.delete(key);
            return Optional.empty();
        }
    }
}
```

## 反例

```java
@Bean
RedisTemplate<Object, Object> redisTemplate(RedisConnectionFactory factory) {
    RedisTemplate<Object, Object> template = new RedisTemplate<>();
    template.setConnectionFactory(factory); // 默认 JDK 序列化且无类型边界
    return template;
}
```

该反例使用默认 JDK 序列化与裸 `Object` 模板，产生不可读二进制 key、类名强耦合及反序列化安全风险。

## 自检清单

- [ ] Lettuce 命令超时、连接资源上限与集群拓扑刷新是否显式配置？
- [ ] 是否禁用了默认 JDK 序列化与不安全多态 auto-typing，并绑定明确 DTO/`record` 类型？
- [ ] `CacheManager` 是否按缓存域声明 TTL 与显式 key 规则，避免 `SimpleKeyGenerator` 碰撞？
- [ ] 数据库事务与缓存失效顺序是否协同，且由真实 Redis/Testcontainers 集成测试验证？
