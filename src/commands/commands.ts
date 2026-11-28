import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { existsSync } from 'node:fs'
import { access } from 'node:fs/promises'
import path from 'node:path'
import { baseModuleIds, catalogMap, loadCatalog, loadCatalogSync, normalizeModuleId, resolveModules } from '../catalog/catalog.js'
import { CONFIG_PATH, explicitModulesFromConfig, readConfig, shortModuleName, validateConfig } from '../config/config.js'
import { RuleCastError } from '../errors.js'
import { applyCoordination, prepareCoordination } from '../generation/coordinator.js'
import { readManifest } from '../manifest/manifest.js'
import { loadCustomRules } from '../rules/rules.js'
import { formatPlan } from '../transaction/transaction.js'
import { AGENTS, type Agent, type Catalog, type CatalogDomainDefinition, type RuleCastConfig, type RuleScope } from '../types.js'

export interface CommandOptions {
  cwd: string
  global?: boolean
  yes: boolean
  withDeps: boolean
  force: boolean
  values: Map<string, string>
  flags: Set<string>
  positionals: string[]
}

function resolveScope(options: CommandOptions): RuleScope {
  return options.global === true || options.flags.has('global') ? 'global' : 'project'
}

export async function runCommand(command: string, options: CommandOptions): Promise<number> {
  if (resolveScope(options) === 'global' && (options.values.has('frontend-root') || options.values.has('backend-root'))) {
    throw new RuleCastError('全局模式不支持 --frontend-root 或 --backend-root 子目录范围', { errorCode: 'ARGUMENT_INVALID' })
  }
  if (command === 'init') return initCommand(options)
  if (command === 'add') return addCommand(options)
  if (command === 'remove') return removeCommand(options)
  if (command === 'list') return listCommand(options)
  if (command === 'update') return syncCommand(options, true)
  if (command === 'diff') return diffCommand(options)
  if (command === 'doctor') return doctorCommand(options)
  if (command === 'target') return targetCommand(options)
  throw new RuleCastError(`未知命令：${command}`, { errorCode: 'COMMAND_UNKNOWN' })
}

async function initCommand(options: CommandOptions): Promise<number> {
  const catalog = await loadCatalog()
  const config = process.stdin.isTTY ? await interactiveConfig(options, catalog) : configFromOptions(options, catalog)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: options.withDeps || process.stdin.isTTY, force: options.force })
  printResolution(prepared.dependencies, prepared.overlaps)
  await authorize(prepared.plan, options)
  const result = await applyCoordination(options.cwd, config, prepared.plan)
  printResult(result)
  return 0
}

async function addCommand(options: CommandOptions): Promise<number> {
  const input = options.values.get('module') ?? options.positionals[0]
  if (input === undefined) throw new RuleCastError('add 需要模块名或 --module', { errorCode: 'ARGUMENT_REQUIRED' })
  const config = await readConfig(options.cwd, resolveScope(options))
  const catalog = await loadCatalog()
  const id = inferModuleId(input, catalog, config)
  addModuleToConfig(config, id, catalog)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: options.withDeps, force: options.force })
  printResolution(prepared.dependencies, prepared.overlaps)
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

async function removeCommand(options: CommandOptions): Promise<number> {
  const input = options.values.get('module') ?? options.positionals[0]
  if (input === undefined) throw new RuleCastError('remove 需要模块名或 --module', { errorCode: 'ARGUMENT_REQUIRED' })
  const config = await readConfig(options.cwd, resolveScope(options))
  const catalog = await loadCatalog()
  const id = inferModuleId(input, catalog, config)
  if (isProtectedBaseModule(id, config, catalog)) {
    throw new RuleCastError('基础语言/框架不能通过 remove 删除；请重新执行 init 调整领域', { errorCode: 'BASE_MODULE_REMOVE' })
  }
  const removed = removeModuleFromConfig(config, id, catalog)
  if (!removed) {
    console.log(`模块未显式启用，无变化：${id}`)
    return 0
  }
  resolveModules(catalog, explicitModulesFromConfig(config, catalog), true)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: options.force })
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

