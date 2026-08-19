# MyBatis 数据访问规则

## 适用范围

适用于 Mapper 接口、XML namespace、结果映射、参数对象和持久化边界。

## Mapper 契约

- Mapper 方法名表达 select/insert/update/delete 语义和条件，不用 `queryData`、`execute` 等模糊名称。
- 多参数方法使用具名参数或查询对象，不依赖编译器保留的隐式参数名。
- 查询只返回用例需要的字段；复杂读模型使用明确 DTO，不复用含无关列的写实体。
- XML namespace、statement id、参数与返回类型必须与接口一致，重构时由测试防止静默失配。
- 显式列名和结果映射，避免 `SELECT *` 及依赖数据库返回顺序。
- 一对多映射必须验证去重、空子集和分页语义，不让联表行数放大破坏根对象分页。
- TypeHandler 只用于稳定、可双向转换的值类型，必须覆盖 null、无效存量值与方言差异；不在 handler 中执行业务查询。
- 写 Mapper 的返回值统一为受影响行数或明确生成键，上层必须检查关键操作的影响行数是否符合预期。
- Mapper 不提交事务、吞掉 SQL 异常或返回假成功，事务与错误转换位于上层边界。

## 正确示例

```java
Optional<OrderSummary> findSummaryById(@Param("orderId") OrderId orderId);
```

## 反例

```xml
<select id="queryData" resultType="map">SELECT * FROM orders</select>
```

该反例没有查询条件、类型契约和列边界，容易产生全表读取与静默字段漂移。

## 自检清单

- [ ] Mapper 名称、参数和返回类型是否表达完整契约？
- [ ] 查询是否只返回需要的显式列？
- [ ] XML 与接口是否一致并有集成测试？
- [ ] 映射是否正确处理空值、一对多和分页？
