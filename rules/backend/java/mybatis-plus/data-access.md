# MyBatis-Plus 数据访问规则

## 适用范围

适用于 BaseMapper/IService、通用 CRUD、Wrapper、实体和自定义 Mapper 边界。MyBatis 基础规则同时适用。

## CRUD 与建模

- 简单、无特殊业务语义的 CRUD 可复用 BaseMapper/Service，复杂查询、锁和关键写入使用具名 Mapper 方法。
- 通用 Service API 不得穿过应用边界直接暴露给 Controller，也不允许客户端传入 Wrapper。
- 实体反映持久化需求，不直接作为 API DTO；查询只 select 用例需要的列。
- 优先 Lambda Wrapper 避免字符串列名；条件构造集中在数据访问边界并测试空值语义。
- 不得把数据库字段名、Wrapper 或 MyBatis-Plus 页对象泄露到领域与外部契约。
- 只有经审查的简单 SQL 才用 Wrapper；复杂联表、窗口函数和方言优化保留明确 SQL。

## 正确示例

```java
lambdaQuery().select(OrderEntity::getId, OrderEntity::getStatus)
    .eq(OrderEntity::getTenantId, tenantId).list();
```

## 反例

```java
@PostMapping("/search") List<OrderEntity> search(@RequestBody QueryWrapper<OrderEntity> wrapper) { ... }
```

该反例暴露持久化实体和查询构造器，使外部输入可控制数据库查询结构。

## 自检清单

- [ ] 通用 CRUD 是否被限制在无特殊业务语义的场景？
- [ ] Entity、Wrapper 和页对象是否没有泄露到 API/领域？
- [ ] 查询是否选择必要列且使用类型安全条件？
- [ ] 复杂 SQL 是否保留为具名、可调优的 Mapper 契约？