async function listCommand(options: CommandOptions): Promise<number> {
  const catalog = await loadCatalog()
  const scope = resolveScope(options)
  let enabled = new Set<string>()
  const hasConfig = await access(path.join(options.cwd, CONFIG_PATH)).then(() => true, () => false)
  if (hasConfig) {
    enabled = new Set(explicitModulesFromConfig(await readConfig(options.cwd, scope), catalog))
  }
  for (const module of catalog.modules) console.log(`${enabled.has(module.id) ? 'enabled' : 'available'}\t${module.id}\t${module.description}`)
  return 0
}

async function syncCommand(options: CommandOptions, update: boolean): Promise<number> {
  const config = await readConfig(options.cwd, resolveScope(options))
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: options.force, allowCatalogUpgrade: update })
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

async function diffCommand(options: CommandOptions): Promise<number> {
  const config = await readConfig(options.cwd, resolveScope(options))
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: true })
  console.log(formatPlan(prepared.plan))
  return prepared.plan.files.some((file) => file.action !== 'skip') ? 2 : 0
}

async function doctorCommand(options: CommandOptions): Promise<number> {
  const scope = resolveScope(options)
  const problems: string[] = []
  try {
    const catalog = await loadCatalog()
    const config = await readConfig(options.cwd, scope)
    const manifest = await readManifest(options.cwd, scope)
    if (manifest.catalog.version !== catalog.version) problems.push(`catalog 锁 ${manifest.catalog.version} 当前不可供应`)
    await loadCustomRules(options.cwd, config.customRulesDir, catalog)
    const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: true })
    for (const file of prepared.plan.files.filter((item) => item.action !== 'skip')) problems.push(`${file.action}: ${file.path}`)
  } catch (error) {
    if (error instanceof RuleCastError) problems.push(`${error.errorCode}: ${error.message}${error.path === undefined ? '' : ` (${error.path})`}`)
    else throw error
  }
  if (problems.length === 0) {
    console.log(scope === 'global' ? 'RuleCast 全局状态健康。' : 'RuleCast 项目状态健康。')
    return 0
  }
  console.error(problems.join('\n'))
  return 2
}

async function targetCommand(options: CommandOptions): Promise<number> {
  const scope = resolveScope(options)
  const subcommand = options.positionals.shift() ?? 'list'
  if (subcommand === 'list') {
    const config = await readConfig(options.cwd, scope)
    for (const agent of AGENTS) console.log(`${config.agents.includes(agent) ? 'enabled' : 'available'}\t${agent}`)
    return 0
  }
  if (subcommand === 'sync') return syncCommand(options, false)
  if (subcommand !== 'add' && subcommand !== 'remove') throw new RuleCastError(`未知 target 子命令：${subcommand}`, { errorCode: 'COMMAND_UNKNOWN' })
  const input = options.values.get('agent') ?? options.positionals[0]
  if (input === undefined || !AGENTS.includes(input as Agent)) throw new RuleCastError('target add/remove 需要受支持的 Agent', { errorCode: 'AGENT_UNKNOWN' })
  const agent = input as Agent
  const config = await readConfig(options.cwd, scope)
  if (subcommand === 'add') config.agents = [...new Set([...config.agents, agent])].sort()
  else config.agents = config.agents.filter((item) => item !== agent)
  if (config.agents.length === 0) throw new RuleCastError('至少保留一个目标 Agent', { errorCode: 'AGENT_REQUIRED' })
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: options.force })
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

