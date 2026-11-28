# Java 语言与类型规则

## 适用范围

适用于 Java 17/21+ 主代码和测试代码中的命名、现代类型建模（`record`、`sealed`、模式匹配、文本块）、空值、值对象、集合、时间与资源管理。项目已声明且一致的 JDK 版本基线与格式化规则优先。

## 命名与可读性

- 包名全小写，类型使用 PascalCase，方法与变量使用 camelCase，常量使用 SCREAMING_SNAKE_CASE。
- 名称必须表达业务含义和单一职责；禁止 `data`、`info`、`obj`、`temp`、`handle` 等无语境命名。
- 布尔值使用 `is`、`has`、`can`、`should` 等可判断命名；方法参数过多或布尔开关改变行为时，拆分为明确语义方法或引入不可变参数对象。

## Java 17/21 现代类型与值语义

- 不可变 DTO、命令（Command）、查询参数（Query）、领域事件和值载体优先使用 `record` 建模；在紧凑构造器（compact constructor）中集中校验不变式，并对集合组件执行防御性拷贝（如 `List.copyOf`）。
- 有限且封闭的领域状态、命令结果或协议分支优先使用 `sealed interface` 配合 `record` 子类型，并在消费端通过穷尽式 `switch` 模式匹配处理，避免默认 `default` 分支静默吞掉新增子类型。
- 多行静态 SQL、JSON 测试夹具或协议模板使用文本块（`"""..."""`）提升可读性，但严禁通过字符串拼接或 `formatted` 将不可信外部输入直接拼入 SQL/命令。
- 金额必须使用带币种与明确舍入模式（`RoundingMode`）的 `BigDecimal` 值对象，严禁用 `float`/`double` 表达金额；不同业务含义的 ID（如订单 ID、用户 ID、外部单号）避免裸基本类型混传。
- 自定义实体或可变对象的 `equals`/`hashCode` 仅基于稳定业务标识或不可变值，不依赖可变集合或延迟加载字段。

## 空值、集合与流

- 集合与数组返回值一律返回空集合（如 `List.of()`）而非 `null`；`Optional` 仅作为表达“结果可能缺失”的返回值，禁止用作实体字段、方法入参或 JSON 序列化属性。
- 向外暴露集合时明确不可变边界，不得泄露内部可变集合引用。
- Stream 管道保持无隐藏副作用与清晰可读性；涉及受检异常、复杂分支、早退出或调试困难时优先使用直观循环。

## 时间与资源管理

- 统一使用 `java.time`（`Instant`、`ZonedDateTime`、`LocalDate`、`Duration`），跨系统传输与存储明确时区语义；业务当前时间通过可注入 `Clock` 获取以便确定性测试。
- 所有 `AutoCloseable` 资源（流、连接、游标、作用域客户端）必须使用 `try-with-resources` 自动释放，确保关闭异常不掩盖主业务异常。

## 正确示例

```java
public sealed interface PaymentDecision permits PaymentDecision.Approved, PaymentDecision.Rejected {
    record Approved(String transactionId, BigDecimal settledAmount, Currency currency) implements PaymentDecision {
        public Approved {
            Objects.requireNonNull(transactionId, "transactionId");
            Objects.requireNonNull(settledAmount, "settledAmount");
            Objects.requireNonNull(currency, "currency");
            if (settledAmount.signum() <= 0) throw new IllegalArgumentException("settledAmount must be positive");
        }
    }
    record Rejected(String reasonCode) implements PaymentDecision {}
}

public String summarize(PaymentDecision decision) {
    return switch (decision) {
        case PaymentDecision.Approved a -> "APPROVED:" + a.transactionId();
        case PaymentDecision.Rejected r -> "REJECTED:" + r.reasonCode();
    };
}
```

## 反例

```java
Map getData(String id, boolean flag) {
    return missing(id) ? null : mutableCache;
}
```

该反例使用原始类型、模糊命名和布尔开关，泄露内部可变集合并让 `null` 同时混杂未找到与空结果。

## 自检清单

- [ ] 不可变载体与封闭业务分支是否合理运用了 `record`、`sealed interface` 与穷尽 `switch`？
- [ ] 金额精度、时区时间（`java.time` + `Clock`）和异构业务 ID 是否类型安全？
- [ ] 返回值是否杜绝 `null` 集合、误用 `Optional` 入参及内部可变集合泄露？
- [ ] `AutoCloseable` 资源与文本块是否保持安全边界且无拼接注入风险？
