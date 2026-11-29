# Redis 缓存一致性规则

## 适用范围

适用于 Cache-Aside 读写失效顺序、并发版本保护与击穿/穿透/雪崩防护。

## 一致性与重建防护

- 明确最大可容忍陈旧窗口；权限回收、封禁、余额扣减等强一致决策严禁仅依赖可陈旧缓存。
- Cache-Aside 以数据库为权威源：写操作必须在数据库事务提交后再删除或更新缓存，失效失败须有界重试或经 Outbox 异步补偿。
- 并发回填或更新缓存须校验数据版本号，防止慢查询用旧快照覆盖新值。
- 热点 Key 重建采用 Single-Flight、逻辑过期或有界互斥锁，等待方设超时上限，禁止无限自旋。
- 穿透查询采用短 TTL 空值标记或布隆过滤器；集中过期通过随机 TTL 抖动与预热缓解。

## 正确示例

```lua
-- 仅当新版本高于缓存当前版本时更新并续期（KEYS[1]=key, ARGV[1]=ver, ARGV[2]=json, ARGV[3]=ttl）
local cur = redis.call('HGET', KEYS[1], 'ver')
if (not cur) or tonumber(ARGV[1]) > tonumber(cur) then
  redis.call('HSET', KEYS[1], 'ver', ARGV[1], 'payload', ARGV[2])
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[3]))
  return 1
end
return 0
```

## 反例

```redis
-- 数据库事务提交前先无条件覆盖缓存，事务回滚或乱序并发将遗留永久脏数据
SET orders:summary:v2:t_8f3a:ord_9012 '{"status":"PAID"}' EX 3600
```

该反例先于数据库生效且无版本保护，会暴露未提交或已过期的脏状态。
