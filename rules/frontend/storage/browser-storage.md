# 浏览器存储规则

## 适用范围

适用于内存状态、`sessionStorage`、`localStorage`、Cookie、IndexedDB、Cache API 和其他浏览器端持久化能力的选型、封装、版本、迁移、安全、容量和测试。浏览器存储不是真正可信或永久的数据源。

## 存储选型

- 默认不持久化；先确认数据是否真的需要跨刷新、跨页面、跨标签页或离线保留。
- 仅当前运行期需要的数据使用内存；当前标签页会话使用 `sessionStorage`；少量非敏感简单偏好可使用 `localStorage`。
- 大型、结构化、需要索引或事务的数据使用 IndexedDB，不得把大对象和无界列表塞入 Web Storage。
- Cookie 只用于需要随 HTTP 请求发送或由服务端控制的少量数据；认证 Cookie 的 HttpOnly、Secure、SameSite、Path 和过期策略由服务端设置。
- Cache API 用于可重新获取的请求/响应缓存，并必须配合 Service Worker 范围和更新策略；不得当作任意业务数据库。
- 数据必须具有一个明确权威来源。缓存和本地副本不能悄悄替代服务端事实或授权结果。

## 安全与数据分类

- localStorage、sessionStorage、IndexedDB 和可由 JavaScript 访问的 Cookie 都视为可被同源脚本读取和篡改。
- 禁止在 localStorage 或 sessionStorage 保存 session ID、密码、私钥、长期 token 和其他认证秘密。
- 高敏感个人信息、完整接口响应和后台权限数据不得因开发方便直接持久化；确需离线保存必须经过数据分类和威胁模型审查。
- 从任何浏览器存储读取的数据都按 `unknown` 处理并执行 runtime schema 校验，不能因数据由本应用写入就信任。
- 客户端加密不能自动解决密钥同样位于客户端的问题；不能把编码、混淆或硬编码密钥描述为安全加密。
- 存储键、日志和错误不得包含 token、用户邮箱、手机号、身份证号等敏感标识。

## 统一封装与所有权

- 业务代码不得散落直接调用 `localStorage.getItem/setItem`；通过类型化存储适配器集中处理序列化、校验、版本、TTL 和错误。
- 每类数据必须有明确所有者、用途、存储介质、生命周期和删除条件。
- key 必须包含稳定应用 namespace、业务范围和 schema 版本，避免同源多应用或旧版本冲突。
- 多账号、多租户数据必须隔离命名空间，并在切换身份前清除旧上下文；禁止只替换当前用户 ID 而保留旧数据。
- 存储适配器不得直接弹 UI 消息或跳转；它返回明确结果，由调用层决定降级体验。

## Schema、版本和迁移

- 持久化值使用显式 envelope，至少包含 schema version、写入时间和 payload；需要过期时包含 expiresAt。
- 读取流程固定为：取值、解析、校验版本、校验 schema、检查过期、迁移或丢弃。
- 迁移必须逐版本、确定、可测试且可失败回退；禁止假设旧数据总能被新代码读取。
- 破坏性升级无法安全迁移时，清除对应 namespace 并恢复默认值，不让损坏数据阻塞应用启动。
- 写入中断或并发覆盖可能产生部分状态时，使用事务存储或临时键/版本比较，不依赖多次 Web Storage 写入原子性。

## 序列化与数据语义

- JSON 只适合可表达的普通数据；Date、Map、Set、BigInt、二进制和类实例必须使用明确 codec，不得依赖隐式 JSON 行为。
- `undefined`、NaN、Infinity、循环引用和原型信息的处理必须明确。
- 存储时间使用标准时间点和明确时区语义，展示时再本地化。
- 禁止持久化 Vue 响应式代理、React state 容器、DOM、组件实例、AxiosResponse 或错误对象。
- 读取失败、字段缺失与“用户从未设置”必须可区分，但对业务层提供安全默认值。

## 容量、性能和清理

