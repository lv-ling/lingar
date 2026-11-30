# Next.js 资源优化、打包与 Metadata 规则

## 适用范围

适用于 Next.js 项目的图片/字体/第三方脚本优化、重型客户端组件按需加载、依赖打包体积控制与静态/动态 Metadata 声明。

## 媒体、字体与脚本加载

- 图片优先使用 `next/image`，声明明确的 `width`/`height` 或 `fill` + 精准 `sizes` 避免布局偏移（CLS）；仅对首屏最大可见元素（LCP 主图）开启 `priority`，并在 `next.config.*` 严格白名单配置 `images.remotePatterns`。
- 字体通过 `next/font`（`next/font/google` 或 `next/font/local`）自托管注入 CSS 变量，严禁在 `<head>` 手写阻塞渲染的外部字体 `<link>`。
- 第三方统计、客服或监控脚本使用 `next/script` 并指定 `strategy="afterInteractive"` 或 `"lazyOnload"`，避免阻塞首屏水合。

## 客户端分包与类型化 Metadata

- 富文本编辑器、图表、地图等纯客户端重型模块使用 `next/dynamic` 按需拆包（需关闭 SSR 时在 Client Component 内传 `{ ssr: false }`）；引入大型图标/工具库时优先直接子路径导入或在 `next.config.*` 配置 `experimental.optimizePackageImports`，避免桶文件拉入全量包。
- SEO 标题、描述、Canonical 与 OpenGraph 统一通过 `export const metadata: Metadata` 或 `generateMetadata` 声明（与页面共享 `React.cache()` 数据查询避免重复拉库），严禁在 App Router 页面中手写 `<head>` 或旧版 `next/head`。

## 正确示例

```tsx
import type { Metadata } from 'next'
import Image from 'next/image'
import { loadOrderSummary } from './data'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const summary = await loadOrderSummary(id)
  return { title: `订单 ${summary.code}` }
}

export function HeroBanner({ src, alt }: { src: string; alt: string }) {
  return <Image src={src} alt={alt} width={1200} height={630} sizes="(max-width: 768px) 100vw, 1200px" priority />
}
```

## 反例

```tsx
export function UnoptimizedPage({ src }: { src: string }) {
  return (
    <>
      <head><title>订单</title><script src="https://cdn.example.com/analytics.js" /></head>
      <img src={src} />
    </>
  )
}
```

该反例在 App Router 中手写 `<head>` 与阻塞式同步第三方脚本，且裸 `<img>` 缺失尺寸声明与 `alt`，导致严重 CLS 与阻塞渲染。
