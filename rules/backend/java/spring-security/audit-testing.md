# Spring Security 审计与测试规则

## 适用范围

适用于安全事件审计、凭据脱敏与认证/越权/跨租户自动化回归测试。

## 审计脱敏与安全测试矩阵

- 登录成败、改密/MFA、令牌吊销、权限变更、越权拒绝与高危管理操作必须输出结构化审计事件（含时间、操作人、租户、目标资源、IP 与 `traceId`），**严禁记录密码、Token、Session ID 或 Cookie 原文**。
- 受保护写接口的自动化测试至少覆盖四类场景：未认证返回 `401`、缺少角色/动作权限返回 `403`、具备动作权限但跨租户/非本人私有资源按防探测策略返回 `404`（且数据库零副作用）、合法请求成功。
- 自定义鉴权、JWT 或 Cookie 策略变更须补充过期/篡改签名/错误 `aud`、缺失 CSRF 与非法 `Origin` 的负向用例。

## 正确示例

```java
@Test
void enforces403ForMissingAuthorityAnd404ForCrossTenant() throws Exception {
    mvc.perform(post("/api/v1/orders/9001/cancel")
            .with(jwt().authorities(new SimpleGrantedAuthority("order:read"))))
        .andExpect(status().isForbidden()); // 缺动作权限 -> 403

    mvc.perform(post("/api/v1/orders/9001/cancel")
            .with(jwt().jwt(j -> j.claim("tenant_id", "t_other"))
                .authorities(new SimpleGrantedAuthority("order:cancel"))))
        .andExpect(status().isNotFound());  // 跨租户隐藏存在性 -> 404
}
```

## 反例

```java
log.warn("Login failed user={} password={} token={}", user, rawPwd, rawToken);
```

该反例把明文口令与令牌直接打印进日志，造成严重凭据二次泄露。
