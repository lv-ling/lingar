# Springdoc OpenAPI 集成规则

## 适用范围

适用于 Java 与 Spring Boot 项目基于 `springdoc-openapi` 的注解声明、Bean Validation 契约映射、分组隔离、公开暴露控制与构建期契约校验。跨语言 OpenAPI 端点、Schema 与兼容性治理见 `backend.openapi` 模块。

## 注解与运行时实现一致

- Spring MVC 映射注解（`@GetMapping`/`@PostMapping`/`@PathVariable`/`@RequestParam`/`@RequestBody`）与 `@Operation`、`@Parameter`、`@ApiResponse`、`@Schema` 必须保持单一事实源，禁止注解描述的状态码、参数名或可空性与控制器真实签名矛盾。
- 请求与响应 DTO 字段上的 Jakarta Bean Validation 注解（`@NotNull`、`@NotBlank`、`@Size`、`@Min`、`@Max`、`@Pattern`）应作为 Schema 必填与范围约束的权威输入，避免在 `@Schema` 中手写与校验器不一致的规则。
- 使用 Java `record` 建模不可变请求/响应契约时，确保组件名、示例值与 `@Schema(description = ..., requiredMode = ...)` 语义一致；复杂查询参数对象在 Controller 参数上显式标注 `@ParameterObject`。

## 严禁泄露框架与持久化类型

- 控制器签名及导出 Schema 中严禁直接暴露 JPA/MyBatis 持久化实体、`Map<String, Object>`、`JsonNode` 裸兜底对象、`HttpServletRequest`/`HttpServletResponse` 或未包装的框架内部 `Page`/`Pageable` 结构。
- 泛型响应包装必须保留具体类型参数（如 `ResponseEntity<OrderResponse>`），禁止返回 `ResponseEntity<?>` 或裸 `Object` 导致生成的 OpenAPI 丢失响应 Schema。
- 鉴权上下文参数（如 `@AuthenticationPrincipal`、内部注入的操作人上下文）必须使用 `@Parameter(hidden = true)` 或全局参数忽略配置排除，防止被误生成为客户端必填查询参数。

## 分组治理、安全暴露与契约测试

- 按受众边界使用 `GroupedOpenApi` 拆分公开 API、合作伙伴 API 与内部运维接口，并为安全端点统一关联 `@SecurityRequirement` 与 `SecurityScheme`。
- 生产环境公网入口默认关闭未鉴权的 Swagger UI 与原始 `/v3/api-docs` 暴露；确需开放开发者门户时，必须通过独立构建产物或受访问控制保护的网关发布。
- 集成测试通过 `MockMvc` 或上下文测试导出 `/v3/api-docs`，校验生成的 OpenAPI 文档合法且与仓库基线契约无未审批漂移。

## 正确示例

```java
@Tag(name = "Orders", description = "订单生命周期接口")
@RestController
@RequestMapping("/api/v1/orders")
public class OrderController {
    @Operation(operationId = "createOrder", summary = "创建订单")
    @ApiResponse(responseCode = "201", description = "创建成功")
    @ApiResponse(responseCode = "400", description = "参数校验失败",
        content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping
    public ResponseEntity<OrderResponse> create(
            @Valid @RequestBody CreateOrderRequest request,
            @Parameter(hidden = true) @AuthenticationPrincipal UserPrincipal actor) { ... }
}
```

## 反例

```java
@PostMapping("/orders")
public ResponseEntity<?> create(@RequestBody Map<String, Object> body, HttpSession session) { ... }
```

该反例使用无类型 `Map` 与通配 `ResponseEntity<?>`，并暴露服务端 `HttpSession`，导致生成的 OpenAPI 完全失去契约约束力。

## 自检清单

- [ ] Spring MVC 签名、Bean Validation 注解与 `@Operation`/`@Schema` 描述是否完全一致？
- [ ] 是否排除了持久化实体、裸 `Object`/`Map`、框架分页实现及隐藏鉴权参数的契约泄露？
- [ ] 公开与内部接口是否通过 `GroupedOpenApi` 分组，且生产环境受控关闭未授权 Swagger UI？
- [ ] 是否有自动化测试导出 `/v3/api-docs` 并执行契约校验与漂移检查？
