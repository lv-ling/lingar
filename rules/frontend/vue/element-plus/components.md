# Element Plus 规则

## 适用范围

适用于 Vue 3 项目中 Element Plus 的按需引入、全局配置、表单校验、表格分页、弹层确认、消息反馈、主题定制与组件测试。通用交互风险分级遵循 `frontend.interaction`。

## 引入治理与封装边界

- 按需或自动导入组件与图标，将自动生成的类型声明纳入版本控制，禁止无差别全量导入所有组件样式与图标包。
- 在应用根部通过 `ElConfigProvider` 集中统一 `locale`、`size`、`zIndex` 与命名空间；主题定制优先使用官方 CSS 变量与设计 token，局部覆盖收敛在封装组件内谨慎使用 `:deep()`，禁止全局散落 `!important` 或依赖未公开内部 DOM 层级。
- 仅对高频统一产品模式（如标准分页表格、业务确认框）做二次封装，保留必要的 props、events、slots 与无障碍属性，不制造无价值的透传空壳。

## 表单、表格与弹层规范

- `el-form` 的 `model`、`FormRules` 与 `FormInstance` 必须类型化；每个需校验或重置的 `el-form-item` 声明稳定 `prop` 与关联 `label`（`placeholder` 不能替代 `label`）。
- 异步校验处理防抖与过期丢弃；提交期间开启按钮 `:loading` 防重复提交，服务端字段级错误回填对应表单项，失败后聚焦首个错误项；`resetFields` 须区分恢复初始值与清空。
- `el-table` 必须指定稳定业务主键作为 `row-key`（禁用重排索引），明确客户端或服务端单一排序/分页职责，并完整呈现 `loading`、`empty` 与失败重试态；跨页多选须清晰标示已选范围。
- `el-dialog`/`el-drawer` 保持单一打开状态所有者，拦截未保存关闭，管理打开与关闭焦点归还，禁止嵌套多层弹窗；删除等高风险动作必须通过明确动词和对象说明二次确认。

## 反馈、安全与测试

- `ElMessage`、`ElNotification`、`ElAlert` 与 `ElMessageBox` 按轻重语义区分，同一错误只在最贴近用户操作的边界提示一次，禁止拦截器、store 与页面重复弹窗，且严禁向用户直接渲染原始异常堆栈或未净化 HTML。
- `el-upload` 的前端格式与体积限制仅作即时提示，真实文件类型、权限与安全扫描由服务端强制执行。
- 组件测试基于可访问角色、标签与公开事件断言行为，不绑定组件库私有 class。

## 正确示例

```vue
<el-form ref="formRef" :model="form" :rules="rules" @submit.prevent="submit">
  <el-form-item label="邮箱" prop="email">
    <el-input v-model="form.email" type="email" autocomplete="email" />
  </el-form-item>
  <el-button native-type="submit" type="primary" :loading="submitting">保存</el-button>
</el-form>
```

## 反例

```vue
<el-form>
  <el-input v-model="form.email" placeholder="邮箱" />
  <el-button @click="api.save(form); ElMessage.success('成功')">确定</el-button>
</el-form>
```

该反例缺失 `label`、校验规则与提交语义，且未等待异步结果、未防重复提交即提示成功。

## 自检清单

- [ ] 组件与图标是否按需 tree-shake，且全局配置与主题变量集中管理？
- [ ] 表单是否具备类型化规则、关联 `label`、防重复提交与首错定位？
- [ ] 表格是否绑定稳定 `row-key` 并区分加载/空态/错误态？
- [ ] 弹层与消息是否避免多层嵌套、重复报错及未净化 HTML 注入？
