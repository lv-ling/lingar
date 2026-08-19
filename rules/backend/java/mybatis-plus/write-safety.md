# MyBatis-Plus 写操作安全规则

## 适用范围

适用于 update/delete、批量写入、影响行数、逻辑删除、乐观锁和并发冲突。

## 条件与结果

- update/delete 必须包含经业务确认的明确条件；条件对象全空时启动防全表门禁而非继续执行。
- 批量写有最大条数、授权、预览/审计和可恢复策略，不接受无界 ID 列表。
- 关键写入检查影响行数：0 行区分不存在、条件不匹配或版本冲突，超过预期行数立即失败。
- 乐观锁冲突返回稳定业务结果，只在整个用例可安全重放时才重试。

## 逻辑删除

- 逻辑删除与业务状态分离；需频繁查询“已删除”数据时重新评估是否应使用状态/归档。
- 唯一约束、关联、索引和重新创建语义必须包含逻辑删除的影响。
- 管理员查询和数据修复若绕过默认过滤，必须受单独权限、审计和测试保护。

## 正确示例

```java
boolean changed = service.update(new LambdaUpdateWrapper<OrderEntity>()
    .eq(OrderEntity::getId, id).eq(OrderEntity::getVersion, expectedVersion)
    .set(OrderEntity::getStatus, nextStatus));
if (!changed) throw new ConcurrentModification("ORDER_VERSION_CONFLICT");
```

## 反例

```java
service.remove(new QueryWrapper<>()); // empty wrapper
```

该反例将空条件交给删除 API，可能造成全表数据丢失。

## 自检清单

- [ ] 写条件和最大影响行数是否明确？
- [ ] 0 行、超预期行和版本冲突是否可区分？
- [ ] 批量操作是否有上限、权限、审计和恢复路径？
- [ ] 逻辑删除是否与唯一性、查询和修复策略一致？
