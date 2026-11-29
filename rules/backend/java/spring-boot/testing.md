# Spring Boot 测试规则

## 适用范围

适用于 `@WebMvcTest` 切片、Testcontainers 集成测试与测试事务隔离；通用原则见 Java 测试规则。

## 切片边界与真实方言

- Controller 使用 `@WebMvcTest` 覆盖路由、校验、状态码、错误结构与安全过滤链，不直接调方法跳过 MVC 边界。
- 数据访问与缓存集成测试用 Testcontainers 启动同引擎 PostgreSQL/MySQL/Redis 验证方言 SQL、约束与迁移，不用 H2 替代验证方言特性。
- 外部 HTTP 用 WireMock 或 `MockRestServiceServer` 覆盖超时、`429`/`5xx` 与畸形报文。
- **警惕测试 `@Transactional` 自动回滚掩盖缺陷**：验证唯一约束冲突、乐观锁或 `AFTER_COMMIT` 回调时，必须让业务事务真实提交并在测试后显式清理；减少非必要 `@DirtiesContext` 重建容器。

## 正确示例

```java
@WebMvcTest(OrderController.class)
@Import(SecurityConfig.class)
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean CreateOrderService service;

    @Test @WithMockUser(authorities = "order:create")
    void blankCodeReturns400() throws Exception {
        mvc.perform(post("/api/v1/orders").with(csrf())
                .contentType(APPLICATION_JSON).content("{\"productCode\":\"\"}"))
            .andExpect(status().isBadRequest());
    }
}
```

## 反例

```java
@SpringBootTest class AppTests { @Test void contextLoads() {} }
```

该反例仅空启动重型容器而无任何协议、权限或契约行为断言。
