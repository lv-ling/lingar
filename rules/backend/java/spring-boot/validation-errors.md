# Spring Boot 校验与错误响应规则

## 适用范围

适用于请求输入分层校验、`@RestControllerAdvice` 异常映射与错误响应契约。

## 分层校验与错误契约一致性

- Controller 用 `@Valid`/`@Validated` 校验必填、`@NotBlank`、长度、数值范围与集合大小上限（`@Size(max = ...)`）；状态流转与跨字段业务不变式在 Service/领域层校验并由数据库约束兜底。
- **尊重项目既有错误契约**：新项目推荐采用 `ProblemDetail`（RFC 9457，扩展稳定业务 `code` 与 `requestId`）；存量项目若已统一采用 `ErrorResponse` 或 `Result<T>` 错误结构，必须严格沿用，**严禁同服务混用两套错误格式**。
- `@RestControllerAdvice` 统一映射稳定业务错误码、HTTP 状态码、字段错误明细与 `requestId`，严禁向客户端暴露堆栈、SQL、表名或内部类名；未知 `Exception` 统一返回安全 `500` 报文。

## 正确示例

```java
@RestControllerAdvice
public class GlobalErrorHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail onInvalid(MethodArgumentNotValidException ex, HttpServletRequest req) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "参数校验失败");
        pd.setProperty("code", "VALIDATION_FAILED");
        pd.setProperty("requestId", req.getHeader("X-Request-Id"));
        return pd;
    }
}
```

## 反例

```java
@ExceptionHandler(Exception.class)
public Map<String, Object> onErr(Exception ex) { return Map.of("code", 500, "msg", ex.toString()); }
```

该反例直接向外部泄露内部异常类名与潜在 SQL 细节，且无稳定业务错误码。
