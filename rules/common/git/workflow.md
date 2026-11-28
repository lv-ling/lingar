# Git 提交与协作工作流规则

## 适用范围

适用于仓库分支管理、原子提交、Conventional Commits 提交说明、锁文件同步与代码评审变更卫生。项目已有明确 CI 门禁或发布分支策略时优先遵循仓库既有约定。

## 原子变更与工作区卫生

- 每次提交只表达一个完整、可独立审查和可安全回滚的逻辑意图；禁止将大规模重命名/格式化、依赖升级与业务行为修改混入同一提交。
- 提交前必须确认变更处于可编译、类型检查通过且相关测试通过的状态，不在主干或共享分支留下半完成代码。
- 严禁提交构建产物、临时备份、编辑器个人配置、本机环境文件（如 `.env.local`）、调试日志或未授权的大体积二进制产物；新增生成目录时同步更新 `.gitignore`。
- 修改存量代码时保持最小差异面，不顺带重排无关段落或无理由改写文件换行符与编码。

## Conventional Commits 规范

- 提交标题遵循 `<type>(<optional-scope>): <summary>` 格式，常用类型包括 `feat`、`fix`、`refactor`、`perf`、`test`、`docs`、`build`、`ci`、`chore`。
- `summary` 简明表达“为什么改/改了什么业务语义”，不写 `update code`、`fix bug`、`wip` 等无信息量描述。
- 含破坏性契约、配置或行为变更时，必须在标题使用 `!` 或在正文 footer 显式声明 `BREAKING CHANGE:`，说明影响范围与迁移方式。

## 分支、PR 与锁文件一致性

- 功能与修复在短生命周期主题分支开发，分支名体现变更类型与模块意图（如 `feat/order-idempotency`、`fix/auth-token-refresh`）。
- 禁止对 `main`/`master` 等受保护共享分支执行 `git push --force` 或改写已发布公共历史；个人分支整理历史使用 `--force-with-lease`。
- 修改 `package.json`、`pom.xml`、`build.gradle(.kts)`、`go.mod`、`pyproject.toml` 等依赖声明时，必须在同一提交内同步更新对应锁文件（如 `package-lock.json`、`pnpm-lock.yaml`），禁止手改锁文件局部哈希或跳过锁文件提交。
- PR 描述应包含变更动机、关键权衡、验证结果（构建与测试命令）及风险回滚说明。

## 正确示例

```text
feat(auth): enforce single-flight refresh on 401 token expiry

Prevent concurrent expired requests from triggering duplicate refresh calls
and clear session state deterministically when refresh token is rejected.
```

## 反例

```text
git add .
git commit -m "fix stuff"
git push --force origin main
```

该反例将未审查的工作区杂项一并暂存，提交信息无法定位意图，并强推覆盖受保护主干历史。

## 自检清单

- [ ] 本次提交是否保持单一逻辑意图且不包含无关格式化或临时文件？
- [ ] 提交消息是否符合 Conventional Commits 并清晰说明原因与破坏性影响？
- [ ] 依赖声明变更是否在同一提交内保持锁文件严格一致？
- [ ] 提交前是否完成了类型检查、Lint 与关联测试验证，且未违规改写共享分支历史？
