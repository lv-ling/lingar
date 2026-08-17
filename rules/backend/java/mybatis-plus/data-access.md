# MyBatis-Plus 规则

- 简单 CRUD 使用 BaseMapper/Service，复杂领域查询保留具名 Mapper 方法。
- Lambda Wrapper 优先于字符串列名；条件拼装集中并验证空值语义。
- 更新必须包含明确条件，批量删除和全表更新设置显式安全门禁。
- 自动填充、逻辑删除和乐观锁策略在全项目保持一致并有集成测试。
