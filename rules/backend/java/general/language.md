# Java 基础规则

- 包名全小写，类型使用 PascalCase，方法与变量使用 camelCase，常量使用 SCREAMING_SNAKE_CASE。
- 对外边界校验输入；异常保留 cause 并转换为稳定领域错误，不返回 null 表示多种状态。
- 集合返回空集合而非 null，时间使用 `java.time`，资源使用 try-with-resources。
- 单元测试命名表达行为，覆盖成功、边界与失败路径。
