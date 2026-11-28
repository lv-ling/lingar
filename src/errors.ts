export class RuleCastError extends Error {
  readonly exitCode: number
  readonly errorCode: string
  readonly path?: string
  readonly recovery?: string

  constructor(message: string, options: { exitCode?: number; errorCode?: string; path?: string; recovery?: string; cause?: unknown } = {}) {
    super(message, { cause: options.cause })
    this.name = 'RuleCastError'
    this.exitCode = options.exitCode ?? 1
    this.errorCode = options.errorCode ?? 'RULECAST_INPUT'
    if (options.path !== undefined) this.path = options.path
    if (options.recovery !== undefined) this.recovery = options.recovery
  }
}

export function asRuleCastError(error: unknown): RuleCastError {
  if (error instanceof RuleCastError) return error
  if (error instanceof Error) {
    return new RuleCastError('发生未预期内部错误', {
      exitCode: 4,
      errorCode: 'RULECAST_INTERNAL',
      cause: error,
      recovery: '使用 --debug 查看详细原因并报告问题。',
    })
  }
  return new RuleCastError('发生未预期内部错误', { exitCode: 4, errorCode: 'RULECAST_INTERNAL' })
}
