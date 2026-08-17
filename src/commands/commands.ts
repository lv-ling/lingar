import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { loadCatalog, normalizeModuleId, resolveModules } from '../catalog/catalog.js'
import { explicitModulesFromConfig, readConfig, shortModuleName, validateConfig } from '../config/config.js'
import { LingARError } from '../errors.js'
import { applyCoordination, prepareCoordination } from '../generation/coordinator.js'
import { readManifest } from '../manifest/manifest.js'
import { loadCustomRules } from '../rules/rules.js'
import { formatPlan } from '../transaction/transaction.js'
import { AGENTS, type Agent, type LingARConfig } from '../types.js'

export interface CommandOptions {
  cwd: string
  yes: boolean
  withDeps: boolean
  force: boolean
  values: Map<string, string>
  flags: Set<string>
  positionals: string[]
}

export async function runCommand(command: string, options: CommandOptions): Promise<number> {
  if (command === 'init') return initCommand(options)
  if (command === 'add') return addCommand(options)
  if (command === 'remove') return removeCommand(options)
  if (command === 'list') return listCommand(options)
  if (command === 'update') return syncCommand(options, true)
  if (command === 'diff') return diffCommand(options)
  if (command === 'doctor') return doctorCommand(options)
  if (command === 'target') return targetCommand(options)
  throw new LingARError(`未知命令：${command}`, { errorCode: 'COMMAND_UNKNOWN' })
}

async function initCommand(options: CommandOptions): Promise<number> {
  const config = process.stdin.isTTY ? await interactiveConfig(options) : configFromOptions(options)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: options.withDeps || process.stdin.isTTY, force: options.force })
  printResolution(prepared.dependencies, prepared.overlaps)
  await authorize(prepared.plan, options)
  const result = await applyCoordination(options.cwd, config, prepared.plan)
  printResult(result)
  return 0
}

async function addCommand(options: CommandOptions): Promise<number> {
  const input = options.values.get('module') ?? options.positionals[0]
  if (input === undefined) throw new LingARError('add 需要模块名或 --module', { errorCode: 'ARGUMENT_REQUIRED' })
  const config = await readConfig(options.cwd)
  const catalog = await loadCatalog()
  const id = inferModuleId(input, catalog.modules.map((module) => module.id))
  addModuleToConfig(config, id)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: options.withDeps, force: options.force })
  printResolution(prepared.dependencies, prepared.overlaps)
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

async function removeCommand(options: CommandOptions): Promise<number> {
  const input = options.values.get('module') ?? options.positionals[0]
  if (input === undefined) throw new LingARError('remove 需要模块名或 --module', { errorCode: 'ARGUMENT_REQUIRED' })
  const config = await readConfig(options.cwd)
  const catalog = await loadCatalog()
  const id = inferModuleId(input, catalog.modules.map((module) => module.id))
  if (id === 'frontend.vue' || id === 'frontend.typescript' || id === 'backend.java' || id === 'backend.java.spring-boot') {
    throw new LingARError('基础语言/框架不能通过 remove 删除；请重新执行 init 调整领域', { errorCode: 'BASE_MODULE_REMOVE' })
  }
  const removed = removeModuleFromConfig(config, id)
  if (!removed) {
    console.log(`模块未显式启用，无变化：${id}`)
    return 0
  }
  resolveModules(catalog, explicitModulesFromConfig(config), true)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: options.force })
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

async function listCommand(options: CommandOptions): Promise<number> {
  const catalog = await loadCatalog()
  let enabled = new Set<string>()
  try {
    enabled = new Set(explicitModulesFromConfig(await readConfig(options.cwd)))
  } catch (error) {
    if (!(error instanceof LingARError) || error.errorCode !== 'CONFIG_INVALID') throw error
  }
  for (const module of catalog.modules) console.log(`${enabled.has(module.id) ? 'enabled' : 'available'}\t${module.id}\t${module.description}`)
  return 0
}

async function syncCommand(options: CommandOptions, update: boolean): Promise<number> {
  const config = await readConfig(options.cwd)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: options.force, allowCatalogUpgrade: update })
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

async function diffCommand(options: CommandOptions): Promise<number> {
  const config = await readConfig(options.cwd)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: true })
  console.log(formatPlan(prepared.plan))
  return prepared.plan.files.some((file) => file.action !== 'skip') ? 2 : 0
}

