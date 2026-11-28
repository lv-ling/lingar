#!/usr/bin/env node
import { resolveProjectRoot } from './config/projectRoot.js'
import { runCommand, type CommandOptions } from './commands/commands.js'
import { asLingARError, LingARError } from './errors.js'

const VERSION = '1.0.0'
const HELP = `LingAR CLI ${VERSION}

用法：lingar <command> [options]

命令：
  init                 初始化项目规则
  add <module>         添加显式模块
  remove <module>      移除显式模块
  list                 列出模块状态
  update               显式升级 catalog 锁并同步
  diff                 只读比较期望状态与实际文件
  doctor               只读诊断配置、规则与漂移
  target list          列出 Agent
  target add <agent>   添加 Agent
  target remove <agent> 移除 Agent
  target sync          按 manifest 锁同步 Agent

初始化选项：
  --common                        启用跨栈通用领域规则
  --frontend                      启用前端领域规则
  --backend                       启用后端领域规则
  --frontend-language <lang>      前端语言（默认 typescript）
  --frontend-framework <fw|none>  前端框架（默认 vue，none 表示仅语言基线）
  --frontend-root <path>          前端子目录范围（如 apps/web）
  --backend-language <lang>       后端语言（默认 java）
  --backend-framework <fw|none>   后端框架（默认 spring-boot，none 表示仅语言基线）
  --backend-root <path>           后端子目录范围（如 services/order）
  --modules <ids>                 附加模块列表（逗号分隔）
  --agents <names|auto>           目标 Agent 列表

全局选项：
  --cwd <path>         显式项目根
  --yes                确认已显示写入计划
  --with-deps          允许补齐必需依赖
  --force              授权备份并覆盖漂移/冲突文件
  --debug              输出内部错误详情
  --help               显示帮助
  --version            显示版本
`

await main()

async function main(): Promise<void> {
  try {
    const parsed = parseArguments(process.argv.slice(2))
    if (parsed.flags.has('version')) {
      console.log(VERSION)
      return
    }
    if (parsed.flags.has('help') || parsed.command === undefined) {
      console.log(HELP)
      return
    }
    const cwd = await resolveProjectRoot(parsed.values.get('cwd'))
    const options: CommandOptions = {
      cwd,
      yes: parsed.flags.has('yes'),
      withDeps: parsed.flags.has('with-deps'),
      force: parsed.flags.has('force'),
      values: parsed.values,
      flags: parsed.flags,
      positionals: parsed.positionals,
    }
    process.exitCode = await runCommand(parsed.command, options)
  } catch (error) {
    const failure = asLingARError(error)
    console.error(`[${failure.errorCode}] ${failure.message}`)
    if (failure.path !== undefined) console.error(`路径：${failure.path}`)
    if (failure.recovery !== undefined) console.error(`恢复：${failure.recovery}`)
    if (process.argv.includes('--debug') && failure.cause !== undefined) console.error(failure.cause)
    process.exitCode = failure.exitCode
  }
}

function parseArguments(args: string[]): { command?: string; positionals: string[]; flags: Set<string>; values: Map<string, string> } {
  const flags = new Set<string>()
  const values = new Map<string, string>()
  const positionals: string[] = []
  let command: string | undefined
  const valueOptions = new Set([
    'cwd',
    'modules',
    'agents',
    'module',
    'agent',
    'frontend-language',
    'frontend-framework',
    'frontend-root',
    'backend-language',
    'backend-framework',
    'backend-root',
    'rule-language',
  ])
  const booleanOptions = new Set(['yes', 'with-deps', 'force', 'debug', 'help', 'version', 'common', 'frontend', 'backend'])
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!
    if (argument.startsWith('--')) {
      const [rawName, inlineValue] = argument.slice(2).split('=', 2)
      if (valueOptions.has(rawName!)) {
        const value = inlineValue ?? args[index + 1]
        if (value === undefined || value.startsWith('--')) throw new LingARError(`选项 --${rawName} 缺少值`, { errorCode: 'ARGUMENT_REQUIRED' })
        values.set(rawName!, value)
        if (inlineValue === undefined) index += 1
      } else if (booleanOptions.has(rawName!)) flags.add(rawName!)
      else throw new LingARError(`未知选项：--${rawName}`, { errorCode: 'ARGUMENT_UNKNOWN' })
    } else if (command === undefined) command = argument
    else positionals.push(argument)
  }
  return { ...(command === undefined ? {} : { command }), positionals, flags, values }
}
