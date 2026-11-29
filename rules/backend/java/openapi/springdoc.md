# Springdoc OpenAPI 集成规则

## 适用范围

适用于 `springdoc-openapi` 注解映射、既有包装兼容、`GroupedOpenApi` 分组与契约校验；通用规范见 `backend.openapi`。

## 注解同步与分组控制

- MVC 注解、Bean Validation（`@NotNull`/`@NotBlank`/`@Size`）与 `@Operation`/`@Schema` 保持单一事实源；查询对象标 `@ParameterObject`，`@AuthenticationPrincipal` 标 `@Parameter(hidden = true)`。
- **尊重既有包装与错误模型**：无论采用 `ResponseEntity<T>` + `ProblemDetail`（RFC 9457）还是存量 `Result<T>`/`R<T>` + `ErrorResponse`，返回签名须保留具体泛型（如 `Result<OrderResponse>`），禁返 `Result<?>`、`ResponseEntity<?>`、`Object`、`Map` 或 `Entity`。
- 用 `GroupedOpenApi` 隔离公开、合作方与内部接口；生产公网默认关闭未鉴权 Swagger UI 与 `/v3/api-docs`，集成测试导出 `/v3/api-docs` 拦截漂移。

## 正确示例

```java
@Bean
GroupedOpenApi publicApi() {
    return GroupedOpenApi.builder().group("public-v1").pathsToMatch("/api/v1/**").build();
}

@Operation(operationId = "createOrder", summary = "创建订单")
@PostMapping("/api/v1/orders")
public ResponseEntity<OrderResponse> create(
        @Valid @RequestBody CreateOrderRequest req,
        @Parameter(hidden = true) @AuthenticationPrincipal UserPrincipal actor) {
    return ResponseEntity.status(HttpStatus.CREATED).body(service.create(req, actor));
}
```

## 反例

```java
@PostMapping("/orders")
public ResponseEntity<?> create(@RequestBody Map<String, Object> body, HttpSession s) { ... }
```

该反例用通配泛型与 `Map` 并暴露 `HttpSession`，生成的 OpenAPI 失去契约约束。
