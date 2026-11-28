# 浏览器存储规则

## 适用范围

适用于内存状态、`sessionStorage`、`localStorage`、Cookie、IndexedDB 与 Cache API 的介质选型、认证凭证分层、schema 版本迁移、容量降级与清理策略。任何客户端存储均可被同源脚本或本机用户读取篡改，绝非权威安全边界。

## 存储介质选型

- 默认不持久化：仅运行期需要的数据放内存；单标签页短期流程用 `sessionStorage`；少量非敏感界面偏好用 `localStorage`。
- 大体量结构化数据、索引查询或离线草稿使用 IndexedDB，禁止把无界数组或完整接口大对象写入同步阻塞的 Web Storage。
- Cache API 仅用于配合 Service Worker 的可重建请求/响应缓存。

## 认证凭证与敏感数据分层

- **长期凭证与会话秘密**（Refresh Token、Session ID、私钥、密码、长期 API Key）：**严禁**存入 `localStorage`、`sessionStorage` 或 IndexedDB；必须采用服务端下发的 `HttpOnly + Secure + SameSite` Cookie（或 BFF 会话代理）托管。
- **短期访问令牌**（Access Token）：**优先仅保存在内存**（配合静默续期恢复）；若纯客户端 SPA 无 BFF 且受既有网关约束确需落入 Web Storage（优先 `sessionStorage`），必须同时满足：短有效期（短 TTL）、统一类型化封装、全站严格 XSS 防护（CSP 与零未净化 HTML），并在登出、401 续期失败、账号/租户切换时立即同步清除。
- 高敏感个人隐私（证件号、银行卡、完整用户档案）与服务端权限判定结果不得直接写入 Web Storage；存储 key 与诊断日志不得包含敏感标识原文。

## 统一封装、版本与迁移

- 业务代码禁止散落直调 `localStorage.getItem/setItem`；统一通过类型化存储适配器管理序列化、异常捕获与过期清理。
- key 必须包含应用命名空间、业务域、必要的多租户/账号隔离前缀及 schema 版本（如 `app:pref:v1:<tenantId>:<key>`）。
- 持久化值使用显式 envelope（含 `version`、`writtenAt`、可选 `expiresAt` 与 `payload`）；读取时一律按 `unknown` 执行 JSON 解析、版本匹配、运行时 schema 校验与过期检查。
- 旧版本无法安全迁移或数据损坏时，安全删除当前命名空间条目并回退默认值，不得阻塞应用启动。
- 禁止持久化 Vue/React 响应式代理、DOM 节点、`AxiosResponse` 或类实例；`Date`、`Map`、`Set`、`BigInt` 必须使用显式编解码器。

## 容量、多标签页与运行环境

- 所有写入必须捕获 `QuotaExceededError` 与隐私模式禁用异常，平滑降级为内存态而非白屏；热路径合并或节流高频写入。
- IndexedDB 与缓存数据必须设定容量/条数上限、TTL 与按账号/租户精确清理入口；多标签页监听 `storage` 或 `BroadcastChannel` 时须校验版本与来源，防止写回死循环。
- 模块顶层禁止直接读写浏览器存储；当项目启用 SSR/同构渲染、Web Worker 或在 Node 测试环境运行时，通过适配器延迟到客户端生命周期或注入存储替身，避免 hydration DOM 不一致。

## 正确示例

```ts
interface StoredEnvelope<T> {
  version: 1
  writtenAt: number
  expiresAt?: number
  payload: T
}

export function readPreference(tenantId: string): ThemePreference | undefined {
  const storageKey = `app:theme:v1:${tenantId}`
  const raw = localStorage.getItem(storageKey)
  if (raw === null) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    return parseThemeEnvelope(parsed, Date.now())
  } catch {
    localStorage.removeItem(storageKey)
    return undefined
  }
}
```

## 反例

```ts
localStorage.setItem('refreshToken', tokens.refreshToken)
localStorage.setItem('user', JSON.stringify(apiResponse))
export const currentUser = JSON.parse(localStorage.getItem('user')!)
```

该反例在 `localStorage` 中暴露长期 Refresh Token 与完整接口响应，还在模块顶层无校验直接解析不可信存储内容。

## 自检清单

- [ ] 长期凭证（Refresh Token/Session）是否严格使用 `HttpOnly + Secure + SameSite` Cookie 而未落入 Web Storage？
- [ ] 短期 Access Token 是否优先驻留内存，确需存储时是否强制短 TTL 与登出/切租户彻底清除？
- [ ] 所有读取是否经过类型化适配器按 `unknown` 校验版本、schema 与过期时间？
- [ ] 配额超限、存储不可用、损坏数据与多标签页同步是否具备安全降级测试？
- [ ] 模块顶层是否避免直接访问浏览器存储（兼顾测试与可选 SSR 环境）？