async function doctorCommand(options: CommandOptions): Promise<number> {
  const problems: string[] = []
  try {
    const config = await readConfig(options.cwd)
    const manifest = await readManifest(options.cwd)
    const catalog = await loadCatalog()
    if (manifest.catalog.version !== catalog.version) problems.push(`catalog 锁 ${manifest.catalog.version} 当前不可供应`)
    await loadCustomRules(options.cwd, config.customRulesDir)
    const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: true })
    for (const file of prepared.plan.files.filter((item) => item.action !== 'skip')) problems.push(`${file.action}: ${file.path}`)
  } catch (error) {
    if (error instanceof LingARError) problems.push(`${error.errorCode}: ${error.message}${error.path === undefined ? '' : ` (${error.path})`}`)
    else throw error
  }
  if (problems.length === 0) {
    console.log('LingAR 项目状态健康。')
    return 0
  }
  console.error(problems.join('\n'))
  return 2
}

async function targetCommand(options: CommandOptions): Promise<number> {
  const subcommand = options.positionals.shift() ?? 'list'
  if (subcommand === 'list') {
    const config = await readConfig(options.cwd)
    for (const agent of AGENTS) console.log(`${config.agents.includes(agent) ? 'enabled' : 'available'}\t${agent}`)
    return 0
  }
  if (subcommand === 'sync') return syncCommand(options, false)
  if (subcommand !== 'add' && subcommand !== 'remove') throw new LingARError(`未知 target 子命令：${subcommand}`, { errorCode: 'COMMAND_UNKNOWN' })
  const input = options.values.get('agent') ?? options.positionals[0]
  if (input === undefined || !AGENTS.includes(input as Agent)) throw new LingARError('target add/remove 需要受支持的 Agent', { errorCode: 'AGENT_UNKNOWN' })
  const agent = input as Agent
  const config = await readConfig(options.cwd)
  if (subcommand === 'add') config.agents = [...new Set([...config.agents, agent])].sort()
  else config.agents = config.agents.filter((item) => item !== agent)
  if (config.agents.length === 0) throw new LingARError('至少保留一个目标 Agent', { errorCode: 'AGENT_REQUIRED' })
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: options.force })
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

function configFromOptions(options: CommandOptions): LingARConfig {
  const frontend = options.flags.has('frontend')
  const backend = options.flags.has('backend')
  if (!frontend && !backend) throw new LingARError('无 TTY 时必须指定 --frontend 和/或 --backend', { errorCode: 'ARGUMENT_REQUIRED' })
  validateFixedOption(options, 'frontend-language', 'typescript')
  validateFixedOption(options, 'frontend-framework', 'vue')
  validateFixedOption(options, 'backend-language', 'java')
  validateFixedOption(options, 'backend-framework', 'spring-boot')
  validateFixedOption(options, 'rule-language', 'zh-CN')
  const requestedAgents = csv(options.values.get('agents'))
  const agents = requestedAgents.length === 1 && requestedAgents[0] === 'auto' ? detectAgents(options.cwd) : requestedAgents
  if (requestedAgents.includes('auto') && requestedAgents.length !== 1) throw new LingARError('--agents auto 不能与显式 Agent 混用', { errorCode: 'AGENT_UNKNOWN' })
  if (agents.length === 0 || !agents.every((agent) => AGENTS.includes(agent as Agent))) throw new LingARError('--agents 必须包含受支持目标', { errorCode: 'AGENT_UNKNOWN' })
  const modules = csv(options.values.get('modules'))
  const raw: Record<string, unknown> = {
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      ...(frontend ? { frontend: { language: 'typescript', framework: 'vue', modules: moduleNamesFor(modules, 'frontend') } } : {}),
      ...(backend ? { backend: { language: 'java', framework: 'spring-boot', modules: moduleNamesFor(modules, 'backend') } } : {}),
    },
    agents,
    customRulesDir: '.lingar/rules/custom',
  }
  return validateConfig(raw)
}

function validateFixedOption(options: CommandOptions, name: string, expected: string): void {
  const value = options.values.get(name)
  if (value !== undefined && value !== expected) throw new LingARError(`v1 --${name} 只支持 ${expected}`, { errorCode: 'ARGUMENT_INVALID' })
}

function detectAgents(projectRoot: string): Agent[] {
  const detected: Agent[] = []
  if (existsSync(path.join(projectRoot, '.cursor'))) detected.push('cursor')
  if (existsSync(path.join(projectRoot, 'AGENTS.md'))) detected.push('codex')
  if (existsSync(path.join(projectRoot, '.claude')) || existsSync(path.join(projectRoot, 'CLAUDE.md'))) detected.push('claude')
  if (existsSync(path.join(projectRoot, '.qoder'))) detected.push('qoder')
  if (existsSync(path.join(projectRoot, '.github/copilot-instructions.md')) || existsSync(path.join(projectRoot, '.github/instructions'))) detected.push('vscode')
  if (detected.length === 0) throw new LingARError('未检测到 Agent 痕迹；请显式提供 --agents', { errorCode: 'AGENT_AUTO_EMPTY' })
  return detected
}

