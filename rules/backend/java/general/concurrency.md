# Java 并发与异步任务规则

## 适用范围

适用于多线程共享状态、Executor、Future、定时任务、并行流和取消。虚拟线程等能力取决于项目 Java 基线与压测，不作为通用强制要求。

## 状态、任务与资源

- 默认使用不可变对象、线程封闭或消息传递；只在必要时共享可变状态。
- 共享状态必须声明不变式和同步策略，不得混用多种机制导致部分保护。
- 锁范围最小且顺序稳定；持锁时不进行无界等待、远程调用或用户回调。
- 禁止业务代码随意 `new Thread` 或使用无界队列；Executor 必须有所有者、命名、容量、拒绝策略和关闭路径。
- 线程池、队列和并发数根据 CPU/I/O 特性、下游容量和压测证据配置。
- 每个异步操作必须有超时、取消和异常观察路径，不得丢弃 Future。
- 定时任务明确重叠、误火、补偿和多实例执行策略。

## 上下文与取消

- 不得假设 ThreadLocal 自动传播到异步任务；请求、安全和追踪上下文使用经测试的显式机制。
- 取消信号传播给子任务和阻塞调用，任务退出时清理资源。
- 并行执行不得破坏原有顺序、事务、幂等和限流语义。

## 正确示例

```java
try {
    return future.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
} catch (InterruptedException cause) {
    Thread.currentThread().interrupt();
    throw new OperationCancelled(cause);
}
```

## 反例

```java
items.parallelStream().forEach(item -> remoteClient.update(item));
```

该反例使用共享池无界并发调用下游，没有超时、限流、取消或错误聚合。

## 自检清单

- [ ] 共享可变状态是否完整受保护？
- [ ] Executor、队列、并发度和关闭是否有所有者？
- [ ] 超时、取消、中断和异常是否传播？
- [ ] 是否经过竞争、资源饱和与停机测试？
