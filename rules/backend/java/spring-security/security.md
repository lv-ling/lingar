# Spring Security 基础规则

## 适用范围

适用于 SecurityFilterChain、公开端点、认证/授权边界、过滤器顺序和安全默认值。

## 默认拒绝与配置

- 默认所有端点需要认证/授权，公开端点按 method + path 显式列出，不使用宽泛包通配符。
- 健康、文档、静态资源和运维端点分别评估暴露面，不因“非业务 API”默认公开。
- 使用明确的组件化过滤链配置，过滤器顺序、匹配范围和异常映射必须有集成测试。
- 存在多条 SecurityFilterChain 时，每条的 matcher、顺序、认证方式和 fallback 必须互斥可解释，未匹配请求仍默认拒绝。
- 不绕过框架统一安全上下文自行从 header 构造用户；异步与定时任务使用明确的系统身份和最小权限。
- 自定义过滤器只执行协议级安全责任，不承载业务查询、远程调用或完整授权模型。
- 认证成功不等于对所有资源有权；对象级、租户级决策必须在业务边界再校验。
- 禁止在生产绕过全局安全、用硬编码用户或在错误时默认放行。
- 安全调试日志和测试后门只能在受控非生产环境启用，并有构建/部署门禁防止进入生产。

## 正确示例

```java
http.authorizeHttpRequests(auth -> auth
    .requestMatchers(GET, "/health/live").permitAll()
    .anyRequest().authenticated());
```

## 反例

```java
http.authorizeHttpRequests(auth -> auth.requestMatchers("/**").permitAll());
```

该反例将所有端点包括新增端点默认公开，破坏默认拒绝原则。

## 自检清单

- [ ] 未匹配和新增端点是否默认拒绝？
- [ ] 公开端点是否按 method/path 最小化列出？
- [ ] 过滤链顺序、异常和多链匹配是否有集成测试？
- [ ] 认证与资源/租户授权是否分离？
