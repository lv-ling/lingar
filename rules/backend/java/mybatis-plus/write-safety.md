# MyBatis-Plus 写操作安全规则

## 适用范围

适用于条件写防护、`@Version` 乐观锁两种正确模式、批量写入与逻辑删除唯一索引协同。

## 写条件、乐观锁与逻辑删除唯一索引

- **断言非空业务条件**：`TenantLineInnerInterceptor` / `@TableLogic` 注入 `WHERE tenant_id = ? AND deleted = 0` 后，空业务 `Wrapper` **不会被 `BlockAttackInnerInterceptor` 拦截**，会瞬间误删/误改整租户数据！`update`/`remove` 前必验业务键非空，关键写入断言影响行数 `== 1`。
- **`@Version` 乐观锁禁传 `null` 实体后漏写自增**：插件与 `MetaObjectHandler` 仅在 `entity != null` 时生效。二选一：(a) 传带已读 `version` 的非空 `entity` 调 `updateById(entity)`/`update(entity, wrapper)` 重写 `SET version = newVer WHERE id = ? AND version = oldVer`；(b) 首参 `null` 时显式写 `.eq(OrderEntity::getVersion, ver).setSql("version = version + 1")` 并手动赋值 `updatedAt`。
- `saveBatch`/`MybatisBatch` 限批次上限并开启 JDBC 批量重写（MySQL `rewriteBatchedStatements=true` / PG `reWriteBatchedInserts=true`）。
- **逻辑删除禁建 `0/1` `deleted` 联合唯一索引**：PG 用部分唯一索引 `WHERE deleted = false`；MySQL 用 `deleted_token BIGINT NOT NULL DEFAULT 0`（软删写主键 `id`）建唯一索引，配 `@TableLogic(value = "0", delval = "id")` 对齐。

## 正确示例

```java
// (a) 非空 entity 携带 version，触发 OptimisticLockerInnerInterceptor 与自动填充
OrderEntity patch = new OrderEntity();
patch.setId(orderId); patch.setVersion(ver); patch.setStatus(OrderStatus.PAID);
if (orderMapper.updateById(patch) != 1) throw new OptimisticLockException("CONFLICT");

// (b) entity 为 null 时，显式匹配旧版本、SQL 自增并手动设 updatedAt
int rows = orderMapper.update(null, Wrappers.<OrderEntity>lambdaUpdate()
    .eq(OrderEntity::getId, Objects.requireNonNull(orderId))
    .eq(OrderEntity::getVersion, ver).setSql("version = version + 1")
    .set(OrderEntity::getStatus, OrderStatus.PAID).set(OrderEntity::getUpdatedAt, Instant.now(clock)));
if (rows != 1) throw new OptimisticLockException("CONFLICT");
```

## 反例

```java
orderMapper.update(null, Wrappers.<OrderEntity>lambdaUpdate()
    .eq(req.id() != null, OrderEntity::getId, req.id()).set(OrderEntity::getStatus, OrderStatus.CANCELLED));
```

该反例首参 `null` 使乐观锁与自动填充失效，且 `req.id()` 为空时穿透防全表插件误改整租户。
