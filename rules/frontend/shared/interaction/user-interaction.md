# 前端交互与操作反馈规则

## 适用范围

适用于 Vue、React 等前端项目的按钮状态表达、异步防重复提交、操作风险分级确认、表单错误定位与模态浮层无障碍交互。

## 异步状态与防重复提交

- 可触发操作必须明确区分 `idle`、`loading`、`disabled` 与错误态；`disabled` 仅用于前置条件未满足（原因不直观时提供邻近文本说明，不只靠 hover tooltip），`loading` 必须由响应式状态驱动按钮禁用与 `aria-busy` 反馈，严禁用固定延时伪造完成。
- 触发写命令（提交表单、支付、删除）时须在同一事件周期同步加锁并更新响应式 `loading` 状态，同时拦截连点、表单 Enter 与快捷键重复触发，在 `finally` 中统一释放；失败时保留用户已填输入并给出可恢复提示。
- 高频读取（搜索、筛选）采用防抖并取消过期请求；客户端防重锁不能替代服务端幂等与权限校验。

## 按钮语义与风险分级确认

- 同一操作区通常仅设一个 `primary` 主按钮，文案采用明确“动词 + 对象”（如“发布版本”“删除成员”），禁用“确定”“处理”等含糊文案；图标按钮须具备 `aria-label` 等可访问名称，不单靠颜色传递语义。

| 风险 | 典型场景 | 默认交互策略 |
| --- | --- | --- |
| 低 | 收藏、标记已读、可即时撤销操作 | 直接执行，按需提供限时撤销 |
| 中 | 覆盖草稿、重置筛选、撤回个人内容 | warning 确认并说明影响 |
| 高 | 删除、作废、权限变更、批量写操作 | danger/warning 确认，列明对象、数量与后果 |
| 极高 | 永久清理核心数据、资金扣款、全量发布 | 输入目标名称等强化确认 + 服务端二次校验 |

- 确认弹窗默认焦点置于“取消”等安全动作，严禁点遮罩或按 Escape 误触发确认；异步确认请求进行中锁定确认按钮，成功后才关闭弹窗，失败时留在弹窗内展示原因。

## 表单、浮层与批量反馈

- 表单校验错误就近关联对应字段，提交失败自动滚动并聚焦首个错误控件；存在未保存更改时拦截抽屉/弹窗关闭与路由离开。
- 模态弹窗/抽屉打开时移入并约束焦点、关闭后归还触发元素，禁止多层 modal 嵌套；批量操作须标明作用范围（当前页 vs 全部筛选结果），界面已直观更新时不重复堆叠成功 Toast。

## 正确示例

```ts
// isSubmitting 同步读取重入互斥锁，setSubmitting 更新响应式状态以渲染按钮 loading / disabled / aria-busy
export function createSubmitOrderHandler(
  isSubmitting: () => boolean,
  setSubmitting: (busy: boolean) => void,
) {
  return async function handleSubmitOrder(): Promise<void> {
    if (isSubmitting()) return
    setSubmitting(true)
    try {
      await saveOrder()
      showSuccess('订单已保存')
    } catch (error) {
      showActionError(normalizeError(error))
    } finally {
      setSubmitting(false)
    }
  }
}
```

## 反例

```ts
let submitting = false // 非响应式普通变量无法驱动 UI 渲染 loading/disabled，且模块级变量会跨实例串扰

async function removeUser(id: string): Promise<void> {
  if (submitting) return
  submitting = true
  await api.delete(`/users/${id}`)
  toast('操作成功')
}
```

该反例对高危删除缺少 `danger/warning 确认`，使用非响应式变量导致按钮无加载禁用态，且异常未捕获时锁永远无法释放。
