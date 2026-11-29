# 浏览器存储规则

## 适用范围

适用于浏览器内存状态、`sessionStorage`、`localStorage`、Cookie、IndexedDB 与 Cache API 的介质选型、认证凭证安全、版本迁移与容量异常降级（任何客户端存储均非权威安全边界）。

## 介质选型与认证凭证分层

- 默认不落盘：运行期瞬时状态驻留内存；单标签页短期向导状态用 `sessionStorage`；非敏感轻量界面偏好用 `localStorage`；大体量结构化数据或离线草稿使用设容量与 TTL 上限的 IndexedDB，禁止将大体积接口响应塞入同步阻塞的 Web Storage。
- **长期凭证与会话秘密**（Refresh Token、Session ID、私钥、长期 API Key）：**严禁**存入 `localStorage`、`sessionStorage` 或 IndexedDB，必须由服务端通过 `HttpOnly + Secure + SameSite`（`Lax` 或 `Strict`）Cookie 或 BFF 会话代理托管；使用 Cookie 鉴权时必须同步落实 **CSRF 防护**（服务端校验 `Origin`/`Referer` + Anti-CSRF Token，且前端仅对受信任同源/白名单源显式开启 `withCredentials` / `credentials: 'include'`）。
- **短期 Access Token**：优先仅保存在内存中（配合静默续期恢复）；无 BFF 的纯客户端应用确需落入 Web Storage 时优先选 `sessionStorage`，强制短 TTL 与全站严格 XSS 防护，并在登出、`401` 续期失败或账号/租户切换时立即清除；敏感个人隐私与权限判定结果禁止写入 Web Storage。

## 类型化封装、版本迁移与运行环境

- 业务代码禁止散落直调 `localStorage.getItem/setItem`；统一通过存储适配器封装含应用、业务域、版本号与租户隔离前缀的 key（如 `app:theme:v1:<tenantId>`）及显式 envelope（`version`、`writtenAt`、`expiresAt`、`payload`）。
- 读取时一律按 `unknown` 执行 JSON 解析、版本匹配、运行时 schema 校验与过期淘汰；历史版本无法迁移或数据损坏时自动删除该条目并回退默认值，不得阻塞应用启动。
- 禁止持久化框架响应式状态代理、DOM 节点或类实例；所有写入必须捕获 `QuotaExceededError` 与无痕模式禁用异常并平滑降级至内存态；模块顶层禁止直接访问浏览器存储，避免破坏 Node 单测与 SSR/同构渲染 hydration 一致性。

## 正确示例

```ts
interface StoredEnvelope<T> {
  version: 1
  writtenAt: number
  expiresAt?: number
  payload: T
}

export function readThemePreference(tenantId: string): ThemePreference | undefined {
  const storageKey = `app:theme:v1:${tenantId}`
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw === null) return undefined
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
export const currentUser = JSON.parse(localStorage.getItem('user')!)
```

该反例将长期 Refresh Token 暴露在 `localStorage` 中，并在模块顶层无异常保护、无 schema 校验地解析不可信存储内容。
