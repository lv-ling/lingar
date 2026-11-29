# Spring 事务规则

## 适用范围

适用于 `@Transactional` 边界、AOP 代理限制、短事务控制与跨系统最终一致性。

## 事务边界与跨资源协同

- 事务声明在 Service 用例入口并显式指定 `@Transactional(rollbackFor = Exception.class)`；只读查询标 `readOnly = true`。
- **严守短事务**：严禁在事务内执行远程 HTTP/RPC、文件传输或长耗时计算，避免占满连接池与放大行锁等待。
- **防范 AOP 自调用失效**：同类内 `this.method()`、`private`/`final` 方法及异步新线程均不经过事务代理。
- 数据库事务不包含外部 MQ/HTTP 原子性；事务后副作用统一用本地 Outbox 表或 `@TransactionalEventListener(phase = AFTER_COMMIT)` 加幂等消费保障。
- 并发扣减与防重必须靠数据库唯一约束、原子条件更新或乐观锁，禁止“先查后写”内存竞态。

## 正确示例

```java
@Transactional(rollbackFor = Exception.class)
public Long placeOrder(PlaceOrderCmd cmd) {
    OrderEntity order = OrderEntity.from(cmd);
    orderMapper.insert(order);
    outboxMapper.insert(OutboxEvent.placed(order.getId())); // 同库原子落盘
    return order.getId();
}
```

## 反例

```java
@Transactional
public void place(OrderEntity o) { orderMapper.insert(o); remoteClient.notify(o); }
```

该反例在本地数据库事务内同步调外部网络接口，延长持锁且无法保证跨系统原子回滚。
