# Vite 构建规则

## 适用范围

适用于前端项目的 `vite.config.*`、环境变量、模块解析、本地开发代理与生产构建产物约束，对 Vue、React、Svelte 等上层框架保持中立。

## 配置确定性与环境变量

- `vite.config.*` 必须保持纯 ESM 与跨平台确定性，优先使用 `import.meta.dirname`（Node 22+）或 `new URL(..., import.meta.url)` 解析路径，禁止在配置加载阶段执行无界网络请求或耦合个人机器绝对路径。
- 客户端仅通过集中配置模块读取 `import.meta.env`，并显式完成字符串到布尔/数字的转换；`VITE_*` 变量会进入公开构建产物，严禁存放密钥或服务端私有凭证，禁止通过 `define` 将整个 `process.env` 注入客户端。
- 必填公开环境变量仅在 `command === 'build'`（且排除 `mode === 'test'`）时强制阻断校验，避免影响使用本地 `server.proxy` 的开发启动与 `vitest` 单元测试运行。

## 模块解析、资源与开发代理

- 路径 alias 仅映射顶层架构根（如 `@` 指向 `src`）并与 `tsconfig` 保持一致；导入路径大小写必须与物理文件名完全一致，保证大小写敏感文件系统构建可复现。
- 需打包追踪与内容哈希的资源使用静态导入或 `new URL(..., import.meta.url)`，`public/` 仅存放需保持原始文件名的静态资源；动态导入须满足 Vite 静态分析或 `import.meta.glob` 约束，禁止直接拼接用户输入；子路径部署须对齐 `base` 配置。
- `server.proxy` 仅服务本地联调，默认开启 TLS 证书校验且不无条件配置 `host: true` 暴露至不可信网络；生产构建不得依赖仅存在于开发代理的鉴权、安全头或路径重写。

## 分包策略与构建门禁

- Vite 转译不执行完整类型检查，代码门禁须独立执行类型检查与生产构建验证；路由入口与非首屏重型依赖（图表、富文本、导出库）使用动态 `import()` 按需分包，无产物分析证据时不手写脆弱的 `manualChunks`。

## 正确示例

```ts
// vite.config.ts
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'VITE_')
  if (command === 'build' && mode !== 'test' && !env.VITE_API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is required for production build')
  }

  return {
    base: env.VITE_PUBLIC_BASE || '/',
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
  }
})
```

## 反例

```ts
export default {
  define: { 'process.env': process.env },
  server: {
    host: true,
    proxy: { '/api': { target: process.env.PRODUCTION_API, secure: false } },
  },
}
```

该反例将宿主环境全量打入客户端包、无条件暴露开发服务器，并关闭了代理 TLS 校验。