export function configFromOptions(options: CommandOptions, catalog: Catalog = loadCatalogSync()): RuleCastConfig {
  const scope = resolveScope(options)
  const commonFlag = options.flags.has('common')
  const frontend = options.flags.has('frontend')
  const backend = options.flags.has('backend')
  if (!commonFlag && !frontend && !backend) {
    throw new RuleCastError('无 TTY 时必须指定 --common、--frontend 和/或 --backend', { errorCode: 'ARGUMENT_REQUIRED' })
  }
  validateFixedOption(options, 'rule-language', 'zh-CN')
  const frontendLanguage = resolveLanguageOption(options, 'frontend-language', catalog.domains.frontend)
  const frontendFramework = resolveFrameworkOption(options, 'frontend-framework', catalog.domains.frontend, frontendLanguage)
  const frontendRoot = options.values.get('frontend-root')
  const backendLanguage = resolveLanguageOption(options, 'backend-language', catalog.domains.backend)
  const backendFramework = resolveFrameworkOption(options, 'backend-framework', catalog.domains.backend, backendLanguage)
  const backendRoot = options.values.get('backend-root')
  if (scope === 'global' && (frontendRoot !== undefined || backendRoot !== undefined)) {
    throw new RuleCastError('全局模式不支持 --frontend-root 或 --backend-root 子目录范围', { errorCode: 'ARGUMENT_INVALID' })
  }

  const requestedAgents = csv(options.values.get('agents'))
  const agents = requestedAgents.length === 1 && requestedAgents[0] === 'auto' ? detectAgents(options.cwd, scope) : requestedAgents
  if (requestedAgents.includes('auto') && requestedAgents.length !== 1) throw new RuleCastError('--agents auto 不能与显式 Agent 混用', { errorCode: 'AGENT_UNKNOWN' })
  if (agents.length === 0 || !agents.every((agent) => AGENTS.includes(agent as Agent))) throw new RuleCastError('--agents 必须包含受支持目标', { errorCode: 'AGENT_UNKNOWN' })

  const draftContext: RuleCastConfig = {
    version: 1,
    ...(scope === 'global' ? { scope: 'global' } : {}),
    ruleLanguage: 'zh-CN',
    domains: {
      ...(commonFlag ? { common: { modules: [] } } : {}),
      ...(frontend ? { frontend: { language: frontendLanguage, ...(frontendFramework === undefined ? {} : { framework: frontendFramework }), modules: [] } } : {}),
      ...(backend ? { backend: { language: backendLanguage, ...(backendFramework === undefined ? {} : { framework: backendFramework }), modules: [] } } : {}),
    },
    agents: agents as Agent[],
    customRulesDir: '.rulecast/rules/custom',
  }

  const rawModules = csv(options.values.get('modules'))
  const commonModules: string[] = []
  const frontendModules: string[] = []
  const backendModules: string[] = []

  for (const rawModule of rawModules) {
    const resolvedId = inferModuleId(rawModule, catalog, draftContext)
    if (resolvedId.startsWith('common.')) {
      commonModules.push(shortModuleName(resolvedId, undefined, catalog))
    } else if (resolvedId.startsWith('frontend.')) {
      if (!frontend) throw new RuleCastError(`项目未启用 frontend 领域：${resolvedId}`, { errorCode: 'DOMAIN_DISABLED' })
      frontendModules.push(shortModuleName(resolvedId, frontendLanguage, catalog))
    } else if (resolvedId.startsWith('backend.')) {
      if (!backend) throw new RuleCastError(`项目未启用 backend 领域：${resolvedId}`, { errorCode: 'DOMAIN_DISABLED' })
      assertBackendModuleLanguage(resolvedId, backendLanguage, catalog)
      backendModules.push(shortModuleName(resolvedId, backendLanguage, catalog))
    } else if (frontend) {
      frontendModules.push(rawModule)
    } else if (backend) {
      backendModules.push(rawModule)
    } else {
      commonModules.push(rawModule)
    }
  }

  if (commonFlag && commonModules.length === 0) {
    for (const module of catalog.modules) {
      if (module.id.startsWith('common.') && module.status === 'stable') {
        commonModules.push(shortModuleName(module.id, undefined, catalog))
      }
    }
  }

  const includeCommon = commonFlag || commonModules.length > 0
  const raw: Record<string, unknown> = {
    version: 1,
    ...(scope === 'global' ? { scope: 'global' } : {}),
    ruleLanguage: 'zh-CN',
    domains: {
      ...(includeCommon ? { common: { modules: commonModules } } : {}),
      ...(frontend
        ? {
            frontend: {
              language: frontendLanguage,
              ...(frontendFramework === undefined ? {} : { framework: frontendFramework }),
              ...(frontendRoot === undefined ? {} : { root: frontendRoot }),
              modules: frontendModules,
            },
          }
        : {}),
      ...(backend
        ? {
            backend: {
              language: backendLanguage,
              ...(backendFramework === undefined ? {} : { framework: backendFramework }),
              ...(backendRoot === undefined ? {} : { root: backendRoot }),
              modules: backendModules,
            },
          }
        : {}),
    },
    agents,
    customRulesDir: '.rulecast/rules/custom',
  }
  return validateConfig(raw, catalog)
}

