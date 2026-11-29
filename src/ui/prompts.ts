import { stdin as defaultStdin, stdout as defaultStdout } from 'node:process'
import { emitKeypressEvents, type Key } from 'node:readline'
import { RuleCastError } from '../errors.js'

const HIDE_CURSOR = '\x1b[?25l'
const SHOW_CURSOR = '\x1b[?25h'
const RESET = '\x1b[0m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'
const RED = '\x1b[31m'
const GREEN = '\x1b[32m'
const CYAN = '\x1b[36m'

// eslint-disable-next-line no-control-regex
const ANSI_PATTERN = /\x1b\[[0-9;]*[a-zA-Z]/gu

export interface PromptInputStream extends NodeJS.ReadableStream {
  isTTY?: boolean | undefined
  isRaw?: boolean | undefined
  setRawMode?: ((mode: boolean) => unknown) | undefined
  resume(): this
  pause(): this
}

export interface PromptOutputStream extends NodeJS.WritableStream {
  isTTY?: boolean | undefined
  columns?: number | undefined
}

export interface SelectOption<T> {
  value: T
  label: string
  hint?: string | undefined
}

export interface SelectOptions<T> {
  message: string
  options: SelectOption<T>[]
  initialValue?: T | undefined
  pageSize?: number | undefined
  input?: PromptInputStream | undefined
  output?: PromptOutputStream | undefined
}

export interface MultiSelectOption<T> {
  value: T
  label: string
  hint?: string | undefined
  selected?: boolean | undefined
}

export interface MultiSelectOptions<T> {
  message: string
  options: MultiSelectOption<T>[]
  required?: boolean | undefined
  pageSize?: number | undefined
  input?: PromptInputStream | undefined
  output?: PromptOutputStream | undefined
}

export interface ConfirmOptions {
  message: string
  initialValue?: boolean | undefined
  input?: PromptInputStream | undefined
  output?: PromptOutputStream | undefined
}

function bold(text: string): string {
  return `${BOLD}${text}${RESET}`
}

function dim(text: string): string {
  return `${DIM}${text}${RESET}`
}

function red(text: string): string {
  return `${RED}${text}${RESET}`
}

function green(text: string): string {
  return `${GREEN}${text}${RESET}`
}

function cyan(text: string): string {
  return `${CYAN}${text}${RESET}`
}

function sanitizeInline(text: string): string {
  return text.replace(/[\r\n]+/gu, ' ')
}

function codePointWidth(codePoint: number): number {
  if (codePoint < 0x20 || (codePoint >= 0x7f && codePoint < 0xa0)) return 0
  if (codePoint >= 0x0300 && codePoint <= 0x036f) return 0
  if (
    codePoint >= 0x1100
    && (
      codePoint <= 0x115f
      || codePoint === 0x2329
      || codePoint === 0x232a
      || (codePoint >= 0x2e80 && codePoint <= 0xa4cf && codePoint !== 0x303f)
      || (codePoint >= 0xac00 && codePoint <= 0xd7a3)
      || (codePoint >= 0xf900 && codePoint <= 0xfaff)
      || (codePoint >= 0xfe10 && codePoint <= 0xfe19)
      || (codePoint >= 0xfe30 && codePoint <= 0xfe6f)
      || (codePoint >= 0xff00 && codePoint <= 0xff60)
      || (codePoint >= 0xffe0 && codePoint <= 0xffe6)
      || (codePoint >= 0x20000 && codePoint <= 0x3fffd)
    )
  ) {
    return 2
  }
  return 1
}

function visualWidth(text: string): number {
  const plain = text.replace(ANSI_PATTERN, '')
  let width = 0
  for (const char of plain) {
    const cp = char.codePointAt(0)
    if (cp !== undefined) width += codePointWidth(cp)
  }
  return width
}

export function truncateAnsiLine(line: string, maxColumns: number): string {
  const sanitized = sanitizeInline(line)
  const limit = Math.max(16, maxColumns)
  if (visualWidth(sanitized) <= limit) return sanitized

  const targetWidth = limit - 1
  let currentWidth = 0
  let result = ''
  let lastIndex = 0
  ANSI_PATTERN.lastIndex = 0

  while (true) {
    const match = ANSI_PATTERN.exec(sanitized)
    const textChunk = sanitized.slice(lastIndex, match === null ? sanitized.length : match.index)
    for (const char of textChunk) {
      const cp = char.codePointAt(0)
      const w = cp === undefined ? 0 : codePointWidth(cp)
      if (currentWidth + w > targetWidth) {
        return `${result}…${RESET}`
      }
      result += char
      currentWidth += w
    }
    if (match === null) break
    result += match[0]
    lastIndex = match.index + match[0].length
  }

  return `${result}${RESET}`
}

function resolveMaxColumns(output: PromptOutputStream): number {
  const cols = output.columns ?? 100
  return Math.max(20, cols - 4)
}

function isCancelKey(str: string | undefined, key: Key | undefined): boolean {
  return key?.name === 'escape' || str === '\u0003' || (key?.ctrl === true && key.name === 'c')
}

function isEnterKey(key: Key | undefined): boolean {
  return key?.name === 'return' || key?.name === 'enter'
}

function createCancelError(): RuleCastError {
  return new RuleCastError('用户取消操作', { exitCode: 2, errorCode: 'CANCELLED' })
}

async function runSession<R>(
  input: PromptInputStream,
  output: PromptOutputStream,
  setup: (controls: {
    render: (lines: string[]) => void
    clear: () => void
    resolve: (value: R) => void
    reject: (error: unknown) => void
  }) => (str: string | undefined, key: Key | undefined) => void,
): Promise<R> {
  let renderedLineCount = 0
  let rawModeEnabled = false
  let settled = false
  let onKeypress: ((str: string | undefined, key: Key | undefined) => void) | undefined
  let onStreamClosed: (() => void) | undefined

  const clear = (): void => {
    if (renderedLineCount > 0) {
      output.write(`\r\x1b[${renderedLineCount}A\x1b[J`)
      renderedLineCount = 0
    }
  }

  const render = (lines: string[]): void => {
    clear()
    const maxCols = resolveMaxColumns(output)
    const formatted = lines.map((line) => truncateAnsiLine(line, maxCols))
    output.write(`${formatted.join('\n')}\n`)
    renderedLineCount = formatted.length
  }

  emitKeypressEvents(input)
  if (typeof input.setRawMode === 'function') {
    input.setRawMode(true)
    rawModeEnabled = true
  }
  output.write(HIDE_CURSOR)

  const cleanup = (): void => {
    if (onKeypress !== undefined) {
      input.removeListener('keypress', onKeypress)
      onKeypress = undefined
    }
    if (onStreamClosed !== undefined) {
      input.removeListener('end', onStreamClosed)
      input.removeListener('close', onStreamClosed)
      onStreamClosed = undefined
    }
    if (rawModeEnabled && typeof input.setRawMode === 'function') {
      input.setRawMode(false)
      rawModeEnabled = false
    }
    input.pause()
    output.write(SHOW_CURSOR)
  }

  try {
    return await new Promise<R>((resolvePromise, rejectPromise) => {
      const resolveOnce = (value: R): void => {
        if (settled) return
        settled = true
        cleanup()
        resolvePromise(value)
      }
      const rejectOnce = (error: unknown): void => {
        if (settled) return
        settled = true
        cleanup()
        rejectPromise(error)
      }

      const handler = setup({ render, clear, resolve: resolveOnce, reject: rejectOnce })
      onKeypress = (str: string | undefined, key: Key | undefined): void => {
        if (settled) return
        handler(str, key)
      }
      onStreamClosed = (): void => {
        if (settled) return
        clear()
        rejectOnce(createCancelError())
      }

      input.on('keypress', onKeypress)
      input.on('end', onStreamClosed)
      input.on('close', onStreamClosed)
      input.resume()
    })
  } finally {
    cleanup()
  }
}

function computeViewport(total: number, cursor: number, previousOffset: number, pageSize: number): { offset: number; start: number; end: number; hasAbove: boolean; hasBelow: boolean } {
  if (total <= pageSize) {
    return { offset: 0, start: 0, end: total, hasAbove: false, hasBelow: false }
  }
  let offset = previousOffset
  if (cursor < offset) {
    offset = cursor
  } else if (cursor >= offset + pageSize) {
    offset = cursor - pageSize + 1
  }
  offset = Math.max(0, Math.min(offset, total - pageSize))
  const start = offset
  const end = Math.min(total, offset + pageSize)
  return {
    offset,
    start,
    end,
    hasAbove: start > 0,
    hasBelow: end < total,
  }
}

export async function select<T>(params: SelectOptions<T>): Promise<T> {
  const { message, options, initialValue, input = defaultStdin, output = defaultStdout } = params
  if (options.length === 0) {
    throw new RuleCastError('没有可选项', { errorCode: 'ARGUMENT_INVALID' })
  }
  const pageSize = Math.max(1, params.pageSize ?? 12)
  const initialIndex = initialValue === undefined ? -1 : options.findIndex((item) => item.value === initialValue)
  let cursor = initialIndex >= 0 ? initialIndex : 0
  let scrollOffset = 0

  return runSession<T>(input, output, ({ render, clear, resolve, reject }) => {
    const draw = (): void => {
      const viewport = computeViewport(options.length, cursor, scrollOffset, pageSize)
      scrollOffset = viewport.offset
      const lines: string[] = [
        `${cyan('?')} ${bold(sanitizeInline(message))}`,
        `  ${dim('(↑/↓ 选择, 回车 确认, Esc 取消)')}`,
      ]
      if (viewport.hasAbove) lines.push(`  ${dim('↑ 更多选项...')}`)
      for (let index = viewport.start; index < viewport.end; index += 1) {
        const option = options[index]!
        const active = index === cursor
        const prefix = active ? cyan('❯') : ' '
        const label = active ? cyan(sanitizeInline(option.label)) : sanitizeInline(option.label)
        const hint = option.hint !== undefined && option.hint.length > 0 ? ` ${dim(`— ${sanitizeInline(option.hint)}`)}` : ''
        lines.push(`${prefix} ${label}${hint}`)
      }
      if (viewport.hasBelow) lines.push(`  ${dim('↓ 更多选项...')}`)
      render(lines)
    }

    draw()

    return (str: string | undefined, key: Key | undefined): void => {
      if (isCancelKey(str, key)) {
        clear()
        reject(createCancelError())
        return
      }
      if (isEnterKey(key)) {
        const picked = options[cursor]!
        clear()
        output.write(`${green('✔')} ${bold(sanitizeInline(message))} ${dim('·')} ${cyan(sanitizeInline(picked.label))}\n`)
        resolve(picked.value)
        return
      }
      const noModifiers = key?.ctrl !== true && key?.meta !== true
      if (key?.name === 'up' || (noModifiers && str === 'k')) {
        cursor = (cursor - 1 + options.length) % options.length
        draw()
      } else if (key?.name === 'down' || (noModifiers && str === 'j')) {
        cursor = (cursor + 1) % options.length
        draw()
      }
    }
  })
}

export async function multiselect<T>(params: MultiSelectOptions<T>): Promise<T[]> {
  const { message, options, input = defaultStdin, output = defaultStdout } = params
  if (options.length === 0) {
    return []
  }
  const required = params.required !== false
  const pageSize = Math.max(1, params.pageSize ?? 12)
  const checked = new Set<number>()
  for (let index = 0; index < options.length; index += 1) {
    if (options[index]!.selected === true) checked.add(index)
  }

  let cursor = 0
  let scrollOffset = 0
  let validationError: string | undefined

  return runSession<T[]>(input, output, ({ render, clear, resolve, reject }) => {
    const draw = (): void => {
      const viewport = computeViewport(options.length, cursor, scrollOffset, pageSize)
      scrollOffset = viewport.offset
      const lines: string[] = [
        `${cyan('?')} ${bold(sanitizeInline(message))}`,
        `  ${dim('(↑/↓ 移动, 空格 勾选/取消, a 全选, 回车 确认, Esc 取消)')}`,
      ]
      if (viewport.hasAbove) lines.push(`  ${dim('↑ 更多选项...')}`)
      for (let index = viewport.start; index < viewport.end; index += 1) {
        const option = options[index]!
        const active = index === cursor
        const isChecked = checked.has(index)
        const pointer = active ? cyan('❯') : ' '
        const box = isChecked ? green('◉') : dim('◯')
        const label = active ? cyan(sanitizeInline(option.label)) : sanitizeInline(option.label)
        const hint = option.hint !== undefined && option.hint.length > 0 ? ` ${dim(`— ${sanitizeInline(option.hint)}`)}` : ''
        lines.push(`${pointer} ${box} ${label}${hint}`)
      }
      if (viewport.hasBelow) lines.push(`  ${dim('↓ 更多选项...')}`)
      if (validationError !== undefined) {
        lines.push(`  ${red(`✖ ${validationError}`)}`)
      }
      render(lines)
    }

    draw()

    return (str: string | undefined, key: Key | undefined): void => {
      if (isCancelKey(str, key)) {
        clear()
        reject(createCancelError())
        return
      }
      if (isEnterKey(key)) {
        if (required && checked.size === 0) {
          validationError = '请至少按空格勾选一项'
          draw()
          return
        }
        const selectedOptions = options.filter((_, index) => checked.has(index))
        const summary = selectedOptions.length > 0 ? selectedOptions.map((item) => sanitizeInline(item.label)).join(', ') : '无'
        clear()
        output.write(`${green('✔')} ${bold(sanitizeInline(message))} ${dim('·')} ${cyan(summary)}\n`)
        resolve(selectedOptions.map((item) => item.value))
        return
      }

      const noModifiers = key?.ctrl !== true && key?.meta !== true
      if (key?.name === 'up' || (noModifiers && str === 'k')) {
        validationError = undefined
        cursor = (cursor - 1 + options.length) % options.length
        draw()
      } else if (key?.name === 'down' || (noModifiers && str === 'j')) {
        validationError = undefined
        cursor = (cursor + 1) % options.length
        draw()
      } else if (key?.name === 'space' || (noModifiers && str === ' ')) {
        validationError = undefined
        if (checked.has(cursor)) checked.delete(cursor)
        else checked.add(cursor)
        draw()
      } else if (noModifiers && (str === 'a' || str === 'A' || key?.name === 'a')) {
        validationError = undefined
        if (checked.size === options.length) {
          checked.clear()
        } else {
          for (let index = 0; index < options.length; index += 1) checked.add(index)
        }
        draw()
      }
    }
  })
}

export async function confirm(params: ConfirmOptions): Promise<boolean> {
  const { message, initialValue = false, input = defaultStdin, output = defaultStdout } = params
  let current = initialValue

  return runSession<boolean>(input, output, ({ render, clear, resolve, reject }) => {
    const finish = (value: boolean): void => {
      clear()
      output.write(`${green('✔')} ${bold(sanitizeInline(message))} ${dim('·')} ${cyan(value ? '是' : '否')}\n`)
      resolve(value)
    }

    const draw = (): void => {
      const yesLabel = current ? green('◉ 是') : dim('◯ 是')
      const noLabel = !current ? green('◉ 否') : dim('◯ 否')
      render([
        `${cyan('?')} ${bold(sanitizeInline(message))}`,
        `  [${yesLabel} / ${noLabel}] ${dim('(←/→/空格 切换, y/n/回车 确认, Esc 取消)')}`,
      ])
    }

    draw()

    return (str: string | undefined, key: Key | undefined): void => {
      if (isCancelKey(str, key)) {
        clear()
        reject(createCancelError())
        return
      }
      if (isEnterKey(key)) {
        finish(current)
        return
      }
      const noModifiers = key?.ctrl !== true && key?.meta !== true
      if (noModifiers && (str === 'y' || str === 'Y')) {
        finish(true)
        return
      }
      if (noModifiers && (str === 'n' || str === 'N')) {
        finish(false)
        return
      }
      if (
        key?.name === 'left'
        || key?.name === 'right'
        || key?.name === 'up'
        || key?.name === 'down'
        || key?.name === 'space'
        || (noModifiers && (str === ' ' || str === 'h' || str === 'l' || str === 'j' || str === 'k'))
      ) {
        current = !current
        draw()
      }
    }
  })
}
