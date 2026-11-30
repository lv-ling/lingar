#!/usr/bin/env node
import { resolveGlobalRoot, resolveProjectRoot } from './config/projectRoot.js'
import { runCommand, type CommandOptions } from './commands/commands.js'
import { asRuleCastError, RuleCastError } from './errors.js'
import { VERSION } from './version.js'

const HELP = `RuleCast ${VERSION}

用法：rulecast <command> [options]

命令：
  init                      初始化项目或全局规则（支持终端交互式向导）
  add [modules...]          添加显式模块（无参数时打开多选菜单）
  remove [modules...]       移除显式模块（无参数时打开多选菜单）
  list                      列出模块状态
  update                    显式升级 catalog 锁并同步
  diff                      只读比较期望状态与实际文件
  doctor                    只读诊断配置、规则与漂移
  target list               列出 Agent
  target add [agents...]    添加 Agent（无参数时打开多选菜单）
  target remove [agents...] 移除 Agent（无参数时打开多选菜单）
  target sync               按 manifest 锁同步 Agent

初始化选项：
  --common                        启用跨栈通用领域规则
  --frontend                      启用前端领域规则
  --backend                       启用后端领域规则
  --frontend-language <lang>      前端语言（默认 typescript）
  --frontend-framework <fw|none>  前端框架（vue | react | nextjs | none，默认 vue）
  --frontend-root <path>          前端子目录范围（如 apps/web，仅项目模式）
  --backend-language <lang>       后端语言（默认 java）
  --backend-framework <fw|none>   后端框架（默认 spring-boot，none 表示仅语言基线）
  --backend-root <path>           后端子目录范围（如 services/order，仅项目模式）
  --modules <ids>                 附加模块列表（逗号分隔）
  --agents <names|auto>           目标 Agent 列表

全局选项：
  -g, --global         使用用户级全局目录（默认 ~，可通过 RULECAST_GLOBAL_HOME 覆盖）
  --cwd <path>         显式项目根（不能与 -g/--global 同时使用）
  --yes                确认已显示写入计划
  --with-deps          允许补齐必需依赖
  --force              授权备份并覆盖漂移/冲突文件
  --debug              输出内部错误详情
  -h, --help           显示帮助
  -v, --version        显示版本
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
    const isGlobal = parsed.flags.has('global')
    if (isGlobal && parsed.values.has('cwd')) {
      throw new RuleCastError('选项冲突：--global 与 --cwd 不能同时使用', { errorCode: 'ARGUMENT_CONFLICT' })
    }
    if (isGlobal && (parsed.values.has('frontend-root') || parsed.values.has('backend-root'))) {
      throw new RuleCastError('全局模式不支持 --frontend-root 或 --backend-root 子目录范围', { errorCode: 'ARGUMENT_INVALID' })
    }
    const cwd = isGlobal ? await resolveGlobalRoot() : await resolveProjectRoot(parsed.values.get('cwd'))
    const options: CommandOptions = {
      cwd,
      global: isGlobal,
      yes: parsed.flags.has('yes'),
      withDeps: parsed.flags.has('with-deps'),
      force: parsed.flags.has('force'),
      values: parsed.values,
      flags: parsed.flags,
      positionals: parsed.positionals,
    }
    process.exitCode = await runCommand(parsed.command, options)
  } catch (error) {
    const failure = asRuleCastError(error)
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
  const booleanOptions = new Set(['yes', 'with-deps', 'force', 'debug', 'help', 'version', 'common', 'frontend', 'backend', 'global'])
  const shortBooleanOptions = new Map<string, string>([
    ['g', 'global'],
    ['h', 'help'],
    ['v', 'version'],
  ])
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!
    if (argument.startsWith('--')) {
      const [rawName, inlineValue] = argument.slice(2).split('=', 2)
      if (valueOptions.has(rawName!)) {
        const value = inlineValue ?? args[index + 1]
        if (value === undefined || (inlineValue === undefined && value.startsWith('-'))) {
          throw new RuleCastError(`选项 --${rawName} 缺少值`, { errorCode: 'ARGUMENT_REQUIRED' })
        }
        values.set(rawName!, value)
        if (inlineValue === undefined) index += 1
      } else if (booleanOptions.has(rawName!)) {
        if (inlineValue !== undefined) throw new RuleCastError(`选项 --${rawName} 不接受参数值`, { errorCode: 'ARGUMENT_INVALID' })
        flags.add(rawName!)
      } else {
        throw new RuleCastError(`未知选项：--${rawName}`, { errorCode: 'ARGUMENT_UNKNOWN' })
      }
    } else if (argument.startsWith('-') && argument.length > 1) {
      for (const shortFlag of argument.slice(1)) {
        const mapped = shortBooleanOptions.get(shortFlag)
        if (mapped === undefined) throw new RuleCastError(`未知选项：-${shortFlag}`, { errorCode: 'ARGUMENT_UNKNOWN' })
        flags.add(mapped)
      }
    } else if (command === undefined) command = argument
    else positionals.push(argument)
  }
  return { ...(command === undefined ? {} : { command }), positionals, flags, values }
}
