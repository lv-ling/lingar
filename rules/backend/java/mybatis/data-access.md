# MyBatis 规则

- Mapper 方法与 SQL 语义一致，复杂查询使用明确 DTO，不返回含无关字段的实体。
- 参数始终使用绑定变量，禁止 `${}` 拼接不可信输入；动态 SQL 覆盖空集合边界。
- XML namespace、statement id 与接口一致，分页、批量和 N+1 行为必须测试。
- 事务边界位于 Service，Mapper 不自行提交或吞掉数据库异常。
