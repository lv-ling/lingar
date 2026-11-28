# MyBatis-Plus 插件治理规则

## 适用范围

适用于 `MybatisPlusInterceptor` 内部插件顺序、多租户隔离、动态表名、数据权限、分页上限、乐观锁、防全表攻击、自动填充与自定义 SQL 注入器治理。

## 标准插件顺序契约

- 所有内部拦截器必须在单一配置类中显式按确定顺序注册到 `MybatisPlusInterceptor`；涉及多插件组合时，严格遵循以下标准顺序：
  1. `TenantLineInnerInterceptor`（多租户行级隔离）与数据权限拦截器（最先注入过滤条件，确保后续 `COUNT` 与业务 SQL 均受限）
  2. `DynamicTableNameInnerInterceptor`（动态表名路由）
  3. `PaginationInnerInterceptor`（物理分页，显式指定 `DbType` 与单页最大条数上限 `maxLimit`）
  4. `OptimisticLockerInnerInterceptor`（乐观锁版本号递增与校验）
  5. `BlockAttackInnerInterceptor`（阻断无 `WHERE` 条件的危险全表 `UPDATE`/`DELETE`）
- 严禁把分页插件放在多租户或数据权限插件之前，否则生成的 `COUNT` 语句或分页子查询可能遗漏隔离条件导致越权统计。

## 隔离、分页、自动填充与自定义 SQL

- 租户 ID 与操作人身份必须取自已认证的服务端安全上下文，严禁信任请求体传入的 `tenantId`；异步线程、消息消费与定时任务必须显式传递并清理上下文，临时忽略租户（`@InterceptorIgnore`）须经安全评审、限定最小 Mapper 方法并记录审计。
- `PaginationInnerInterceptor` 的 `maxLimit` 只是底层兜底，应用层入口仍须校验页码、页大小与排序白名单字段，防止排序字段拼接 SQL 注入或深分页拖垮数据库。
- `MetaObjectHandler` 自动填充仅使用统一 `Clock` 与受信操作人，并使用 `strictInsertFill`/`strictUpdateFill` 按需填充，不盲目覆盖业务显式赋值的字段。
- 必须明确插件对自定义 XML SQL、复杂 `JOIN`/子查询、原生批量操作及 `SqlInjector` 扩展的实际生效边界，并通过真实数据库方言集成测试锁定改写后的 SQL 行为，而非仅单测配置 Bean 存在。

## 正确示例

```java
@Bean
public MybatisPlusInterceptor mybatisPlusInterceptor(TenantLineHandler tenantHandler) {
    MybatisPlusInterceptor interceptor = new MybatisPlusInterceptor();
    interceptor.addInnerInterceptor(new TenantLineInnerInterceptor(tenantHandler));
    interceptor.addInnerInterceptor(new DynamicTableNameInnerInterceptor(tableNameHandler()));
    PaginationInnerInterceptor pagination = new PaginationInnerInterceptor(DbType.POSTGRE_SQL);
    pagination.setMaxLimit(200L);
    interceptor.addInnerInterceptor(pagination);
    interceptor.addInnerInterceptor(new OptimisticLockerInnerInterceptor());
    interceptor.addInnerInterceptor(new BlockAttackInnerInterceptor());
    return interceptor;
}
```

## 反例

```java
MybatisPlusInterceptor interceptor = new MybatisPlusInterceptor();
interceptor.addInnerInterceptor(new PaginationInnerInterceptor()); // 先分页后租户，且无 maxLimit 与防全表拦截
interceptor.addInnerInterceptor(new TenantLineInnerInterceptor(tenantHandler));
```

该反例颠倒了分页与多租户插件顺序，缺少单页上限与 `BlockAttackInnerInterceptor` 防护，存在越权计数和全表误写风险。

## 自检清单

- [ ] `MybatisPlusInterceptor` 是否严格按“租户/数据权限 -> 动态表名 -> 分页 -> 乐观锁 -> 防全表攻击”顺序注册？
- [ ] 多租户上下文是否来自受信认证态，且 `@InterceptorIgnore` 绕过点受控可审计？
- [ ] 分页是否配置了明确 `DbType`、`maxLimit` 与应用层排序白名单？
- [ ] 自动填充、自定义 XML 与插件组合是否具备真实方言集成测试？
