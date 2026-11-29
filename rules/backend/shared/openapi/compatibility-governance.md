# OpenAPI 兼容性与治理规则

## 适用范围

适用于契约唯一事实源、兼容性门禁、废弃下线与客户端 SDK 生成。

## 事实源与变更门禁

- 明确选择代码或 OpenAPI 文件为唯一事实源，另一方由流水线可重现生成并校验，禁止手工双写。
- CI 自动执行 Schema 校验、规范 lint、漂移检查及相对生产基线的 `semantic diff`，未审批破坏性变更直接阻断。
- 删除或改名路径/方法/参数/响应字段/状态码/枚举、收紧输入校验、可选改必填或改变默认值均属破坏性变更，须通过显式版本迁移发布。
- 新增响应字段或枚举值前须评估消费端未知字段/未知枚举容错策略。
- 废弃契约标记 `deprecated: true`，声明替代方案与 `Sunset` 时间表，凭零调用监控下线；SDK 生成目录禁止手工修改。

## 正确示例

```sh
redocly lint openapi.yaml
oasdiff breaking openapi-baseline.yaml openapi.yaml --fail-on ERR # 执行 semantic diff
```

## 反例

```sh
cp build/generated-openapi.yaml openapi.yaml && git commit -am "update spec"
```

该反例未经兼容性比对直接覆盖契约基线，会将破坏性字段变更静默推向消费方。
