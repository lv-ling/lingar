# Redisson 分布式锁规则

## 适用范围

适用于 Redisson `RLock` 加锁、Watchdog 与租约选择、安全解锁及数据库兜底。

## Watchdog 陷阱、临界区与解锁保护

- 锁 Key 精确绑定最小冲突资源（`locks:order:pay:{orderId}`），禁用全局粗锁。
- **严防 `leaseTime > 0` 关闭 Watchdog**：`tryLock(waitTime, leaseTime, unit)` 传正数 `leaseTime > 0` **会禁用 Watchdog 自动续期**！耗时波动的本地临界区调用 `lock.tryLock(waitTime, unit)` 启用 Watchdog；若显式设正数租约，必须靠数据库版本号/状态条件防锁超时后的旧持有者脏写。
- 临界区保持短小，严禁持锁调外部网络接口；`finally` 先验 `lock.isHeldByCurrentThread()` 再 `unlock()`，并捕获处理租约过期引发的 `IllegalMonitorStateException`。

## 正确示例

```java
RLock lock = redisson.getLock("locks:order:settle:" + orderId);
if (!lock.tryLock(500, TimeUnit.MILLISECONDS)) throw new ResourceBusyException("BUSY");
try {
    orderService.settleWithVersionCheck(orderId);
} finally {
    if (lock.isHeldByCurrentThread()) {
        try { lock.unlock(); }
        catch (IllegalMonitorStateException ex) { log.warn("Lock expired orderId={}", orderId); }
    }
}
```

## 反例

```java
lock.tryLock(1, 5, TimeUnit.SECONDS); // 正数 leaseTime 禁用 Watchdog
try { remoteGateway.pay(orderId); } finally { lock.unlock(); }
```

该反例关闭续期并持锁执行慢远程调用，锁提前释放导致并发重入与解锁抛错。
