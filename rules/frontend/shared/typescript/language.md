# TypeScript 语言规则

## 适用范围

适用于前端组件（Vue SFC / JSX / TSX）、状态与服务层、构建脚本及测试代码的类型建模、信任边界校验、异步错误处理与模块依赖管理。

## 编译配置与分级边界校验

- 新项目必须开启 `strict`（已内置 `useUnknownInCatchVariables` 等核心严格检查）；推荐启用 `noUncheckedIndexedAccess`，`exactOptionalPropertyTypes` 在第三方 `.d.ts` 类型兼容时按需启用。
- 禁止无说明地使用 `any`、双重断言（`as unknown as T`）、非空断言 `!` 或 `@ts-ignore`；确需兼容第三方类型缺陷时，须收敛在最小适配层并使用带原因说明的 `@ts-expect-error`。
- **按信任边界分级执行运行时校验**：不受信任或易漂移的外部输入（`localStorage`、URL 参数、`postMessage`、第三方 SDK/Webhook、认证与支付等关键载荷）必须先按 `unknown` 接收，并通过 `zod`/`valibot` 或类型守卫完成运行时验证；具备严格契约保障的内部接口（如 OpenAPI/GraphQL 代码生成类型）可直接复用生成契约，无需为每个常规 CRUD 列表手写逐字段守卫样板。

## 类型建模与异步函数契约

- 优先使用字面量联合与判别联合表达互斥业务状态（如 `status: 'idle' | 'loading' | 'ready' | 'error'`），避免松散布尔组合产生矛盾状态；需要运行时常量与类型同步时优先采用 `as const` 对象。
- 公共函数、组件（Vue SFC / JSX / TSX）的 props 与事件回调、store 状态及 API 契约必须声明稳定显式类型，局部变量依赖可靠类型推断；传输 DTO 与复杂视图模型职责不同时在边界层集中转换。
- 函数保持单一清晰职责，多参数或布尔行为开关改为具名配置对象；默认不就地修改调用方传入的对象或数组。
- 公共异步函数须明确返回类型、失败语义与 `AbortSignal` 取消支持；禁止创建悬空 Promise，禁止无意识在循环中串行 `await` 独立任务。

## 错误处理与模块依赖边界

- `catch` 中一律按 `unknown` 归一化异常并保留原始 `cause`（敏感信息脱敏遵循 `common.security`）；可预期业务分支优先用结果类型表达，禁止空 `catch` 或用 `null`/空数组混淆“无数据”与“请求失败”。
- 统一使用 ESM 与 `import type` 隔离纯类型导入，防止引入运行时循环依赖；依赖方向由页面编排单向指向领域能力与基础设施层，跨模块仅通过显式具名公开入口引用，禁止无差别 `export *` 桶文件与隐藏全局可变单例。

## 正确示例

```ts
export interface AuthSessionPayload {
  userId: string
  expiresAt: number
}

export function parseAuthSession(raw: unknown): AuthSessionPayload {
  if (typeof raw !== 'object' || raw === null) {
    throw new TypeError('Invalid session payload')
  }
  const record = raw as Record<string, unknown>
  if (typeof record.userId !== 'string' || typeof record.expiresAt !== 'number') {
    throw new TypeError('Invalid session fields')
  }
  return { userId: record.userId, expiresAt: record.expiresAt }
}
```

## 反例

```ts
export async function loadSession(rawUrlParam: any) {
  try {
    return JSON.parse(decodeURIComponent(rawUrlParam)) as AuthSessionPayload
  } catch {
    return null
  }
}
```

该反例使用 `any` 与类型断言直接信任 URL 外部输入，并用空 `catch` 吞掉解析异常上下文。