async function interactiveConfig(options: CommandOptions): Promise<LingARConfig> {
  if (options.flags.has('frontend') || options.flags.has('backend')) return configFromOptions(options)
  const rl = createInterface({ input: stdin, output: stdout })
  try {
    const domains = csv(await rl.question('选择领域（frontend,backend）：'))
    const modules = csv(await rl.question('选择附加模块（逗号分隔，可空）：'))
    const agents = csv(await rl.question(`选择 Agent（${AGENTS.join(',')}）：`))
    options.flags = new Set(domains)
    options.values.set('modules', modules.join(','))
    options.values.set('agents', agents.join(','))
    return configFromOptions(options)
  } finally {
    rl.close()
  }
}

async function authorize(plan: Awaited<ReturnType<typeof prepareCoordination>>['plan'], options: CommandOptions): Promise<void> {
  console.log(formatPlan(plan))
  if (!plan.files.some((file) => file.action !== 'skip')) return
  if (options.yes) return
  if (!process.stdin.isTTY) throw new LingARError('无 TTY 写入需要 --yes 确认显示的计划', { exitCode: 2, errorCode: 'CONFIRMATION_REQUIRED' })
  const rl = createInterface({ input: stdin, output: stdout })
  try {
    const answer = await rl.question('执行以上写入计划？[y/N] ')
    if (!/^y(?:es)?$/iu.test(answer.trim())) throw new LingARError('用户取消写入', { exitCode: 2, errorCode: 'CANCELLED' })
  } finally {
    rl.close()
  }
}

function inferModuleId(input: string, ids: string[]): string {
  if (ids.includes(input)) return input
  const matches = ids.filter((id) => id.endsWith(`.${input}`))
  if (matches.length === 1) return matches[0]!
  if (matches.length > 1) throw new LingARError(`模块短名称不唯一，请使用 canonical ID：${matches.join(', ')}`, { errorCode: 'MODULE_AMBIGUOUS' })
  return input
}

function addModuleToConfig(config: LingARConfig, id: string): void {
  if (id.startsWith('frontend.')) {
    if (config.domains.frontend === undefined) throw new LingARError('项目未启用 frontend 领域', { errorCode: 'DOMAIN_DISABLED' })
    config.domains.frontend.modules = [...new Set([...config.domains.frontend.modules, shortModuleName(id)])].sort()
  } else if (id.startsWith('backend.java.')) {
    if (config.domains.backend === undefined) throw new LingARError('项目未启用 backend 领域', { errorCode: 'DOMAIN_DISABLED' })
    config.domains.backend.modules = [...new Set([...config.domains.backend.modules, shortModuleName(id)])].sort()
  } else throw new LingARError(`未知或不可添加模块：${id}`, { errorCode: 'MODULE_UNKNOWN' })
}

function removeModuleFromConfig(config: LingARConfig, id: string): boolean {
  const domain = id.startsWith('frontend.') ? config.domains.frontend : config.domains.backend
  if (domain === undefined) return false
  const short = shortModuleName(id)
  const before = domain.modules.length
  domain.modules = domain.modules.filter((module) => module !== short && normalizeModuleId(module, id.startsWith('frontend.') ? 'frontend' : 'backend') !== id)
  return before !== domain.modules.length
}

function moduleNamesFor(modules: string[], domain: 'frontend' | 'backend'): string[] {
  return modules.filter((module) => domain === 'frontend' ? module.startsWith('frontend.') || !module.startsWith('backend.') : module.startsWith('backend.')).map(shortModuleName)
}

function csv(value: string | undefined): string[] {
  return value === undefined ? [] : [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
}

function printResolution(dependencies: string[], overlaps: string[]): void {
  if (dependencies.length > 0) console.log(`依赖补齐：${dependencies.join(', ')}`)
  if (overlaps.length > 0) console.warn(`职责重叠：${overlaps.join(', ')}`)
}

function printResult(result: { backupDirectory?: string; changed: number }): void {
  console.log(`完成：${result.changed} 项状态变化。`)
  if (result.backupDirectory !== undefined) console.log(`备份：${result.backupDirectory}`)
}
