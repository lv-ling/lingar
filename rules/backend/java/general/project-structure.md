# Java 项目结构与模块规则

## 适用范围

适用于包分层、多模块依赖方向与模型隔离；存量仓库优先遵循既有结构，不在业务需求中顺带重排无关目录。

## 分层风格与依赖边界

- **尊重既有架构约定**：标准 CRUD 服务可采用 `controller -> service -> mapper` 三层结构，复杂领域可采用 `{api,application,domain,infrastructure}` 分层；同一服务内保持统一、单向无环。
- Controller 仅管协议转换，Service 编排用例与事务，Mapper/Repository 负责持久化；业务逻辑严禁反向依赖 Controller、Servlet API 或外部传输 DTO。
- 持久化 `Entity`、公开 `DTO` 与领域对象职责分离，禁止将数据库表实体直接暴露为接口契约。
- `common`/`util` 仅放零业务语义的纯工具，禁止堆放跨领域业务逻辑；多模块禁止循环依赖，生成代码独立目录且禁止手改。

## 正确示例

```text
# 方案 A（标准三层）：com.example.order/{controller,service,mapper,model/{dto,entity}}
# 方案 B（领域分层）：com.example.order/{api,application,domain,infrastructure}
```

## 反例

```text
controller.dto.OrderReq <- mapper.OrderMapper <- util.OrderBizHelper <- service.OrderService
```

该反例使持久层反向依赖传输 DTO，并将核心业务塞入静态工具类形成循环耦合。
