# Spring Security 授权规则

## 适用范围

适用于角色/权限、方法级授权、对象所有权、租户隔离、批量操作和越权防护。

## 决策与数据范围

- 权限按业务能力命名并遵循最小权限，不用无界 `ADMIN` 角色替代可审计的具体能力。
- 端点级规则只能证明访问某类 API；对象所有权、租户范围和状态约束在 Service/领域边界校验。
- 授权必须使用服务端加载的对象与受信身份上下文，不信任 body/query/header 中的 ownerId、tenantId 或 role。
- 查询在数据访问边界应携带租户/权限范围，不先加载其他租户数据再在内存过滤。
- 批量操作对每个目标或可证明的集合范围授权，不因第一个目标有权就授权整批。
- 授权与写入之间存在竞争时，使用事务条件、版本或数据库约束防止 TOCTOU。
- 客户端隐藏按钮只改善体验，不是授权控制。

## 正确示例

```java
@PreAuthorize("hasAuthority('order:cancel')")
public void cancel(OrderId id) { orders.cancelOwnedBy(id, currentTenant(), currentUser()); }
```

## 反例

```java
if (request.tenantId().equals(order.tenantId())) mapper.delete(order.id());
```

该反例信任请求提供的租户身份，攻击者可伪造它访问其他租户数据。

## 自检清单

- [ ] 权限是否最小化、业务化且可审计？
- [ ] 端点、方法、对象和租户授权是否全部覆盖？
- [ ] 身份与范围是否只来自受信服务端上下文？
- [ ] 批量和并发写入是否防止越权与 TOCTOU？
