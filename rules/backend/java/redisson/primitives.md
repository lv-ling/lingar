# Redisson 协调原语选型规则

## 适用范围

适用于 Redisson 原子类、`RRateLimiter`、`RPermitExpirableSemaphore` 与队列原语选型。

## 按最小语义选型

- 单 Key 计数或 CAS 优先用 `RAtomicLong` 或 `RBucket.setIfAbsent`，禁用分布式锁包裹单值原子操作。
- 全局并发配额控制必须用带租约过期的 `RPermitExpirableSemaphore`（禁用宕机泄漏许可的裸 `RSemaphore`），保存 `permitId` 并在 `finally` 调 `tryRelease(permitId)`。
- 限流用 `RRateLimiter`，明确 `RateType.OVERALL`（全局）与 `PER_CLIENT`（单实例）语义。
- `RDelayedQueue`/`RBlockingQueue` 严禁替代要求持久化确认与死信重投的消息队列或数据库 Outbox。

## 正确示例

```java
RRateLimiter limiter = redisson.getRateLimiter("limiter:sms:" + tenantId);
limiter.trySetRate(RateType.OVERALL, 200, 1, RateIntervalUnit.SECONDS);
if (!limiter.tryAcquire()) throw new RateLimitExceededException("LIMITED");

RPermitExpirableSemaphore sem = redisson.getPermitExpirableSemaphore("sem:export");
sem.trySetPermits(10);
String permitId = sem.tryAcquire(200, 30_000, TimeUnit.MILLISECONDS);
if (permitId == null) throw new ResourceBusyException("FULL");
try { runExport(); } finally { sem.tryRelease(permitId); }
```

## 反例

```java
lock.lock();
try { redisson.getAtomicLong("visits").incrementAndGet(); } finally { lock.unlock(); }
```

该反例为单 Key 原子自增额外套分布式锁，徒增网络往返并降低吞吐。
