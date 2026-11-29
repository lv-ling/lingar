# Spring Security 认证与会话规则

## 适用范围

适用于密码自适应哈希、高熵会话管理、JWT/OAuth2 令牌验签与刷新吊销。

## 凭据、会话与令牌安全

- 密码统一使用 `PasswordEncoderFactories.createDelegatingPasswordEncoder()`（BCrypt/Argon2 独立随机盐），严禁快哈希、可逆加密或明文存储；登录与找回路径须限流并统一模糊提示防枚举。
- 有状态会话使用高熵 Session ID，登录及提权时切换会话 ID 防会话固定（`changeSessionId()`），设置空闲与绝对过期，Cookie 强制 `HttpOnly`、`Secure` 与 `SameSite`。
- JWT 资源服务必须经受控 JWKS 校验签名算法、`iss`、`aud` 与有效期，严禁仅解码 Payload 即采信身份。
- Access Token 保持短时效；Refresh Token 实施轮换与重用检测，登出、改密或封禁时立即吊销。

## 正确示例

```java
@Bean
JwtDecoder jwtDecoder(@Value("${security.jwt.jwks-uri}") String jwksUri) {
    NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwksUri).build();
    var withIssuer = JwtValidators.createDefaultWithIssuer("https://auth.example.com");
    var withAud = new JwtClaimValidator<List<String>>(JwtClaimNames.AUD, a -> a != null && a.contains("order-api"));
    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(withIssuer, withAud));
    return decoder;
}
```

## 反例

```java
if (JWT.decode(rawToken).getSubject() != null) authenticateAsAdmin();
```

该反例未校验 JWT 签名、签发方、受众与过期时间，攻击者可伪造任意管理员令牌。