function validateFixedOption(options: CommandOptions, name: string, expected: string): void {
  const value = options.values.get(name)
  if (value !== undefined && value !== expected) throw new RuleCastError(`--${name} 只支持 ${expected}`, { errorCode: 'ARGUMENT_INVALID' })
}

function resolveLanguageOption(options: CommandOptions, optionName: string, domainSpec: CatalogDomainDefinition): string {
  const value = options.values.get(optionName)
  if (value === undefined) return domainSpec.defaultLanguage
  if (domainSpec.languages[value] === undefined) {
    throw new RuleCastError(`--${optionName} 不受支持：${value}（可选：${Object.keys(domainSpec.languages).join(', ')}）`, { errorCode: 'ARGUMENT_INVALID' })
  }
  return value
}

function resolveFrameworkOption(options: CommandOptions, optionName: string, domainSpec: CatalogDomainDefinition, language: string): string | undefined {
  const value = options.values.get(optionName)
  const langSpec = domainSpec.languages[language]!
  if (value === undefined) {
    return domainSpec.defaultFramework !== undefined && langSpec.frameworks[domainSpec.defaultFramework] !== undefined
      ? domainSpec.defaultFramework
      : undefined
  }
  if (value === 'none') return undefined
  if (langSpec.frameworks[value] === undefined) {
    const supported = [...Object.keys(langSpec.frameworks), 'none']
    throw new RuleCastError(`--${optionName} 不受支持：${value}（可选：${supported.join(', ')}）`, { errorCode: 'ARGUMENT_INVALID' })
  }
  return value
}

function detectAgents(projectRoot: string, scope: RuleScope = 'project'): Agent[] {
  const detected: Agent[] = []
  if (scope === 'global') {
    if (existsSync(path.join(projectRoot, '.cursor'))) detected.push('cursor')
    if (existsSync(path.join(projectRoot, '.codex'))) detected.push('codex')
    if (existsSync(path.join(projectRoot, '.claude'))) detected.push('claude')
    if (existsSync(path.join(projectRoot, '.qoder'))) detected.push('qoder')
    if (existsSync(path.join(projectRoot, '.copilot'))) detected.push('vscode')
  } else {
    if (existsSync(path.join(projectRoot, '.cursor'))) detected.push('cursor')
    if (existsSync(path.join(projectRoot, 'AGENTS.md'))) detected.push('codex')
    if (existsSync(path.join(projectRoot, '.claude')) || existsSync(path.join(projectRoot, 'CLAUDE.md'))) detected.push('claude')
    if (existsSync(path.join(projectRoot, '.qoder'))) detected.push('qoder')
    if (existsSync(path.join(projectRoot, '.github/copilot-instructions.md')) || existsSync(path.join(projectRoot, '.github/instructions'))) detected.push('vscode')
  }
  if (detected.length === 0) throw new RuleCastError('未检测到 Agent 痕迹；请显式提供 --agents', { errorCode: 'AGENT_AUTO_EMPTY' })
  return detected
}

