# Spring Boot Web API 规则

## 适用范围

适用于 Spring MVC REST 端点、请求/响应 DTO、HTTP 语义、分页、文件与幂等。OpenAPI 文档细节由 OpenAPI 模块负责。

## 资源与契约

- URL 表达资源和层级，HTTP method 表达操作；禁止 `/getUser`、`/doDelete` 等 RPC 式路径泛化。
- GET/HEAD 不产生业务写副作用；PUT/DELETE 等幂等语义与实现一致。
- path、query、header 和 body 分别建模；不直接暴露数据库实体、懒加载对象或框架页对象。
- 状态码必须与结果语义一致，不得所有响应均返回 200 再靠 body code 表示失败。
- 响应中的时间、枚举、金额、精度和可空语义必须稳定。

## 分页、幂等与文件

- 列表默认有界，分页上限、稳定排序和翻页标识必须明确；禁止无上限全量返回。
- 可能被重复提交的关键写操作使用服务端幂等键/业务唯一性，UI 防抖不能替代幂等。
- 幂等记录绑定身份、操作与请求摘要，重用同一 key 但 payload 不同必须拒绝。
- 上传限制类型、大小、数量和解压后资源；下载文件名和 Content-Type 不盲信用户输入。

## 正确示例

```java
@PostMapping("/orders")
ResponseEntity<OrderResponse> create(@Valid @RequestBody CreateOrderRequest request,
                                     @RequestHeader("Idempotency-Key") String key) { ... }
```

## 反例

```java
@GetMapping("/deleteOrder") ApiResult delete(Long id) { service.delete(id); return ok(); }
```

该反例用安全方法执行删除，资源建模与 HTTP 语义均不正确。

## 自检清单

- [ ] URL、method、状态码和 DTO 是否表达一致契约？
- [ ] 列表、排序、上传和下载是否有资源上限？
- [ ] 关键写操作是否能抵抗重试与并发重复？
- [ ] 是否避免暴露持久化和框架类型？
