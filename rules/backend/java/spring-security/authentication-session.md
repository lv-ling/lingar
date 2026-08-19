# Spring Security 认证与会话规则

## 适用范围

适用于密码、MFA、session、Cookie、access/refresh token、密钥轮换、撤销和登出。

## 凭据与登录

- 密码使用项目审核的自适应哈希与独立 salt，工作因子根据生产容量校准并支持登录后渐进升级。
- 禁止可逆加密、快速通用 hash、共享 salt 或以日志/分析系统保存密码。
- 登录、重置、MFA 和恢复路径均有防暴力、防账号枚举、有界尝试和审计，但不将敏感答案记录。
- 身份属性只来自受信认证结果，不信任请求中的 user/tenant/role header。

## Session 与 Token

- session ID 高熅、登录/权限提升后更换，具有空闲与绝对过期；Cookie 使用 HttpOnly、Secure、最小 Path/Domain 和合适 SameSite。
- access token 短生命且校验签名算法、issuer、audience、时间和必要 claim，不仅解码就信任。
- refresh token 有轮换、重用检测、撤销和终端/会话绑定；登出、密码变更和高风险事件触发相应失效。
- 签名密钥来自受控密钥系统，支持 key ID、轮换、旧 key 验证窗口和紧急撤销。

## 正确示例

```text
login -> rotate session/token -> bind identity context -> expire/revoke -> audit without credential data
```

## 反例

```java
if (decode(jwt).getSubject() != null) authenticateAsAdmin();
```

该反例未验证签名、发行方、受众和过期，并将任意主体提升为管理员。

## 自检清单

- [ ] 密码存储、重置和 MFA 是否经容量与威胁评估？
- [ ] session/Cookie 是否防固定、有限生命且属性最小？
- [ ] token 是否完整验证并具有轮换/撤销？
- [ ] 凭据和敏感认证因子是否不进入日志与响应？
