# Java 语言与类型规则

## 适用范围

适用于 Java 17/21+ 命名、现代类型建模、空值、金额、时间与资源管理。

## 命名与现代类型语义

- 类用 PascalCase，方法/变量用 camelCase，常量用 SCREAMING_SNAKE_CASE，禁用 `data`、`obj`、`flag` 等含糊名。
- **POJO / Entity / DTO / `record` 布尔字段严禁带 `is` 前缀**（用 `Boolean deleted`、`boolean active`，禁用 `isDeleted`、`isActive`），防 Jackson/Lombok/MyBatis 映射错位；`is`/`has`/`can`/`should` 仅用于方法与局部变量。
- 不可变载体优先用 `record`（Java 17+），紧凑构造器校验不变式并用 `List.copyOf` 拷贝集合。
- 封闭分支用 `sealed interface`（Java 17+）配 `record`：**Java 21+** 用穷尽 `switch` 类型模式匹配（JEP 441）/记录模式（JEP 440）且不写 `default`；**Java 17** 不开 preview，改在 `sealed interface` 上定义多态方法或用 `if (x instanceof Sub s)`。
- 金额用 `BigDecimal` 绑币种与 `RoundingMode`，禁用 `float`/`double`；复杂领域推荐强类型 ID（`OrderId`），标准 CRUD 服务一致时可用 `Long`/`String`。
- 集合返回 `List.of()` 禁返 `null`；`Optional` 仅作返回值；时间用 `java.time` + 注入 `Clock`；`AutoCloseable` 用 `try-with-resources`；文本块（`"""`）禁拼外部输入组 SQL。

## 正确示例

```java
public sealed interface PayResult permits PayResult.Paid, PayResult.Rejected {
    record Paid(String txId, BigDecimal amount, boolean settled) implements PayResult {}
    record Rejected(String code) implements PayResult {}
}

// Java 21+（Java 17 请在 PayResult 上定义多态方法）
String format(PayResult r) {
    return switch (r) {
        case PayResult.Paid p -> "OK:" + p.txId();
        case PayResult.Rejected e -> "ERR:" + e.code();
    };
}
```

## 反例

```java
public class OrderDto { Boolean isDeleted; double amount; }
```

该反例用 `isDeleted` 触发序列化/ORM 属性歧义，并用浮点数存金额导致精度丢失。
