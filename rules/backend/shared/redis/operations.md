# Redis 容量与运维规则

## 适用范围

适用于内存水位淘汰、大 Key/热 Key 治理、渐进遍历、Lua 原子边界与集群分片。

## 容量、命令与集群约束

- 配置内存上限告警与匹配的淘汰策略（纯缓存用 `allkeys-lru`/`allkeys-lfu`，不可丢协调状态禁止混用无差别淘汰实例）。
- 限制单 Key 体积与集合元素上限（如 String `<= 10KB`、集合元素 `<= 5000`）；删除大 Key 或批量清理使用非阻塞 `UNLINK` 替代 `DEL`。
- 严禁在线执行 `KEYS`、`FLUSHALL` 或无界全量 `HGETALL`/`SMEMBERS`；遍历一律使用带批次与耗时上限的 `SCAN`/`HSCAN`/`SSCAN`/`ZSCAN`。
- Pipeline 仅省往返、不保证原子性；多步原子操作使用条件命令或短小确定性 Lua（脚本操作的 Key 必须全部显式传入 `KEYS`）。
- Cluster 多 Key 命令与 Lua 须共属同一哈希槽，仅在确需共位且无单分片热点风险时使用 `{hash_tag}`；指标标签禁止包含具体业务 Key。

## 正确示例

```redis
SCAN 0 MATCH orders:summary:v1:t_8f3a:* COUNT 200
UNLINK orders:summary:v1:t_8f3a:ord_101 orders:summary:v1:t_8f3a:ord_102
```

## 反例

```redis
KEYS orders:*
DEL orders:1 orders:2 ... orders:500000
```

该反例全库阻塞扫描并同步删除海量 Key，会卡死单线程事件循环并触发主从误切换。
