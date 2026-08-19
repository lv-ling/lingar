# Redisson 可靠性与测试规则

## 适用范围

适用于 Redisson 客户端配置、线程模型、故障转移、竞争、取消、监控和故障测试。

## 故障语义

- 根据 Redis 部署拓扑配置节点发现、连接、重试和副本同步，不将单机测试结果推广到故障转移。
- 锁和协调安全性必须考虑主从切换、网络分区、客户端暂停和锁记录未复制；高风险正确性不只依赖“拿到锁”。
- 同步、异步、reactive API 保持各自线程/上下文语义，不在 Netty event loop 或 reactive 线程上做阻塞等待。
- 取消、超时和应用停机必须停止等待、释放已持有资源并关闭客户端，不留下无所有者任务。
- 指标覆盖获取成功/超时、等待时长、持有时长、竞争、租约到期、释放失败和故障转移。

## 测试与演练

- 测试多实例竞争、获取超时、临界区异常、长暂停、重入、误释放和幂等。
- 在与生产同类型的 Redis 拓扑中测试主节点终止、复制延迟、网络断开和恢复，验证数据库/fencing 不变式。
- 压测验证高竞争下的吞吐、延迟、公平性和 Redis 负载，不以单线程功能测试代替。

## 正确示例

```text
pause holder -> lease expires -> second holder writes with newer fencing token -> stale write is rejected
```

## 反例

```text
one JVM acquires and releases a lock once; test declares distributed correctness proven
```

该反例没有覆盖分布式竞争、故障转移、租约到期和旧持有者写入。

## 自检清单

- [ ] 客户端配置是否与真实 Redis 拓扑和故障模式一致？
- [ ] 线程/异步模型是否避免 event loop 阻塞和上下文丢失？
- [ ] 锁竞争、租约、释放和故障转移是否可观测？
- [ ] 是否通过多实例、故障和高竞争测试验证不变式？
