# MyBatis 数据访问规则

## 适用范围

适用于 Mapper 接口签名、XML 映射、`TypeHandler` 与写操作返回契约。

## Mapper 契约与结果映射

- 方法名表达动作与过滤条件（如 `findSummaryById`），禁止 `queryData`、`selectByMap` 等模糊命名；多参数方法必须全部标注 `@Param` 或传入不可变查询对象。
- 严禁生产使用 `SELECT *` 或 `resultType="map"`；只查必需列，聚合读视图直接映射只读 DTO/`record`。
- XML `namespace`、`id`、参数及返回类型与接口严格一致；一对多 `<collection>` 禁止直接叠加物理 `LIMIT`（关联行膨胀会截断主表分页），应先分页查主表 ID 再按 `IN` 批量查子项。
- `TypeHandler` 保持无状态纯转换并处理 `null`，严禁在内部查库或调远程服务。
- 写方法返回受影响行数 `int`，由上层校验是否命中预期行数。

## 正确示例

```java
Optional<OrderSummary> findSummaryById(@Param("tenantId") Long tenantId, @Param("id") Long id);
```

```xml
<select id="findSummaryById" resultType="com.example.order.OrderSummary">
  SELECT id, order_no, status, pay_amount FROM t_order WHERE tenant_id = #{tenantId} AND id = #{id}
</select>
```

## 反例

```xml
<select id="queryData" resultType="map">SELECT * FROM t_order</select>
```

该反例使用 `SELECT *` 与无类型 `Map` 且无过滤边界，易引发全表拉取与字段静默漂移。
