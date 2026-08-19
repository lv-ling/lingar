# Redisson 分布式锁规则

## 适用范围

适用于 Redisson 互斥锁、读写锁、公平锁、租约、watchdog、fencing 和临界区。分布式锁只是合作式协调，不替代数据库约束和幂等。

## 获取、持有与释放

- 锁 key 与一个业务资源/冲突范围一一对应，统一生成且不含敏感原文。
- 使用有限 wait time 和经评估的 lease/watchdog；获取超时返回明确业务结果，不无限阻塞。
- 只在成功获取且当前执行单元仍持有时于 finally 释放，不用其他线程代为 unlock。
- 临界区保持短小可预测，不持锁执行用户交互、大批量或不可控外部网络调用。
- 锁丢失、租约到期或长暂停后，旧持有者不得继续无条件写外部资源；高风险写入使用 fencing token/版本条件。
- 公平锁、读写锁或多锁只在其语义确实必要且经故障测试时选用，不为“更安全”盲目增加复杂度。

## 正确示例

```java
boolean locked = lock.tryLock(wait.toMillis(), lease.toMillis(), MILLISECONDS);
try { if (!locked) throw new BusyResource(); updateWithVersion(); }
finally { if (locked && lock.isHeldByCurrentThread()) lock.unlock(); }
```

## 反例

```java
lock.lock(); remoteClient.call(); lock.unlock();
```

该反例无等待/租约上限、无 finally，并在不可控网络调用期间持锁。

## 自检清单

- [ ] 锁 key 是否精确对应业务冲突范围？
- [ ] wait、lease/watchdog、释放所有权是否正确？
- [ ] 临界区是否短小且无不可控外部调用？
- [ ] 锁过期后是否仍由 fencing/版本条件保护关键写入？