- Web Storage API 是同步的，禁止在热路径频繁读写或序列化大型对象；写入应按业务语义合并和节流。
- 存储配额、浏览器隐私模式、用户清理和系统回收都会导致数据不可用；所有写入必须捕获失败并提供降级。
- 对 IndexedDB、Cache API 等可能超额的数据设置数量、大小、TTL 和清理策略；不得无限增长。
- 可使用 `navigator.storage.estimate()` 做诊断，但不能把估算值当作可靠配额承诺。
- 缓存必须可重新构建；关键业务数据必须有服务端或其他权威恢复来源。
- 应提供按用户、租户、版本或功能清除数据的能力，不能只能“一键清空全部 origin”。

## 并发与多标签页

- 多标签页共享 localStorage 和 IndexedDB 时，必须定义最后写入、版本比较、合并或单写者策略。
- 使用 storage event、BroadcastChannel 或数据库事务同步时，消息仍按不可信输入校验。
- 同步处理必须携带来源和版本，避免收到更新后再次写回形成循环。
- 锁和 leader election 必须有超时、失效恢复和标签页异常关闭处理，不能依赖永久内存标志。

## 账号、隐私与生命周期

- 登出、账号切换、租户切换、权限降低和撤销同意时，必须删除对应持久化数据和内存副本。
- 分析、广告和个性化存储遵守同意状态、数据最小化、保留期限和删除请求；不得先写入再询问同意。
- “记住我”、草稿和最近访问等功能必须向用户提供清晰预期及必要删除入口。
- 页面关闭事件不可靠，正确性不能依赖 unload 时最后一次写入或清理。

## SSR 与降级

- 模块顶层不得访问浏览器存储；SSR、预渲染、测试和 Worker 环境使用显式适配器或能力检测。
- 首次服务端渲染不得依赖仅客户端存在的偏好产生不一致 DOM；在 hydration 后应用或通过服务端可见偏好协调。
- 浏览器禁用存储、配额已满或数据库升级失败时，应用应降级到内存或只读模式，而不是白屏。

## 测试

- 测试首次读取、正常写入、损坏 JSON、未知版本、schema 不匹配、过期、迁移和清除。
- 覆盖 QuotaExceededError、权限失败、IndexedDB 打开/升级失败和存储不可用。
- 测试账号/租户切换、登出、并发标签页、旧消息、同步循环和冲突策略。
- 使用与真实 API 语义一致的存储替身；不能用普通 Map 掩盖同步事件、事务和失败行为。
- 安全测试验证敏感字段不会进入持久化、key、日志和导出数据。

## 正确示例

```ts
interface StoredEnvelope<T> {
  version: 1
  writtenAt: string
  expiresAt?: string
  payload: T
}

export function readPreference(key: string): UserPreference | undefined {
  const raw = localStorage.getItem(`app:preference:v1:${key}`)
  if (raw === null) return undefined

  try {
    const value: unknown = JSON.parse(raw)
    return parsePreferenceEnvelope(value)
  } catch {
    localStorage.removeItem(`app:preference:v1:${key}`)
    return undefined
  }
}
```

## 反例

```ts
localStorage.setItem('token', accessToken)
localStorage.setItem('user', JSON.stringify(apiResponse))

export const currentUser = JSON.parse(localStorage.getItem('user')!)
```

该反例持久化认证秘密和完整响应，并把可被篡改或损坏的内容直接当作可信用户状态。

## 自检清单

- [ ] 是否证明了持久化必要性并选择了正确存储介质？
- [ ] 是否排除了认证秘密和不必要敏感数据？
- [ ] 所有读取是否按 unknown 校验并处理损坏数据？
- [ ] key、envelope、schema version、TTL 和迁移是否明确？
- [ ] 配额、回收、禁用和写入失败是否可以安全降级？
- [ ] 多账号、多租户和多标签页是否具有隔离与冲突策略？
- [ ] 登出、撤销同意和过期数据是否会完整清除？
- [ ] SSR、测试和无存储环境是否避免模块顶层访问？
- [ ] 失败、迁移、并发和敏感字段是否有自动化测试？
