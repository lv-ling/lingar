# Git 提交与协作工作流规则

## 适用范围

适用于跨技术栈仓库的原子提交、提交信息规范、分支卫生与依赖锁文件同步；仓库已有明确提交模板或 CI 门禁时优先沿用既有约定。

## 提交、分支与锁文件约定

- **原子变更与最小差异**：每次提交只承载单一、可独立审查与回滚的逻辑意图，禁止将大范围格式化/重命名、依赖升级与业务修改混入同一提交；严禁提交构建产物、`.env.local`、临时文件或个人编辑器配置。
- **按影响范围验证**：提交前针对受影响模块执行必要的类型检查、Lint 与关联测试（纯文档或注释变更无需强制执行全量重型构建），不在共享分支留下破坏性半成品。
- **提交信息风格继承**：优先遵循仓库既有提交历史约定；无既有规范时回退采用 Conventional Commits（`<type>(<optional-scope>): <summary>`），聚焦变更动机与业务语义，含破坏性变更时显式标注 `!` 或 `BREAKING CHANGE:`。
- **分支保护与锁文件一致**：禁止对 `main`/`master` 等共享受保护分支执行 `--force` 推送（个人分支整理历史使用 `--force-with-lease`）；修改 `package.json`、`pom.xml`、`build.gradle(.kts)`、`go.mod`、`pyproject.toml` 等依赖声明时必须在同一提交内同步对应锁文件，禁止手改锁文件哈希。

## 正确示例

```text
feat(auth): enforce single-flight refresh on 401 token expiry
```

## 反例

```text
git add . && git commit -m "fix stuff" && git push --force origin main
```

该反例混入未审查工作区杂项、提交说明缺乏业务语义，并强推覆盖受保护主干历史。
