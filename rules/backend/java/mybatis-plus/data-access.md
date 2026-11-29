# MyBatis-Plus 数据访问规则

## 适用范围

适用于 `BaseMapper`/`IService`、`LambdaQueryWrapper` 与自定义 Mapper 协作边界；MyBatis 基础规则同时适用。

## CRUD 与 Wrapper 边界

- `BaseMapper`/`IService` 仅用于单表简单读写；复杂关联、聚合、锁与关键状态流转使用具名 Mapper 方法与显式 SQL。
- 严禁 Controller 直接暴露 `IService`，严禁接口入参接收 `Wrapper`/`Page` 或直接返回持久化 `Entity`。
- 单表条件优先用类型安全的 `LambdaQueryWrapper` 并通过 `.select(...)` 指定必要列，禁止硬编码字符串列名。
- 核心过滤键（主键、单号、租户 ID）禁止放入 `.eq(cond, ...)` 的可跳过分支。

## 正确示例

```java
return orderMapper.selectList(
    Wrappers.<OrderEntity>lambdaQuery()
        .select(OrderEntity::getId, OrderEntity::getStatus)
        .eq(OrderEntity::getTenantId, Objects.requireNonNull(tenantId))
        .eq(status != null, OrderEntity::getStatus, status)
        .last("LIMIT 100")
).stream().map(OrderBriefDto::from).toList();
```

## 反例

```java
@PostMapping("/search")
public List<OrderEntity> search(@RequestBody QueryWrapper<OrderEntity> wrapper) { ... }
```

该反例将数据库 `Entity` 与 `QueryWrapper` 暴露给外部调用方，导致任意列探测与全表查询风险。
