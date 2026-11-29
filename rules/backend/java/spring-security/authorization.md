# Spring Security 授权规则

## 适用范围

适用于细粒度权限、`@PreAuthorize`、对象归属校验、租户隔离、批量鉴权与 `403`/`404` 语义。

## 动作鉴权、对象归属与租户隔离

- 权限按最小业务能力命名（如 `order:cancel`），避免用粗粒度 `ROLE_ADMIN` 替代具体高危权限。
- `@PreAuthorize` 仅校验动作权限；**对象归属与租户隔离必须在 Service 与 SQL 条件中强制执行**，从受信认证上下文取 `tenantId`/`userId` 拼入 `WHERE`，严禁信任请求体中的 `tenantId` 或全表查出后内存过滤。
- 批量写操作必须验证全部目标记录均属当前租户与授权范围（校验 `affectedRows == ids.size()` 不符回滚）。
- **统一 `403` 与 `404` 边界**：缺少角色或动作权限返回 `403 Forbidden`；具备动作权限但访问跨租户或他人私有资源时，按接口防探测策略在带租户查询未命中后返回 `404 Not Found` 隐藏资源存在性。

## 正确示例

```java
@PreAuthorize("hasAuthority('order:cancel')") // 缺动作权限 -> 403
@Transactional(rollbackFor = Exception.class)
public void cancel(Long orderId, AuthenticatedActor actor) {
    if (orderMapper.cancelByOwner(actor.tenantId(), actor.userId(), orderId) == 0) {
        throw new ResourceNotFoundException("ORDER_NOT_FOUND"); // 跨租户/非本人 -> 404 隐藏存在性
    }
}
```

## 反例

```java
if (request.tenantId().equals(order.getTenantId())) orderMapper.deleteById(order.getId());
```

该反例采信客户端传入的 `tenantId` 判断归属，攻击者伪造参数即可跨租户越权删除。
