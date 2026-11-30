# Next.js 服务端与客户端组件边界规则

## 适用范围

适用于 Next.js App Router 中的 React Server Components（RSC）与 Client Components（`'use client'`）职责划分、模块隔离与跨边界序列化。

## 默认服务端与 `'use client'` 叶子下沉

- **默认编写 Server Component**：仅在真正需要事件监听、React 状态/Hooks 或浏览器 API（`window`/`localStorage`）时，将 `'use client'` 精准下沉到最小的交互叶子组件，严禁把整棵页面树或根 `layout.tsx` 盲目标记为 `'use client'`。
- 需在客户端容器（如抽屉、Provider、动画包装器）内渲染服务端内容时，通过 `children` 或 JSX prop 组合传入 Server Component，切勿在 `'use client'` 文件中直接 `import` 服务端组件。
- 包含数据库连接、私有密钥或内部 SDK 的服务端模块顶部必须添加 `import 'server-only'`，在构建期阻断误打入浏览器 bundle；严禁通过 `NEXT_PUBLIC_*` 暴露任何服务端密钥。

## 最小化 RSC 序列化与无跨请求共享状态

- **跨 RSC 边界只传最小可序列化 DTO**：向 Client Component 传递 props 时显式挑选必需字段（纯 JSON 值），严禁将完整 ORM 实体、含敏感字段的用户对象、类实例或不可序列化函数直接跨越边界，防止响应体积膨胀与敏感字段泄露到 HTML Flight payload。
- **严禁在服务端模块顶层保存跨请求可变状态**（如全局 `let currentUser` 缓存变量），防止并发 SSR 请求间串号泄露其他租户数据。

## 正确示例

```tsx
// app/orders/page.tsx (Server Component)
import 'server-only'
import { getOrdersForTenant } from '@/lib/orders'
import { OrderFilterBar } from './_components/OrderFilterBar' // 'use client' 最小叶子

export default async function OrdersPage() {
  const orders = await getOrdersForTenant()
  const summaries = orders.map(({ id, code, status }) => ({ id, code, status }))

  return (
    <section>
      <OrderFilterBar initialCount={summaries.length} />
      <ul>{summaries.map((item) => <li key={item.id}>{item.code} - {item.status}</li>)}</ul>
    </section>
  )
}
```

## 反例

```tsx
'use client'
import { db } from '@/lib/db' // 服务端敏感模块被客户端文件直接引入

export default function OrdersPage({ fullUserEntity }: { fullUserEntity: Record<string, unknown> }) {
  return <pre>{JSON.stringify(fullUserEntity)}</pre>
}
```

该反例将整页降级为客户端组件、把服务端数据库依赖拉入客户端边界，并将含密码哈希等敏感列的完整实体暴露至前端。
