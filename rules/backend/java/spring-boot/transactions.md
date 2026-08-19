# Spring 事务规则

## 适用范围

适用于声明式事务边界、传播、隔离、回滚、事务事件和跨系统一致性。

## 边界与语义

- 事务边界位于用例/Application Service，覆盖一个需要原子性的业务操作；Controller 和 Mapper 不自行提交。
- 事务方法保持短小，不在持有数据库连接/锁时做用户交互、长计算或不可控远程调用。
- 传播、隔离、超时、只读和回滚规则根据业务不变式显式决定，不盲目复制注解。
- 了解代理边界：自调用、非受管对象、新线程和异步回调不得被假设自动参与当前事务。
- 业务拒绝是回滚还是提交必须与异常类型和项目回滚默认值一致并经测试。

## 跨资源一致性

- 不得把数据库事务与外部 HTTP/消息发送误认为同一原子事务。
- 事务后副作用使用 after-commit、outbox 或可恢复工作流，并具备幂等消费与重试约束。
- 并发正确性使用唯一约束、版本列、条件更新或合适锁保证，不只做“先查后写”。

## 正确示例

```java
@Transactional
public OrderId create(CreateOrder command) {
    var order = orders.insert(Order.create(command));
    outbox.append(OrderCreated.from(order));
    return order.id();
}
```

## 反例

```java
@Transactional public void create(Order order) { mapper.insert(order); remoteClient.notify(order); }
```

该反例在本地事务内调用不可控远程系统，无法保证两者原子且延长持锁时间。

## 自检清单

- [ ] 事务是否对应一个原子业务用例且边界短小？
- [ ] 传播、隔离、超时和回滚是否经过显式评估？
- [ ] 代理、异步和自调用语义是否正确？
- [ ] 跨资源副作用是否可恢复、可幂等？
