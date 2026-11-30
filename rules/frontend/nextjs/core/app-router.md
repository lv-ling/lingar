# Next.js App Router 路由与布局规则

## 适用范围

适用于 Next.js 15+ App Router（`app/` 或 `src/app/`）的路由文件约定、异步请求 API、布局保活语义与导航重定向；优先核对 `package.json` 的 `next` 版本。

## Next.js 15+ 异步请求 API 契约

- **动态路由与请求上下文均为异步 Promise**：在 Next.js 15+ 中，页面/布局的 `params` 与 `searchParams`，以及 `cookies()`、`headers()`、`draftMode()` 均**必须先 `await` 再读取**（客户端组件中可通过 `use(params)` 或 `useParams()`/`useSearchParams()` 获取），严禁按旧版同步方式直接解构 `params.id`。
- 正确利用 App Router 特殊文件边界：`layout.tsx` 在同层子路由切换时保持挂载不重置状态（勿将依赖每次路由变更重新执行的页面级权限/临时状态仅放在共享 Layout 中）；按路由段提供 `loading.tsx`（流式骨架）、`error.tsx`（**必须声明 `'use client'`**）与 `not-found.tsx`。
- 使用路由组 `(marketing)` 隔离布局、私有文件夹 `_components` 存放路由私有模块，避免将辅助组件误暴露为可访问页面。

## 导航与 `redirect()` 控制流陷阱

- 站内导航统一使用 `next/link`（或受控 `useRouter`），享受自动预取与无刷新切换。
- **`redirect()` 与 `notFound()` 通过抛出内部特殊异常中断渲染**：严禁将其放在宽泛的 `try { ... redirect('/login') } catch (e) { ... }` 中被业务捕获吞掉；应在 `try/catch` 外部调用，或在 `catch` 开头使用 `unstable_rethrow(error)` 放行框架控制流异常。

## 正确示例

```tsx
import { notFound, redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { getOrderById } from '@/lib/orders'

interface OrderPageProps {
  params: Promise<{ id: string }>
}

export default async function OrderPage({ params }: OrderPageProps) {
  const session = await getSession()
  if (!session) redirect('/login')

  const { id } = await params
  const order = await getOrderById(id, session.userId)
  if (!order) notFound()

  return <main><h1>订单 {order.code}</h1></main>
}
```

## 反例

```tsx
export default async function BrokenPage({ params }: { params: { id: string } }) {
  try {
    if (!params.id) redirect('/orders')
    return <div>{params.id}</div>
  } catch {
    return <div>加载失败</div>
  }
}
```

该反例在 Next.js 15+ 中同步访问异步 `params`，且外层 `try/catch` 吞掉了 `redirect()` 抛出的内部控制流异常，导致重定向彻底失效。
