import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { RuleCastError } from '../../src/errors.js'
import {
  confirm,
  multiselect,
  select,
  truncateAnsiLine,
  type PromptInputStream,
  type PromptOutputStream,
} from '../../src/ui/prompts.js'

// eslint-disable-next-line no-control-regex
const ANSI_REGEX = /\x1b\[[0-9;?]*[a-zA-Z]/gu

function stripAnsi(text: string): string {
  return text.replace(ANSI_REGEX, '')
}

function createMockTty(columns = 100): {
  input: PromptInputStream & PassThrough
  output: PromptOutputStream & PassThrough
  rawModeHistory: boolean[]
  getRawOutput: () => string
  getPlainOutput: () => string
} {
  const rawModeHistory: boolean[] = []
  const chunks: string[] = []

  const input = Object.assign(new PassThrough(), {
    isTTY: true,
    isRaw: false,
    setRawMode(mode: boolean) {
      input.isRaw = mode
      rawModeHistory.push(mode)
      return input
    },
  })

  const output = Object.assign(new PassThrough(), {
    isTTY: true,
    columns,
  })
  output.on('data', (chunk: Buffer | string) => {
    chunks.push(typeof chunk === 'string' ? chunk : chunk.toString('utf8'))
  })

  return {
    input,
    output,
    rawModeHistory,
    getRawOutput: () => chunks.join(''),
    getPlainOutput: () => stripAnsi(chunks.join('')),
  }
}

test('select supports arrow and j/k navigation, wrap-around, initialValue, and clean summary output', async () => {
  const tty = createMockTty()
  const promise = select({
    message: '选择前端技术栈',
    options: [
      { value: 'vue', label: 'TypeScript + Vue 3（推荐）', hint: '完整组件生态' },
      { value: 'none', label: '仅 TypeScript 基础（不绑定框架）' },
      { value: 'custom', label: '自定义栈' },
    ],
    initialValue: 'none',
    input: tty.input,
    output: tty.output,
  })

  // Starts at index 1 ('none') -> down to index 2 ('custom') -> down wraps to index 0 ('vue') -> up wraps to index 2 ('custom') -> k moves to index 1 ('none') -> Enter
  tty.input.write('\x1b[B')
  tty.input.write('\x1b[B')
  tty.input.write('\x1b[A')
  tty.input.write('k')
  tty.input.write('\r')

  const result = await promise
  assert.equal(result, 'none')
  assert.deepEqual(tty.rawModeHistory, [true, false])
  assert.ok(tty.getRawOutput().includes('\x1b[?25l'))
  assert.ok(tty.getRawOutput().endsWith('\x1b[?25h'))
  assert.match(tty.getPlainOutput(), /\(↑\/↓ 选择, 回车 确认, Esc 取消\)/u)
  assert.match(tty.getPlainOutput(), /✔ 选择前端技术栈 · 仅 TypeScript 基础（不绑定框架）/u)
})

test('select cancels cleanly on Escape and Ctrl+C while restoring cursor and raw mode', async () => {
  const escTty = createMockTty()
  const escPromise = select({
    message: '选择范围',
    options: [
      { value: 'project', label: '当前项目' },
      { value: 'global', label: '全局目录' },
    ],
    input: escTty.input,
    output: escTty.output,
  })
  escTty.input.write('\x1b')
  await assert.rejects(escPromise, (error: unknown) => {
    assert.ok(error instanceof RuleCastError)
    assert.equal(error.errorCode, 'CANCELLED')
    assert.equal(error.exitCode, 2)
    return true
  })
  assert.deepEqual(escTty.rawModeHistory, [true, false])
  assert.ok(escTty.getRawOutput().endsWith('\x1b[?25h'))

  const ctrlCTty = createMockTty()
  const ctrlCPromise = select({
    message: '选择范围',
    options: [{ value: 'project', label: '当前项目' }],
    input: ctrlCTty.input,
    output: ctrlCTty.output,
  })
  ctrlCTty.input.write('\u0003')
  await assert.rejects(ctrlCPromise, (error: unknown) => {
    assert.ok(error instanceof RuleCastError)
    assert.equal(error.errorCode, 'CANCELLED')
    assert.equal(error.exitCode, 2)
    return true
  })
  assert.deepEqual(ctrlCTty.rawModeHistory, [true, false])
  assert.ok(ctrlCTty.getRawOutput().endsWith('\x1b[?25h'))
})

test('multiselect supports Space toggle, a select-all/deselect-all, and required empty guard', async () => {
  const tty = createMockTty()
  const promise = multiselect({
    message: '选择要启用的规则领域',
    options: [
      { value: 'common', label: '通用基线 (common)', selected: true },
      { value: 'frontend', label: '前端领域 (frontend)' },
      { value: 'backend', label: '后端领域 (backend)' },
    ],
    required: true,
    input: tty.input,
    output: tty.output,
  })

  // Uncheck preselected 'common' -> press Enter with 0 items (triggers inline error) -> press 'a' (selects all 3) -> press 'a' (deselects all) -> move down to 'frontend', Space, move down to 'backend', Space, Enter
  tty.input.write(' ')
  tty.input.write('\r')
  tty.input.write('a')
  tty.input.write('a')
  tty.input.write('\x1b[B')
  tty.input.write(' ')
  tty.input.write('\x1b[B')
  tty.input.write(' ')
  tty.input.write('\r')

  const picked = await promise
  assert.deepEqual(picked, ['frontend', 'backend'])
  const plain = tty.getPlainOutput()
  assert.match(plain, /\(↑\/↓ 移动, 空格 勾选\/取消, a 全选, 回车 确认, Esc 取消\)/u)
  assert.match(plain, /请至少按空格勾选一项/u)
  assert.match(plain, /✔ 选择要启用的规则领域 · 前端领域 \(frontend\), 后端领域 \(backend\)/u)
  assert.deepEqual(tty.rawModeHistory, [true, false])
})

test('multiselect allows confirming zero items when required is false and prints 无', async () => {
  const tty = createMockTty()
  const promise = multiselect({
    message: '选择附加模块',
    options: [
      { value: 'frontend.vite', label: 'frontend.vite' },
      { value: 'frontend.axios', label: 'frontend.axios' },
    ],
    required: false,
    input: tty.input,
    output: tty.output,
  })
  tty.input.write('\r')
  const picked = await promise
  assert.deepEqual(picked, [])
  assert.match(tty.getPlainOutput(), /✔ 选择附加模块 · 无/u)
})

test('multiselect renders sliding viewport across >15 options with exact ANSI line-clearing math and Esc cancel', async () => {
  const options = Array.from({ length: 20 }, (_, idx) => ({
    value: `mod.${String(idx + 1).padStart(2, '0')}`,
    label: `mod.${String(idx + 1).padStart(2, '0')}`,
    hint: `第 ${String(idx + 1)} 个规则模块的详细中文描述文本用于验证窄终端单行截断不折行`,
  }))

  const tty = createMockTty(60)
  const promise = multiselect({
    message: '选择要新增的规则模块（按空格勾选）',
    options,
    pageSize: 12,
    input: tty.input,
    output: tty.output,
  })

  // Move down 13 times (reaches index 13 -> viewport has both ↑ 更多选项... and ↓ 更多选项...), toggle Space, wrap to bottom via ↑ from top check:
  for (let step = 0; step < 13; step += 1) {
    tty.input.write('\x1b[B')
  }
  tty.input.write(' ')
  // Move down 6 more times to reach index 19 (bottom, only ↑ 更多选项... shown)
  for (let step = 0; step < 6; step += 1) {
    tty.input.write('\x1b[B')
  }
  tty.input.write(' ')
  tty.input.write('\r')

  const result = await promise
  assert.deepEqual(result, ['mod.14', 'mod.20'])
  const plain = tty.getPlainOutput()
  assert.match(plain, /↓ 更多选项\.\.\./u)
  assert.match(plain, /↑ 更多选项\.\.\./u)
  assert.match(plain, /✔ 选择要新增的规则模块（按空格勾选） · mod\.14, mod\.20/u)
  // Initial render has 2 header + 12 options + 1 bottom indicator = 15 lines -> first clear is \x1b[15A\x1b[J; middle viewport has both indicators = 16 lines -> \x1b[16A\x1b[J
  assert.ok(tty.getRawOutput().includes('\x1b[15A\x1b[J'))
  assert.ok(tty.getRawOutput().includes('\x1b[16A\x1b[J'))

  // Verify CJK truncation helper guarantees single-line width bound
  const truncated = truncateAnsiLine('\x1b[36m❯\x1b[0m 这是一段非常长的中文说明文字用于测试在窄终端宽度下不会发生自动换行', 30)
  assert.ok(truncated.includes('…'))
  assert.ok(!truncated.includes('\n'))

  // Also test Esc cancellation in multiselect
  const cancelTty = createMockTty()
  const cancelPromise = multiselect({
    message: '取消测试',
    options,
    input: cancelTty.input,
    output: cancelTty.output,
  })
  cancelTty.input.write('\x1b')
  await assert.rejects(cancelPromise, (error: unknown) => error instanceof RuleCastError && error.errorCode === 'CANCELLED')
  assert.deepEqual(cancelTty.rawModeHistory, [true, false])
})

test('confirm supports arrow/space/h/l toggles, Enter, immediate y/n, and Escape cancellation', async () => {
  // Toggle from initialValue: true -> false (right arrow) -> true (space) -> false (l) -> Enter
  const toggleTty = createMockTty()
  const togglePromise = confirm({
    message: '确认执行以上写入计划？',
    initialValue: true,
    input: toggleTty.input,
    output: toggleTty.output,
  })
  toggleTty.input.write('\x1b[C')
  toggleTty.input.write(' ')
  toggleTty.input.write('l')
  toggleTty.input.write('\r')
  assert.equal(await togglePromise, false)
  assert.match(toggleTty.getPlainOutput(), /✔ 确认执行以上写入计划？ · 否/u)

  // Immediate 'y'
  const yesTty = createMockTty()
  const yesPromise = confirm({
    message: '确认执行？',
    initialValue: false,
    input: yesTty.input,
    output: yesTty.output,
  })
  yesTty.input.write('y')
  assert.equal(await yesPromise, true)
  assert.match(yesTty.getPlainOutput(), /✔ 确认执行？ · 是/u)

  // Immediate 'n'
  const noTty = createMockTty()
  const noPromise = confirm({
    message: '确认执行？',
    initialValue: true,
    input: noTty.input,
    output: noTty.output,
  })
  noTty.input.write('n')
  assert.equal(await noPromise, false)

  // Escape cancellation
  const escTty = createMockTty()
  const escPromise = confirm({
    message: '确认执行？',
    input: escTty.input,
    output: escTty.output,
  })
  escTty.input.write('\x1b')
  await assert.rejects(escPromise, (error: unknown) => error instanceof RuleCastError && error.errorCode === 'CANCELLED' && error.exitCode === 2)
})
