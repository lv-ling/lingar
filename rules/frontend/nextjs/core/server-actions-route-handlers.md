# Next.js Server Actions 与 Route Handlers 安全规则

## 适用范围

适用于 Next.js `'use server'` Server Actions（表单/数据变更）以及 `app/api/**/route.ts` Route Handlers 的鉴权、入参校验、错误处理与后置非阻塞任务。

## Server Actions 独立安全边界

- **把每个 `'use server'` 函数视为公开 HTTP POST 端点**：任何人均可构造请求直接调用 Server Action。函数内部**必须独立执行**：① 会话认证（取自服务端可信会话而非参数）、② 对象/租户级权限校验、③ 运行时入参 Schema 校验（如 `zod`）。严禁信任客户端传入的 `userId`/`tenantId`、隐藏表单字段或假设“按钮已隐藏就不会被调用”。
- 面向表单提交的预期业务校验错误，优先返回类型化状态对象（配合客户端 `useActionState` 展示字段级提示）而非抛未捕获异常导致生产脱敏为通用错误页；写操作完成后按需执行 `revalidateTag`/`revalidatePath`。
- 不阻塞用户响应的审计日志、统计上报或异步通知，使用 `next/server` 提供的 `after()` 调度执行。

## Route Handlers 边界与 Webhook 防护

- 外部系统回调（支付 Webhook、OAuth Callback）、文件流下载、SSE 与跨系统 REST API 统一使用 `app/api/.../route.ts` Route Handlers。
- 接收外部 Webhook 必须读取原始请求体校验签名（如 HMAC）并做幂等防重；面向浏览器写操作的接口遵循 `Origin` 与 CSRF 校验，响应明确状态码且不泄露内部堆栈。

## 正确示例

```ts
'use server'

import { revalidateTag } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import { requireSession } from '@/lib/auth'
import { cancelOrderForTenant, writeAuditLog } from '@/lib/orders'

const CancelOrderSchema = z.object({ orderId: z.string().min(1) })

export async function cancelOrderAction(_prev: { error?: string }, formData: FormData) {
  const session = await requireSession()
  const parsed = CancelOrderSchema.safeParse({ orderId: formData.get('orderId') })
  if (!parsed.success) return { error: '订单编号无效' }

  const updated = await cancelOrderForTenant(session.tenantId, parsed.data.orderId)
  if (!updated) return { error: '订单不存在或无权操作' }

  revalidateTag(`orders:${session.tenantId}`)
  after(() => writeAuditLog({ actorId: session.userId, action: 'ORDER_CANCEL', targetId: parsed.data.orderId }))
  return {}
}
```

## 反例

```ts
'use server'

export async function deleteOrderAction(orderId: string, tenantId: string) {
  await db.orders.delete({ where: { id: orderId, tenantId } })
}
```

该反例未校验登录态、直接信任客户端传入的 `tenantId` 且未做入参校验，攻击者可构造任意 `orderId` 跨租户删库。
