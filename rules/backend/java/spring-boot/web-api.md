# Spring Boot Web API 规则

## 适用范围

适用于 Spring MVC 路由语义、响应包装兼容、有界分页、写幂等与文件上传下载。

## 路由、响应包装与幂等边界

- URL 用名词复数表达资源，HTTP 方法对齐操作语义（`GET` 无写副作用，`PUT`/`DELETE` 幂等），禁止 `/getUser`、`/doDelete` 等 RPC 路径。
- **尊重既有响应包装约定**：新项目推荐直接返回 `ResponseEntity<OrderResponse>` 搭配标准 HTTP 状态码；存量项目若统一使用 `Result<T>` / `R<T>` 包装，须保持全库一致不混用，但 `401`/`403`/`429`/`5xx` 仍须保留真实 HTTP 状态码。
- 列表查询强制限制单页上限与排序字段白名单；关键写接口实施服务端幂等（`Idempotency-Key` 绑定身份与请求摘要，同 Key 篡改载荷拒绝）。
- 上传限制大小、真实文件头与数量；下载清洗 `Content-Disposition` 文件名并防路径穿越（`..`）。

## 正确示例

```java
@PostMapping("/api/v1/orders")
public ResponseEntity<OrderResponse> create(
        @Valid @RequestBody CreateOrderRequest req,
        @RequestHeader("Idempotency-Key") @NotBlank @Size(max = 64) String idemKey,
        @AuthenticationPrincipal UserPrincipal actor) {
    return ResponseEntity.status(HttpStatus.CREATED).body(service.createIdempotent(actor, idemKey, req));
}
```

## 反例

```java
@GetMapping("/deleteOrder")
public OrderEntity delete(Long id) { return service.deleteAndReturnEntity(id); }
```

该反例用安全只读方法 `GET` 执行删除副作用，并直接暴露数据库持久化实体。
