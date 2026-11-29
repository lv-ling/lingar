# MyBatis-Plus 插件治理规则

## 适用范围

适用于 `MybatisPlusInterceptor` 插件顺序、多租户隔离、分页上限、乐观锁、防全表盲区与自动填充。

## 插件顺序与防全表盲区

- 单一配置类按顺序注册：`1. TenantLineInnerInterceptor / 数据权限` -> `2. DynamicTableNameInnerInterceptor` -> `3. PaginationInnerInterceptor(DbType, maxLimit)` -> `4. OptimisticLockerInnerInterceptor` -> `5. BlockAttackInnerInterceptor`；严禁分页早于租户插件导致 `COUNT` 越权。
- **警惕多租户 + 逻辑删除下的 `BlockAttackInnerInterceptor` 盲区**：`TenantLineInnerInterceptor` 与 `@TableLogic` 先注入 `WHERE tenant_id = ? AND deleted = 0`，传入**空业务 `Wrapper`** 时 SQL 已带 `WHERE`，**不会被 `BlockAttackInnerInterceptor` 拦截**，将直接清空或篡改整租户数据！`update`/`remove` 前必须断言业务条件非空。
- `OptimisticLockerInnerInterceptor` 与 `MetaObjectHandler` 仅在首参 `entity != null` 时生效；`@InterceptorIgnore` 须限最小 Mapper 方法并经安全评审。

## 正确示例

```java
@Bean
MybatisPlusInterceptor mpInterceptor(TenantLineHandler tenant) {
    var mp = new MybatisPlusInterceptor();
    mp.addInnerInterceptor(new TenantLineInnerInterceptor(tenant));
    var page = new PaginationInnerInterceptor(DbType.POSTGRE_SQL);
    page.setMaxLimit(200L);
    mp.addInnerInterceptor(page);
    mp.addInnerInterceptor(new OptimisticLockerInnerInterceptor());
    mp.addInnerInterceptor(new BlockAttackInnerInterceptor());
    return mp;
}
```

## 反例

```java
mp.addInnerInterceptor(new PaginationInnerInterceptor());
mp.addInnerInterceptor(new TenantLineInnerInterceptor(tenant));
```

该反例颠倒租户与分页顺序且无 `maxLimit`，导致跨租户计数泄露与深分页风险。
