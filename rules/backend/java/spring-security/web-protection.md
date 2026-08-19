# Spring Security Web 防护规则

## 适用范围

适用于 CSRF、CORS、Cookie、安全响应头、重定向、请求缓存和浏览器/非浏览器客户端。

## CSRF、CORS 与 Cookie

- 先根据凭据是否由浏览器自动携带建立 CSRF 威胁模型，不以“REST API”为由直接全局关闭。
- 需 CSRF 防护的状态更改请求使用安全随机且与会话绑定的 token，测试正常、缺失、无效和登出路径。
- CORS 使用精确的 origin、method、header、凭据和预检缓存策略；携带凭据时禁止宽泛 origin。
- CORS 只是浏览器跨源读取策略，不替代认证、授权、CSRF 或服务端请求来源验证。
- Cookie 范围最小，且 HttpOnly、Secure、SameSite、Path、Domain 和过期与客户端模式一致。

## 浏览器安全

- 保持框架安全响应头默认值，根据页面能力设置 CSP、frame 限制、content type 保护和传输安全。
- 重定向、登录后回跳和请求缓存 URL 必须使用本地路径或允许列表，防止开放重定向。
- 错误响应不返回认证失败的过度细节，也不把用户输入当作 HTML 渲染。

## 正确示例

```text
credentialed SPA: exact origins + CSRF token + secure session cookie + server-side authorization
```

## 反例

```java
http.csrf(csrf -> csrf.disable()).cors(cors -> allowOrigins("*"));
```

该反例在没有威胁模型的情况下关闭 CSRF 并宽泛允许跨源访问。

## 自检清单

- [ ] CSRF 是否根据凭据传递模式决定并覆盖状态更改？
- [ ] CORS 是否精确限制 origin/method/header/credentials？
- [ ] Cookie 与安全头是否最小化且符合客户端模式？
- [ ] 重定向、回跳和错误渲染是否防止外部输入注入？
