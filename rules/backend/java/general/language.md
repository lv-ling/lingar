# Java 语言与类型规则

## 适用范围

适用于 Java 主代码和测试代码中的命名、类型、空值、值对象、集合、时间、数值和资源管理。项目已声明且一致的 Java 基线和格式化规则优先。

## 命名与可读性

- 包名全小写，类型使用 PascalCase，方法与变量使用 camelCase，常量使用 SCREAMING_SNAKE_CASE。
- 名称必须表达业务含义和单一职责；禁止 `data`、`info`、`obj`、`temp`、`handle` 等无语境命名。
- 布尔值使用 `is`、`has`、`can`、`should` 等可判断命名；集合使用复数名或明确集合语义。
- 方法参数过多、布尔参数改变行为或返回值含义不明时，必须引入具名参数对象、枚举或不同方法。

## 类型与值语义

- 优先使用不可变值对象表达金额、时间区间、识别符和状态；构造时校验不变式。
- 金额使用带币种和明确舍入规则的模型；禁止用 `double` 表示需要精确计算的金额。
- 数据库 ID、外部 ID 和业务编号不得因底层类型相同而随意混用。
- `equals`、`hashCode` 和排序规则必须使用稳定字段，不得依赖可变集合、延迟加载状态或随机值。

## 空值、集合与流

- 返回空集合而非 `null`；`Optional` 只用于表达“可能不存在”的返回值，不作为实体字段、通用参数或序列化契约。
- 对外边界使用注解、类型或文档统一声明 nullable 语义，不得让 `null` 同时代表未找到、失败和未加载。
- 返回集合时明确所有权；不得向调用者暴露可修改的内部集合。
- Stream 管道必须无隐藏副作用且保持可读；复杂分支、早退出或异常语义使用普通控制流。

## 时间与资源

- 使用 `java.time` 并区分时间点、本地日期和时长；存储、传输及截止时间必须明确时区。
- 当前时间通过可替换的 `Clock` 或等价边界获取，不得把系统时间散落在领域逻辑中。
- `AutoCloseable` 资源使用 try-with-resources；关闭失败不得覆盖原始业务异常。

## 正确示例

```java
public record Money(BigDecimal amount, Currency currency) {
    public Money {
        Objects.requireNonNull(amount, "amount");
        Objects.requireNonNull(currency, "currency");
        if (amount.signum() < 0) throw new IllegalArgumentException("amount must be non-negative");
    }
}
```

## 反例

```java
Map getData(String id, boolean flag) {
    return missing(id) ? null : mutableCache;
}
```

该反例使用原始类型、模糊命名和布尔开关，并泄露可变内部集合且让 `null` 语义不明。

## 自检清单

- [ ] 命名是否表达业务含义和单一职责？
- [ ] 空值、集合所有权和返回值语义是否明确？
- [ ] 金额、时间、ID 和状态是否使用合适类型？
- [ ] 资源、流和值对象是否避免隐藏副作用？