async function interactiveConfig(options: CommandOptions, catalog: Catalog): Promise<RuleCastConfig> {
  if (options.flags.has('common') || options.flags.has('frontend') || options.flags.has('backend')) {
    return configFromOptions(options, catalog)
  }
  const rl = createInterface({ input: stdin, output: stdout })
  try {
    const domains = csv(await rl.question('选择领域（common,frontend,backend）：'))
    const modules = csv(await rl.question('选择附加模块（逗号分隔，可空）：'))
    const agents = csv(await rl.question(`选择 Agent（${AGENTS.join(',')}）：`))
    for (const domain of domains) options.flags.add(domain)
    options.values.set('modules', modules.join(','))
    options.values.set('agents', agents.join(','))
    return configFromOptions(options, catalog)
  } finally {
    rl.close()
  }
}

async function authorize(plan: Awaited<ReturnType<typeof prepareCoordination>>['plan'], options: CommandOptions): Promise<void> {
  console.log(formatPlan(plan))
  if (!plan.files.some((file) => file.action !== 'skip')) return
  if (options.yes) return
  if (!process.stdin.isTTY) throw new RuleCastError('无 TTY 写入需要 --yes 确认显示的计划', { exitCode: 2, errorCode: 'CONFIRMATION_REQUIRED' })
  const rl = createInterface({ input: stdin, output: stdout })
  try {
    const answer = await rl.question('执行以上写入计划？[y/N] ')
    if (!/^y(?:es)?$/iu.test(answer.trim())) throw new RuleCastError('用户取消写入', { exitCode: 2, errorCode: 'CANCELLED' })
  } finally {
    rl.close()
  }
}

export function inferModuleId(input: string, catalog: Catalog = loadCatalogSync(), config?: RuleCastConfig): string {
  const ids = catalog.modules.map((module) => module.id)
  const idSet = new Set(ids)
  if (idSet.has(input)) return input

  if (!input.includes('.') && config !== undefined) {
    const enabledCandidates = new Set<string>()
    if (idSet.has(`common.${input}`)) enabledCandidates.add(`common.${input}`)
    if (config.domains.frontend !== undefined && idSet.has(`frontend.${input}`)) {
      enabledCandidates.add(`frontend.${input}`)
    }
    if (config.domains.backend !== undefined) {
      const lang = config.domains.backend.language
      if (input === lang && idSet.has(`backend.${lang}`)) {
        enabledCandidates.add(`backend.${lang}`)
      } else if (config.domains.backend.modules.includes(`backend.${input}`) && !config.domains.backend.modules.includes(input) && idSet.has(`backend.${input}`)) {
        enabledCandidates.add(`backend.${input}`)
      } else if (idSet.has(`backend.${lang}.${input}`)) {
        enabledCandidates.add(`backend.${lang}.${input}`)
      } else if (idSet.has(`backend.${input}`)) {
        enabledCandidates.add(`backend.${input}`)
      }
    }
    if (enabledCandidates.size === 1) return [...enabledCandidates][0]!
    if (enabledCandidates.size > 1) {
      throw new RuleCastError(`模块短名称不唯一，请使用 canonical ID：${[...enabledCandidates].join(', ')}`, { errorCode: 'MODULE_AMBIGUOUS' })
    }
  }

  const matches = ids.filter((id) => id.endsWith(`.${input}`))
  if (matches.length === 1) return matches[0]!
  if (matches.length > 1) {
    if (config !== undefined && config.domains.backend === undefined && matches.every((id) => id.startsWith('backend.'))) {
      return matches[0]!
    }
    if (config !== undefined && config.domains.frontend === undefined && matches.every((id) => id.startsWith('frontend.'))) {
      return matches[0]!
    }
    throw new RuleCastError(`模块短名称不唯一，请使用 canonical ID：${matches.join(', ')}`, { errorCode: 'MODULE_AMBIGUOUS' })
  }
  return input
}

