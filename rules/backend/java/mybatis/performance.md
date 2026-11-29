# MyBatis 查询性能规则

## 适用范围

适用于分页、批量写入、N+1 治理、流式读取与真实方言执行计划验证。

## 分页、批量与执行计划

- 列表查询设单页上限与确定性排序（含唯一键兜底）；深分页改用 Keyset 游标（`WHERE id < #{lastId} ORDER BY id DESC LIMIT #{size}`），避免大 `OFFSET` 扫描。
- 复杂联表的 `COUNT` 与明细查询分离评估，不在大表无脑执行昂贵联表 `COUNT(*)`。
- 严禁循环内逐条调 Mapper（N+1）；改用有界批次 `IN` 预取后在内存归组。
- 批量写入使用 `MybatisBatch` 分批（`500~1000` 条）提交，并开启驱动批量重写参数（**MySQL `rewriteBatchedStatements=true` / PostgreSQL `reWriteBatchedInserts=true`**）。
- `Cursor<T>` 流式读取必须在受控事务与 `try-with-resources` 内消费关闭，禁止向上返回裸游标。
- 慢 SQL 与核心查询须在目标数据库及近似生产数据分布下通过 `EXPLAIN ANALYZE` 验证索引与锁范围。

## 正确示例

```sql
SELECT id, order_no, status FROM t_order
WHERE tenant_id = ? AND id < ? ORDER BY id DESC LIMIT 50;
```

## 反例

```java
orders.forEach(o -> o.setItems(itemMapper.selectByOrderId(o.getId())));
```

该反例在循环中触发 N+1 单条查询，随列表规模线性放大数据库往返开销。
