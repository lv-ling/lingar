# Next.js 数据获取、流式并发与缓存规则

## 适用范围

适用于 Next.js 15+ Server Components、服务端数据层与 Route Handlers 的并行拉取、`<Suspense>` 流式渲染、请求去重与显式缓存失效。

## 消除服务端瀑布流与流式渲染

- **严禁无依赖串行 `await` 瀑布流**：同一页面或接口中互不依赖的数据获取必须使用 `Promise.all` 并行启动；仅当后续查询依赖前序结果时再串行等待，且将 `await` 推迟到真正需要该值的分支内。
- 将耗时较长或次要板块拆分为独立异步 Server Component，并用 `<Suspense fallback={<SectionSkeleton />}>` 包裹实现流式输出，避免慢接口阻塞首屏核心 HTML 吐出。
- 在 Server Component 中直接调用内部数据服务或仓储函数，**严禁在服务端渲染期间通过 HTTP `fetch('http://localhost:3000/api/...')` 回环请求自身的 Route Handler**。

## `React.cache` 去重与显式缓存策略

- 同一请求周期内跨 `generateMetadata`、Layout 与多个子组件重复读取的数据（如当前会话用户、租户配置），使用 `React.cache()` 包装实现按请求自动去重。
- **遵循 Next.js 15+ 默认不缓存语义**：`fetch` 与 `GET` Route Handler 默认不永久缓存；需要共享缓存时显式声明 `next: { revalidate, tags }`（或已启用指令时的 `'use cache'`），并在数据写操作完成后通过 `revalidateTag()` / `revalidatePath()` 精准失效，禁止为掩盖陈旧数据滥用全局 `force-dynamic` 放弃所有可缓存页面。

## 正确示例

```tsx
import { cache, Suspense } from 'react'
import { getOrderStats, getOrderSummary } from '@/lib/orders'

export const loadOrderSummary = cache(async (id: string) => getOrderSummary(id))

async function StatsPanel({ id }: { id: string }) {
  const stats = await getOrderStats(id)
  return <aside>关联明细：{stats.itemCount}</aside>
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const summary = await loadOrderSummary(id)
  return (
    <main>
      <h1>{summary.code}</h1>
      <Suspense fallback={<div>加载统计…</div>}>
        <StatsPanel id={id} />
      </Suspense>
    </main>
  )
}
```

## 反例

```tsx
export default async function SlowDashboard() {
  const profile = await fetch('http://localhost:3000/api/profile').then((r) => r.json())
  const metrics = await fetch('http://localhost:3000/api/metrics').then((r) => r.json())
  const alerts = await fetch('http://localhost:3000/api/alerts').then((r) => r.json())
  return <Dashboard profile={profile} metrics={metrics} alerts={alerts} />
}
```

该反例在服务端串行发起三次无依赖回环 HTTP 请求，造成严重瀑布流延迟且在部署域名变化或带鉴权 Cookie 时极易失败。
