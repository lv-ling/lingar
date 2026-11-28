# MyBatis-Plus 写操作安全规则

## 适用范围

适用于 MyBatis-Plus 的条件更新/删除、批量写入上限、影响行数校验、乐观锁并发控制以及逻辑删除与唯一索引协同设计。

## 写条件、批量上限与影响行数

- `update`/`remove` 操作必须携带经业务前置校验的非空明确条件（优先使用类型安全的 `LambdaUpdateWrapper`/`LambdaQueryWrapper`）并包含租户或归属隔离字段；严禁向写接口传入可能全空的动态 Wrapper，并必须配合 `BlockAttackInnerInterceptor` 阻断全表更新/删除。
- 批量新增、更新和删除必须设置明确单次条数上限、分批大小、权限校验与审计日志，禁止直接透传客户端提交的无界 ID 列表。
- 资金、库存、状态流转等关键写操作必须显式断言受影响行数：返回 `0` 行时准确区分记录不存在、前置状态不满足或乐观锁版本冲突，超出预期行数立即抛错回滚。
- `@Version` 乐观锁仅在携带当前已读版本号按条件更新时生效；发生冲突后返回稳定并发冲突错误码，仅在整个业务用例幂等且重新读取最新状态后才允许受控重试。

## 逻辑删除与唯一索引安全模式

- 逻辑删除（`@TableLogic`）仅表达数据软回收，不得与业务“停用/归档/关闭”状态混用；若高频业务查询需要检索“已删除记录”，应改用独立状态字段或归档历史表。
- **严禁在存在业务唯一索引的表上直接组合 `0/1` 布尔型 `deleted` 列**（如 `UNIQUE (tenant_id, biz_code, deleted)` 会在同一业务键第二次软删除时触发唯一键冲突！）。必须采用以下安全模式之一：
  1. 使用删除时间戳或删除令牌列（如 `deleted_at BIGINT NOT NULL DEFAULT 0`，未删除为 `0`，软删除时写入当前毫秒时间戳或主键 `id`），将唯一索引建在 `(tenant_id, biz_code, deleted_at)` 上；
  2. 删除时在事务内将记录迁入归档表并物理删除主表活跃行。
- 绕过默认逻辑删除过滤的管理端查询或数据修复脚本必须编写自定义受控 Mapper 方法，并配套独立权限、审计与集成测试。

## 正确示例

```java
boolean updated = orderMapper.update(
    null,
    Wrappers.<OrderEntity>lambdaUpdate()
        .eq(OrderEntity::getTenantId, tenantId)
        .eq(OrderEntity::getId, orderId)
        .eq(OrderEntity::getVersion, expectedVersion)
        .set(OrderEntity::getStatus, OrderStatus.PAID)
) == 1;
if (!updated) {
    throw new OptimisticLockConflictException("ORDER_VERSION_CONFLICT");
}
```

## 反例

```sql
-- 反例：deleted 仅取 0/1，同一邮箱第二次注销重建再删除即报 Duplicate entry
ALTER TABLE sys_user ADD UNIQUE INDEX uk_tenant_email_deleted (tenant_id, email, deleted);
```

```java
orderService.remove(new LambdaQueryWrapper<OrderEntity>()
    .eq(req.getOrderId() != null, OrderEntity::getId, req.getOrderId())); // orderId 为空时退化为全表删除
```

上述反例一方面用 `0/1` 软删除列破坏重复删除后的唯一性，另一方面在参数为空时构造出无条件删除 Wrapper。

## 自检清单

- [ ] 所有更新/删除是否强制校验非空业务与租户条件，并开启防全表攻击门禁？
- [ ] 关键写操作是否断言了精确影响行数并正确处理乐观锁冲突？
- [ ] 含唯一约束的逻辑删除表是否使用删除时间戳/主键令牌列或归档表，而非 `0/1` 布尔列？
- [ ] 批量写入是否限制了批次规模、权限边界与失败回滚策略？
