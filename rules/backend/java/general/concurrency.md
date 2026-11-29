# Java 并发与异步任务规则

## 适用范围

适用于共享状态同步、平台线程池、Java 21+ 虚拟线程、`CompletableFuture` 与上下文传播。

## 线程池、异步与虚拟线程护栏

- 共享可变状态须明确锁边界，持锁期间严禁远程 I/O 或无界等待。
- 禁用裸 `new Thread` 或 `Executors` 无界工厂；平台 `ThreadPoolExecutor` 须指定线程名前缀、有界队列、核心/最大线程数、拒绝策略与优雅停机。
- 异步调用必须设超时与异常捕获，禁止丢弃 `Future`；捕获 `InterruptedException` 须调 `Thread.currentThread().interrupt()`；上下文经装饰器显式传递并在 `finally` 清理。
- **Java 21+ 虚拟线程（`spring.threads.virtual.enabled=true`）**：**严禁池化虚拟线程**，改用 `Semaphore` 限制下游并发；**JDK 21 避免在 `synchronized` 内执行阻塞 I/O**（防载体 pinning，改用 `ReentrantLock`）；严禁在虚拟线程 `ThreadLocal` 缓存大对象。

## 正确示例

```java
if (!semaphore.tryAcquire()) throw new RejectedExecutionException("BUSY");
try {
    return client.getAsync(id).get(timeout.toMillis(), TimeUnit.MILLISECONDS);
} catch (InterruptedException ex) {
    Thread.currentThread().interrupt();
    throw new IllegalStateException("INTERRUPTED", ex);
} finally {
    semaphore.release();
}
```

## 反例

```java
items.parallelStream().forEach(i -> { synchronized (lock) { remote.call(i); } });
```

该反例占用公共池无超时调用下游，且在 `synchronized` 内阻塞触发虚拟线程 pinning。
