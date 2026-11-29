# Spring Security Web 防护规则

## 适用范围

适用于 Spring Security 6.x 的 CSRF 边界、CORS 精确源控制、安全响应头与防开放重定向。

## CSRF、CORS 与浏览器防护

- **按凭据自动携带性决定 CSRF**：使用 Session/认证 Cookie 的 Web 与 SPA 必须开启 CSRF（Spring Security 6 用 `CookieCsrfTokenRepository.withHttpOnlyFalse()` 配 `new SpaCsrfTokenRequestHandler()`）；仅纯无状态 `Bearer` 且零 Cookie 的 `STATELESS` 链可关闭 CSRF。
- CORS 精确声明 Origin 白名单、Method 与 Header；`allowCredentials(true)` 时严禁用 `*` 或反射任意 `Origin`。
- 保留默认安全头（`nosniff`、`HSTS`、帧限制）并配置 `CSP`；回跳 URL 仅允许站内单 `/` 相对路径或域名白名单。

## 正确示例

```java
http.csrf(c -> c.csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
        .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler()))
    .cors(c -> c.configurationSource(req -> {
        var cfg = new CorsConfiguration();
        cfg.setAllowedOrigins(List.of("https://app.example.com"));
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
        cfg.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN"));
        cfg.setAllowCredentials(true);
        return cfg;
    }));
```

## 反例

```java
http.csrf(AbstractHttpConfigurer::disable)
    .cors(c -> c.configurationSource(r -> new CorsConfiguration().applyPermitDefaultValues()));
```

该反例在 Cookie 应用上盲目关闭 CSRF 并放宽跨源策略，易遭跨站请求伪造攻击。
