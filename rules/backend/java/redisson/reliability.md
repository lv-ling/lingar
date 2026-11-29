# Redisson 可靠性与测试规则

## 适用范围

适用于 Redisson 客户端超时配置、异步线程边界、主从故障转移语义与竞争测试。

## 超时、线程与故障边界

- 客户端 `Config` 须匹配生产 Redis 拓扑，显式收敛 `connectTimeout`、`timeout`、`retryAttempts` 与 `lockWatchdogTimeout`，禁用过大默认重试。
- 主从异步复制在故障切换瞬间可能丢失未同步锁记录；资金与库存等强一致写入必须叠加数据库唯一键或乐观锁兜底。
- 使用 `RFuture` / Reactive 接口时，严禁在 Netty EventLoop 线程内执行阻塞 JDBC/HTTP 或同步 `get()`。
- 优雅停机须等待持锁任务退出并调用 `redisson.shutdown()`；集成测试用真实 Redis 验证多线程竞争、超时及租约过期后的数据库版本拦截。

## 正确示例

```java
@Bean(destroyMethod = "shutdown")
RedissonClient redissonClient(RedisProperties p) {
    Config cfg = new Config();
    cfg.setLockWatchdogTimeout(30_000L);
    cfg.useSingleServer()
        .setAddress("redis://" + p.getHost() + ":" + p.getPort())
        .setConnectTimeout(2_000)
        .setTimeout(1_500)
        .setRetryAttempts(2);
    return Redisson.create(cfg);
}
```

## 反例

```java
lock.tryLockAsync(200, TimeUnit.MILLISECONDS)
    .thenAccept(ok -> { if (ok) jdbcTemplate.update("UPDATE ..."); }); // 阻塞 Netty I/O 线程！
```

该反例在异步网络回调中执行同步阻塞 SQL，会卡死客户端全局收发与续期心跳。
