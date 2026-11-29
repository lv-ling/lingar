# Element Plus 规则

## 适用范围

适用于 Vue 3 项目中 Element Plus 的按需引入、全局配置、类型化表单校验、表格分页与弹层反馈约定（通用交互风险分级遵循 `frontend.interaction`）。

## 按需引入与封装治理

- 按需或自动导入组件与图标，禁止无差别全量引入全部组件样式与图标包；遵循仓库对 `components.d.ts`/`auto-imports.d.ts` 的既有版本控制策略，禁止手改自动生成文件。
- 在应用根部通过 `ElConfigProvider` 集中统一 `locale`、`size`、`zIndex` 与命名空间；主题定制优先使用官方 CSS 变量与语义 token，局部样式覆盖收敛在封装组件内谨慎使用 `:deep()`，禁止全局散落 `!important` 或耦合内部私有 DOM 结构；仅对高频标准模式做二次封装，避免无意义透传空壳。

## 表单、表格、弹层与反馈

- `el-form` 的 `model`、`FormRules` 与 `useTemplateRef<FormInstance>` 必须类型化；每个需校验或重置的 `el-form-item` 显式声明稳定 `prop` 与关联 `label`（`placeholder` 不能替代 `label`），提交中绑定按钮 `:loading` 防止重复触发，失败后聚焦首错字段，并区分 `resetFields()`（恢复初始挂载值）与清空表单。
- `el-table` 必须绑定稳定业务主键作为 `row-key`（禁用重排索引），明确客户端或服务端单一排序/分页职责，并完整呈现 `loading`、`empty` 与失败重试态。
- `el-dialog`/`el-drawer` 保持单一打开状态所有者、拦截未保存关闭并禁止多层弹窗嵌套；同一异常仅在最贴近用户操作的边界通过 `ElMessage`/`ElNotification`/`ElAlert` 提示一次，严禁开启 `dangerouslyUseHTMLString` 注入未净化 HTML；`el-upload` 前端格式/大小校验仅作即时反馈，服务端必须独立执行真实类型与权限校验。

## 正确示例

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'

const formRef = useTemplateRef<FormInstance>('formRef')
</script>

<template>
  <el-form ref="formRef" :model="form" :rules="rules" @submit.prevent="submit">
    <el-form-item label="邮箱" prop="email">
      <el-input v-model="form.email" type="email" autocomplete="email" />
    </el-form-item>
    <el-button native-type="submit" type="primary" :loading="submitting">保存</el-button>
  </el-form>
</template>
```

## 反例

```vue
<el-form>
  <el-input v-model="form.email" placeholder="邮箱" />
  <el-button @click="api.save(form); ElMessage.success('成功')">确定</el-button>
</el-form>
```

该反例缺失关联 `label`、校验规则与原生提交语义，且未等待异步结果、未开启 `:loading` 防重即提示成功。
