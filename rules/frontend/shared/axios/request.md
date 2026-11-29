# Axios 请求规则

## 适用范围

适用于前端项目的 Axios 实例隔离、API 服务层封装、拦截器鉴权续期、取消重试与传输错误归一化。

## 实例隔离与 API 服务边界

- 业务请求统一通过按信任域集中创建的 Axios 实例发起，显式配置 `baseURL`、有限 `timeout` 与凭证范围；禁止组件直调全局 `axios`、运行期修改全局 `defaults` 或在组件生命周期内重复注册拦截器。
- API 函数按业务资源封装 URL（动态路径参数必须 `encodeURIComponent`）、查询参数序列化与 DTO 映射；向调用方返回领域类型或归一化错误，禁止向上层泄露 `AxiosResponse` 或在服务层直接弹 Toast、跳路由。
- **按边界风险分级验证响应**：第三方接口、动态远程配置及认证/权限/支付等关键载荷必须经 `zod`/`valibot` 或类型守卫完成运行时校验；具备严格契约保障的内部接口（如 OpenAPI 代码生成类型）可直接采用契约类型，无需为常规 CRUD 表格逐字段手写校验样板。

## 鉴权续期、取消与受控重试

- 拦截器仅向受信任同源或白名单源附加认证凭证；`401` 令牌续期必须采用 **single-flight**（并发过期请求共享同一次刷新 Promise，仅对可安全重放的原请求最多重放一次），严格区分令牌过期、`403` 权限不足与会话失效，刷新失败统一清理会话。
- 组件卸载、路由切换、搜索词覆盖或用户中止统一透传 `AbortSignal`（禁用已废弃的 `CancelToken`）；取消属于正常控制流，必须与网络故障区分并静默结束，禁止弹出错误提示或计入异常告警。
- 默认关闭自动重试；仅针对幂等请求与瞬时网络异常或 `429`/`502`/`503` 状态允许设上限的指数退避 + 随机抖动重试（尊重 `Retry-After`），禁止跨拦截器与业务层叠加重试造成流量放大。

## 错误模型归一化

- 在传输边界将 `AxiosError` 归一化为稳定应用错误（区分 `canceled`、`timeout`、`network`、`http`、`validation`），保留 `status`、受控业务 `code`、`requestId` 与 `cause`（请求头与正文脱敏遵循 `common.security`）；严禁吞掉异常后返回空对象或空数组伪装成功。

## 正确示例

```ts
export interface UserSummary {
  id: string
  displayName: string
}

export async function getUserSummary(
  userId: string,
  signal?: AbortSignal,
): Promise<UserSummary> {
  const { data } = await apiClient.get<UserSummary>(
    `/users/${encodeURIComponent(userId)}`,
    { signal },
  )
  return data
}
```

## 反例

```ts
export async function getUserSummary(id: string) {
  try {
    return await axios.get(`/users/${id}`)
  } catch (error) {
    console.log(error)
    return {}
  }
}
```

该反例绕过集中实例、未编码路径参数、向上泄露原始 `AxiosResponse`，并用空对象掩盖请求失败。
