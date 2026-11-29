# MyBatis 动态 SQL 安全规则

## 适用范围

适用于 `#{}`/`${}` 绑定、`<where>`/`<set>`/`<foreach>` 动态标签与防全表误操作校验。

## 参数绑定与空条件防护

- 所有数据值一律用 `#{}` 预编译绑定，严禁用 `${}` 拼接用户输入或上游透传值。
- 仅在语法不支持占位符的标识符位置（动态排序列、`ASC`/`DESC`）可用 `${}`，且必须先由服务端硬编码枚举/白名单映射产生。
- 统一用 `<where>`、`<set>`、`<trim>` 处理连接词与逗号，禁止手写 `WHERE 1=1`。
- 执行动态查询或更新/删除前必须强制校验核心过滤条件非空，严禁因可选入参全为 `null` 退化为全表扫描或全表误写。
- `<foreach>` 构造 `IN` 前必须判空短路，并限制单批上限（建议 `<= 500`，超限分批）。

## 正确示例

```xml
<select id="listByIds" resultType="com.example.order.OrderRow">
  SELECT id, status FROM t_order
  <where>
    tenant_id = #{tenantId}
    AND id IN <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
    <if test="status != null">AND status = #{status}</if>
  </where>
  ORDER BY ${safeSortCol} ${safeSortDir}
</select>
```

## 反例

```xml
<update id="close">
  UPDATE t_order SET status = 'CLOSED'
  <where><if test="no != null">order_no = '${no}'</if></where>
</update>
```

该反例既因 `'${no}'` 存在 SQL 注入，又在 `no == null` 时退化为无 `WHERE` 全表更新。