export function addModuleToConfig(config: RuleCastConfig, id: string, catalog: Catalog = loadCatalogSync()): void {
  if (!catalogMap(catalog).has(id)) {
    throw new RuleCastError(`未知模块：${id}`, { errorCode: 'MODULE_UNKNOWN' })
  }
  if (id.startsWith('common.')) {
    config.domains.common ??= { modules: [] }
    config.domains.common.modules = [...new Set([...config.domains.common.modules, shortModuleName(id, undefined, catalog)])].sort()
    return
  }
  if (id.startsWith('frontend.')) {
    if (config.domains.frontend === undefined) throw new RuleCastError('项目未启用 frontend 领域', { errorCode: 'DOMAIN_DISABLED' })
    if (explicitModulesFromConfig(config, catalog).includes(id)) return
    config.domains.frontend.modules = [...new Set([...config.domains.frontend.modules, shortModuleName(id, config.domains.frontend.language, catalog)])].sort()
    return
  }
  if (id.startsWith('backend.')) {
    if (config.domains.backend === undefined) throw new RuleCastError('项目未启用 backend 领域', { errorCode: 'DOMAIN_DISABLED' })
    assertBackendModuleLanguage(id, config.domains.backend.language, catalog)
    if (explicitModulesFromConfig(config, catalog).includes(id)) return
    config.domains.backend.modules = [...new Set([...config.domains.backend.modules, shortModuleName(id, config.domains.backend.language, catalog)])].sort()
    return
  }
  throw new RuleCastError(`未知或不可添加模块：${id}`, { errorCode: 'MODULE_UNKNOWN' })
}

export function removeModuleFromConfig(config: RuleCastConfig, id: string, catalog: Catalog = loadCatalogSync()): boolean {
  if (id.startsWith('common.')) {
    if (config.domains.common === undefined) return false
    const before = config.domains.common.modules.length
    config.domains.common.modules = config.domains.common.modules.filter(
      (module) => normalizeModuleId(module, 'common', undefined, catalog) !== id,
    )
    const changed = before !== config.domains.common.modules.length
    if (config.domains.common.modules.length === 0) {
      if (config.domains.frontend === undefined && config.domains.backend === undefined) {
        throw new RuleCastError('至少保留一个已启用模块或领域', { errorCode: 'CONFIG_INVALID' })
      }
      delete config.domains.common
    }
    return changed
  }
  if (id.startsWith('frontend.')) {
    const domain = config.domains.frontend
    if (domain === undefined) return false
    const before = domain.modules.length
    domain.modules = domain.modules.filter((module) => normalizeModuleId(module, 'frontend', domain.language, catalog) !== id)
    return before !== domain.modules.length
  }
  if (id.startsWith('backend.')) {
    const domain = config.domains.backend
    if (domain === undefined) return false
    const before = domain.modules.length
    domain.modules = domain.modules.filter((module) => normalizeModuleId(module, 'backend', domain.language, catalog) !== id)
    return before !== domain.modules.length
  }
  return false
}

function isProtectedBaseModule(id: string, config: RuleCastConfig, catalog: Catalog): boolean {
  const baseIds = baseModuleIds(catalog)
  if (!baseIds.has(id)) return false
  if (id.startsWith('frontend.') && config.domains.frontend !== undefined) {
    const explicitInList = config.domains.frontend.modules.some(
      (module) => normalizeModuleId(module, 'frontend', config.domains.frontend!.language, catalog) === id,
    )
    if (!explicitInList) return true
  }
  if (id.startsWith('backend.') && config.domains.backend !== undefined) {
    const explicitInList = config.domains.backend.modules.some(
      (module) => normalizeModuleId(module, 'backend', config.domains.backend!.language, catalog) === id,
    )
    if (!explicitInList) return true
  }
  return true
}

function assertBackendModuleLanguage(id: string, configuredLanguage: string, catalog: Catalog): void {
  const rest = id.slice('backend.'.length)
  const firstSegment = rest.split('.')[0]!
  if (catalog.domains.backend.languages[firstSegment] !== undefined && firstSegment !== configuredLanguage) {
    throw new RuleCastError(`模块 ${id} 需要后端语言 ${firstSegment}，当前配置为 ${configuredLanguage}`, { errorCode: 'DOMAIN_LANGUAGE_MISMATCH' })
  }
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
