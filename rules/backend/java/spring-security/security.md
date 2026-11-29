# Spring Security 基础规则

## 适用范围

适用于 Spring Security 6.x 的 `SecurityFilterChain` 装配、默认拒绝、多链顺序与方法安全启用。

## 默认拒绝与过滤链配置

- 采用 Spring Security 6.x `SecurityFilterChain` Bean 与 Lambda DSL；方法安全用 `@EnableMethodSecurity`（禁用已移除的 `@EnableGlobalMethodSecurity`）。
- 坚持**默认拒绝**：`authorizeHttpRequests` 末尾以 `.anyRequest().authenticated()` 收口；公开端点按精确 `HttpMethod` + 路径 `.permitAll()`，严禁对 API 用 `WebSecurityCustomizer.ignoring()` 或 `/**` 放行。
- 多条 `SecurityFilterChain` 须配 `@Order` 与精确 `securityMatcher(...)` 互斥匹配；严禁直接采信无网关签名/mTLS 的明文身份头。

## 正确示例

```java
@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    @Bean
    SecurityFilterChain apiChain(HttpSecurity http) throws Exception {
        return http
            .authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.GET, "/actuator/health/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/auth/login").permitAll()
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
            .build();
    }
}
```

## 反例

```java
@EnableGlobalMethodSecurity(prePostEnabled = true)
@Bean SecurityFilterChain open(HttpSecurity http) throws Exception {
    return http.authorizeHttpRequests(a -> a.requestMatchers("/**").permitAll()).build();
}
```

该反例使用废弃注解并将全部现有及新增接口默认公开。
