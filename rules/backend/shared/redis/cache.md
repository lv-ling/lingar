# Redis 缓存建模规则

## 适用范围

适用于 Redis 数据分类、Key 命名空间、TTL、序列化兼容与降级；Redis 默认非唯一事实源。

## 建模与生命周期

- 明确数据属于可重建缓存、短期会话、计数还是协调原语，并定义权威数据源与丢失恢复路径。
- Key 统一按 `{service}:{domain}:v{schema}:{tenant}:{id}` 构造，取受信租户上下文，严禁在 Key 中拼入邮箱、手机号、Token 等敏感明文。
- 非持久 Key 必须绑定有限 TTL，同批热点叠加随机抖动；破坏性结构变更切换新版本号命名空间（`v1` -> `v2`），不就地强解旧字节。
- 单 Key 仅存必要精简字段并设大小上限，禁止缓存无界集合或完整 HTTP 响应；禁用允许任意类实例化的反序列化机制。
- 区分未命中、反序列化损坏与 Redis 故障：损坏 Key 删除后回源，故障时限流回源或降级。

## 正确示例

```redis
SET orders:summary:v2:t_8f3a:ord_9012 '{"status":"PAID","amount":"199.00"}' EX 1847
```

## 反例

```redis
SET user:alice@example.com "<full-orm-entity-dump>"
```

该反例在 Key 中暴露敏感邮箱，缓存完整大对象且无版本号与过期时间。
