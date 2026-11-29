# Spring Data Redis 集成规则

## 适用范围

适用于 Lettuce 配置、`StringRedisTemplate`、序列化安全与 `@Cacheable` 事务协同；通用建模见 `backend.redis`。

## 客户端、序列化与缓存事务边界

- Lettuce 显式配置连接/命令超时、优雅停机及 Cluster 自适应拓扑刷新。
- 禁用默认 `JdkSerializationRedisSerializer` 及无白名单的 `activateDefaultTyping`/autoType。
- 优先用 `StringRedisTemplate` 配 `ObjectMapper` 绑定 DTO/`record`；**Spring Data Redis 3.x（Spring Boot 3+）已移除 `setObjectMapper()`**，须用构造器 `new Jackson2JsonRedisSerializer<>(objectMapper, TargetDto.class)`。
- 反序列化失败按脏缓存降级：**先打脱敏 `log.warn` 再删坏 Key 回源**，禁抛异常击穿主链路。
- `@Cacheable` 按 `cacheName` 设有限 TTL 与显式 `key`（禁用裸 `SimpleKeyGenerator`）；写事务内统一在 `TransactionSynchronization.afterCommit` 失效缓存。

## 正确示例

```java
public Optional<OrderDto> find(String tenantId, String id) {
    String key = "orders:v2:" + tenantId + ":" + id;
    String json = stringRedisTemplate.opsForValue().get(key);
    if (json == null) return Optional.empty();
    try {
        return Optional.of(mapper.readValue(json, OrderDto.class));
    } catch (JsonProcessingException ex) {
        log.warn("Corrupted cache key={} err={}", key, ex.getClass().getSimpleName());
        stringRedisTemplate.delete(key);
        return Optional.empty();
    }
}
```

## 反例

```java
RedisTemplate<Object, Object> tpl = new RedisTemplate<>();
tpl.setConnectionFactory(factory);
```

该反例沿用默认 JDK 二进制序列化，造成不可读 Key、类耦合与反序列化风险。
