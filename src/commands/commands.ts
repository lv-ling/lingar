import { stdin, stdout } from 'node:process'
import { existsSync } from 'node:fs'
import { access } from 'node:fs/promises'
import path from 'node:path'
import { baseModuleIds, catalogMap, loadCatalog, loadCatalogSync, normalizeModuleId, resolveModules } from '../catalog/catalog.js'
import { CONFIG_PATH, explicitModulesFromConfig, readConfig, shortModuleName, validateConfig } from '../config/config.js'
import { resolveGlobalRoot } from '../config/projectRoot.js'
import { RuleCastError } from '../errors.js'
import { applyCoordination, prepareCoordination } from '../generation/coordinator.js'
import { MANIFEST_PATH, readManifest } from '../manifest/manifest.js'
import { loadCustomRules } from '../rules/rules.js'
import { formatPlan } from '../transaction/transaction.js'
import { AGENTS, type Agent, type Catalog, type CatalogDomainDefinition, type RuleCastConfig, type RuleScope } from '../types.js'
import {
  confirm,
  multiselect,
  select,
  type MultiSelectOption,
  type PromptInputStream,
  type PromptOutputStream,
} from '../ui/prompts.js'

const MODULE_UNKNOWN_RECOVERY = '请运行 rulecast list 查看可用模块 ID，或在终端直接运行 rulecast add 打开交互式选择菜单。'

const INTERACTIVE_AGENT_ORDER: readonly Agent[] = ['cursor', 'claude', 'codex', 'qoder', 'vscode']

const AGENT_HINTS: Record<Agent, string> = {
  cursor: 'Cursor',
  claude: 'Claude Code',
  codex: 'OpenAI Codex',
  qoder: 'Qoder',
  vscode: 'VS Code / GitHub Copilot',
}

const LANGUAGE_LABELS: Record<string, string> = {
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  java: 'Java',
  go: 'Go',
  python: 'Python',
}

const FRAMEWORK_LABELS: Record<string, string> = {
  vue: 'Vue 3',
  react: 'React',
  nextjs: 'Next.js',
  nuxt: 'Nuxt',
  'spring-boot': 'Spring Boot',
  gin: 'Gin',
  fastapi: 'FastAPI',
}

function formatLanguageLabel(language: string): string {
  return LANGUAGE_LABELS[language] ?? language
}

function formatFrameworkOptionLabel(domain: 'frontend' | 'backend', language: string, framework: string, isDefault: boolean): string {
  const langLabel = formatLanguageLabel(language)
  if (framework === 'none') {
    return domain === 'frontend'
      ? `仅 ${langLabel} 基础（不绑定框架）`
      : `仅 ${langLabel} 语言基线（不绑定框架）`
  }
  const fwLabel = FRAMEWORK_LABELS[framework] ?? framework
  return `${langLabel} + ${fwLabel}${isDefault ? '（推荐）' : ''}`
}

export interface CommandOptions {
  cwd: string
  global?: boolean | undefined
  yes: boolean
  withDeps: boolean
  force: boolean
  values: Map<string, string>
  flags: Set<string>
  positionals: string[]
  stdin?: PromptInputStream | undefined
  stdout?: PromptOutputStream | undefined
  env?: NodeJS.ProcessEnv | undefined
}

function getInput(options: CommandOptions): PromptInputStream {
  return options.stdin ?? stdin
}

function getOutput(options: CommandOptions): PromptOutputStream {
  return options.stdout ?? stdout
}

function isInteractive(options: CommandOptions): boolean {
  return Boolean(getInput(options).isTTY)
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
  const interactive = isInteractive(options)
  const config = interactive ? await interactiveConfig(options, catalog) : configFromOptions(options, catalog)
  const prepared = await prepareCoordination(options.cwd, config, {
    allowDependencies: options.withDeps || interactive,
    force: options.force,
    allowCatalogUpgrade: true,
  })
  printResolution(prepared.dependencies, prepared.overlaps)
  await authorize(prepared.plan, options)
  const result = await applyCoordination(options.cwd, config, prepared.plan)
  printResult(result)
  return 0
}

async function addCommand(options: CommandOptions): Promise<number> {
  const rawInputs = collectMultiArguments(options.values.get('module'), options.positionals)
  const interactive = isInteractive(options)
  if (rawInputs.length === 0 && !interactive) {
    throw new RuleCastError('add 需要模块名或 --module', { errorCode: 'ARGUMENT_REQUIRED' })
  }
  const config = await readConfig(options.cwd, resolveScope(options))
  const catalog = await loadCatalog()
  const allowCatalogUpgrade = await resolveCatalogUpgradeAuth(options, catalog)
  const autoAuthorizeDeps = options.withDeps || interactive

  let targetIds: string[]
  if (rawInputs.length === 0) {
    const explicitSet = new Set(explicitModulesFromConfig(config, catalog))
    const resolvedSet = new Set(resolveModules(catalog, [...explicitSet], true).resolved)
    const baseIds = baseModuleIds(catalog)
    const moduleMap = catalogMap(catalog)
    const availableModules = catalog.modules.filter((module) => {
      if (module.status !== 'stable') return false
      if (explicitSet.has(module.id)) return false
      if (baseIds.has(module.id) && resolvedSet.has(module.id)) return false
      if (module.id.startsWith('backend.') && config.domains.backend !== undefined) {
        if (!isCompatibleBackendLanguage(module.id, config.domains.backend.language, catalog)) return false
      }
      const candidateClosure = resolveModules(catalog, [module.id], true).resolved
      if (hasConflictWithActiveSet(candidateClosure, resolvedSet, moduleMap)) return false
      return true
    })
    if (availableModules.length === 0) {
      console.log('所有可用规则模块均已启用。')
      return 0
    }
    targetIds = await multiselect<string>({
      message: '选择要新增的规则模块（按空格勾选）',
      options: availableModules.map((module) => ({
        value: module.id,
        label: module.id,
        hint: module.description,
      })),
      required: true,
      input: getInput(options),
      output: getOutput(options),
    })
  } else {
    targetIds = rawInputs.map((input) => inferModuleId(input, catalog, config))
  }

  const newlyCreatedDomains = new Set<'frontend' | 'backend'>()
  for (const id of targetIds) {
    addModuleToConfig(config, id, catalog, {
      autoEnableDomain: autoAuthorizeDeps,
      newlyCreatedDomains,
    })
  }

  const prepared = await prepareCoordination(options.cwd, config, {
    allowDependencies: autoAuthorizeDeps,
    force: options.force,
    allowCatalogUpgrade,
  })
  const requestedSet = new Set(targetIds)
  const previousResolved = new Set(prepared.previous?.resolvedModules ?? [])
  const addedDeps = [
    ...new Set([
      ...prepared.dependencies,
      ...prepared.plan.manifest.resolvedModules.filter((id) => !requestedSet.has(id) && !previousResolved.has(id)),
    ]),
  ].sort()
  printResolution(addedDeps, prepared.overlaps)
  await authorize(prepared.plan, options)
  printResult(await applyCoordination(options.cwd, config, prepared.plan))
  return 0
}

async function removeCommand(options: CommandOptions): Promise<number> {
  const rawInputs = collectMultiArguments(options.values.get('module'), options.positionals)
  const interactive = isInteractive(options)
  if (rawInputs.length === 0 && !interactive) {
    throw new RuleCastError('remove 需要模块名或 --module', { errorCode: 'ARGUMENT_REQUIRED' })
  }
  const config = await readConfig(options.cwd, resolveScope(options))
  const catalog = await loadCatalog()
  const allowCatalogUpgrade = await resolveCatalogUpgradeAuth(options, catalog)
  const moduleMap = catalogMap(catalog)

  let targetIds: string[]
  if (rawInputs.length === 0) {
    const explicitIds = explicitModulesFromConfig(config, catalog)
    const removableIds = explicitIds.filter((id) => !isProtectedBaseModule(id, config, catalog))
    if (removableIds.length === 0) {
      console.log('当前没有可移除的显式模块。')
      return 0
    }
    targetIds = await multiselect<string>({
      message: '选择要移除的规则模块（按空格勾选）',
      options: removableIds.map((id) => ({
        value: id,
        label: id,
        hint: moduleMap.get(id)?.description,
      })),
      required: true,
      input: getInput(options),
      output: getOutput(options),
    })
  } else {
    targetIds = rawInputs.map((input) => inferModuleId(input, catalog, config))
  }

  for (const id of targetIds) {
    if (!moduleMap.has(id)) {
      throw new RuleCastError(`未知模块：${id}`, { errorCode: 'MODULE_UNKNOWN', recovery: MODULE_UNKNOWN_RECOVERY })
    }
    if (isProtectedBaseModule(id, config, catalog)) {
      throw new RuleCastError('基础语言/框架不能通过 remove 删除；请重新执行 init 调整领域', { errorCode: 'BASE_MODULE_REMOVE' })
    }
  }

  let anyRemoved = false
  const unchanged: string[] = []
  for (const id of targetIds) {
    if (removeModuleFromConfig(config, id, catalog)) {
      anyRemoved = true
    } else {
      unchanged.push(id)
    }
  }
  if (!anyRemoved) {
    console.log(`模块未显式启用，无变化：${unchanged.join(', ')}`)
    return 0
  }
  resolveModules(catalog, explicitModulesFromConfig(config, catalog), true)
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: options.force, allowCatalogUpgrade })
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
  const [subcommand = 'list', ...restPositionals] = options.positionals
  if (subcommand === 'list') {
    const config = await readConfig(options.cwd, scope)
    for (const agent of AGENTS) console.log(`${config.agents.includes(agent) ? 'enabled' : 'available'}\t${agent}`)
    return 0
  }
  if (subcommand === 'sync') return syncCommand(options, false)
  if (subcommand !== 'add' && subcommand !== 'remove') throw new RuleCastError(`未知 target 子命令：${subcommand}`, { errorCode: 'COMMAND_UNKNOWN' })

  const rawAgents = collectMultiArguments(options.values.get('agent'), restPositionals)
  const interactive = isInteractive(options)
  if (rawAgents.length === 0 && !interactive) {
    throw new RuleCastError('target add/remove 需要受支持的 Agent', { errorCode: 'AGENT_UNKNOWN' })
  }

  let selectedAgents: Agent[]
  const config = await readConfig(options.cwd, scope)
  const catalog = await loadCatalog()
  const allowCatalogUpgrade = await resolveCatalogUpgradeAuth(options, catalog)
  if (rawAgents.length === 0) {
    if (subcommand === 'add') {
      const unenabled = INTERACTIVE_AGENT_ORDER.filter((agent) => !config.agents.includes(agent))
      if (unenabled.length === 0) {
        console.log('所有受支持的 Agent 均已启用。')
        return 0
      }
      selectedAgents = await multiselect<Agent>({
        message: '选择要新增的目标 AI 编辑器 / Agent',
        options: unenabled.map((agent) => ({
          value: agent,
          label: agent,
          hint: AGENT_HINTS[agent],
        })),
        required: true,
        input: getInput(options),
        output: getOutput(options),
      })
    } else {
      selectedAgents = await multiselect<Agent>({
        message: '选择要移除的目标 AI 编辑器 / Agent',
        options: config.agents.map((agent) => ({
          value: agent,
          label: agent,
          hint: AGENT_HINTS[agent],
        })),
        required: true,
        input: getInput(options),
        output: getOutput(options),
      })
    }
  } else {
    if (!rawAgents.every((item) => AGENTS.includes(item as Agent))) {
      throw new RuleCastError('target add/remove 需要受支持的 Agent', { errorCode: 'AGENT_UNKNOWN' })
    }
    selectedAgents = rawAgents as Agent[]
  }

  if (subcommand === 'add') {
    config.agents = [...new Set([...config.agents, ...selectedAgents])].sort()
  } else {
    const removeSet = new Set<Agent>(selectedAgents)
    config.agents = config.agents.filter((item) => !removeSet.has(item))
  }
  if (config.agents.length === 0) throw new RuleCastError('至少保留一个目标 Agent', { errorCode: 'AGENT_REQUIRED' })
  const prepared = await prepareCoordination(options.cwd, config, { allowDependencies: true, force: options.force, allowCatalogUpgrade })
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
    if (!catalogMap(catalog).has(resolvedId)) {
      throw new RuleCastError(`未知模块：${resolvedId}`, { errorCode: 'MODULE_UNKNOWN', recovery: MODULE_UNKNOWN_RECOVERY })
    }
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

async function promptOrResolveDomainLanguage(
  enabled: boolean,
  options: CommandOptions,
  optionName: string,
  message: string,
  domainSpec: CatalogDomainDefinition,
  input: PromptInputStream,
  output: PromptOutputStream,
): Promise<string> {
  if (!enabled || options.values.has(optionName)) {
    return resolveLanguageOption(options, optionName, domainSpec)
  }
  const languageKeys = Object.keys(domainSpec.languages)
  if (languageKeys.length <= 1) {
    return domainSpec.defaultLanguage
  }
  const picked = await select<string>({
    message,
    options: languageKeys.map((lang) => ({
      value: lang,
      label: `${formatLanguageLabel(lang)}${lang === domainSpec.defaultLanguage ? '（推荐）' : ''}`,
    })),
    initialValue: domainSpec.defaultLanguage,
    input,
    output,
  })
  options.values.set(optionName, picked)
  return picked
}

async function promptDomainFramework(
  domain: 'frontend' | 'backend',
  language: string,
  domainSpec: CatalogDomainDefinition,
  message: string,
  input: PromptInputStream,
  output: PromptOutputStream,
): Promise<string> {
  const langSpec = domainSpec.languages[language]!
  const frameworkKeys = Object.keys(langSpec.frameworks)
  if (frameworkKeys.length === 0) return 'none'
  const defaultFw = domainSpec.defaultFramework !== undefined && langSpec.frameworks[domainSpec.defaultFramework] !== undefined
    ? domainSpec.defaultFramework
    : frameworkKeys[0]!
  return select<string>({
    message,
    options: [
      ...frameworkKeys.map((fw) => ({
        value: fw,
        label: formatFrameworkOptionLabel(domain, language, fw, fw === defaultFw),
      })),
      {
        value: 'none',
        label: formatFrameworkOptionLabel(domain, language, 'none', false),
      },
    ],
    initialValue: defaultFw,
    input,
    output,
  })
}

function probeAgents(projectRoot: string, scope: RuleScope = 'project'): Agent[] {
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
  return detected
}

function detectAgents(projectRoot: string, scope: RuleScope = 'project'): Agent[] {
  const detected = probeAgents(projectRoot, scope)
  if (detected.length === 0) throw new RuleCastError('未检测到 Agent 痕迹；请显式提供 --agents', { errorCode: 'AGENT_AUTO_EMPTY' })
  return detected
}

async function promptTargetAgents(options: CommandOptions): Promise<Agent[]> {
  const detected = probeAgents(options.cwd, resolveScope(options))
  const preselected = new Set<Agent>(detected.length > 0 ? detected : ['cursor'])
  return multiselect<Agent>({
    message: '选择要生成的目标 AI 编辑器 / Agent',
    options: INTERACTIVE_AGENT_ORDER.map((agent) => ({
      value: agent,
      label: agent,
      hint: AGENT_HINTS[agent],
      selected: preselected.has(agent),
    })),
    required: true,
    input: getInput(options),
    output: getOutput(options),
  })
}

async function interactiveConfig(options: CommandOptions, catalog: Catalog): Promise<RuleCastConfig> {
  const input = getInput(options)
  const output = getOutput(options)

  if (options.flags.has('common') || options.flags.has('frontend') || options.flags.has('backend')) {
    if (!options.values.has('agents')) {
      const pickedAgents = await promptTargetAgents(options)
      options.values.set('agents', pickedAgents.join(','))
    }
    return configFromOptions(options, catalog)
  }

  validateFixedOption(options, 'rule-language', 'zh-CN')

  // Step 1: Scope selection when neither -g/--global nor --cwd was explicitly supplied
  const explicitGlobal = options.global === true || options.flags.has('global')
  const explicitCwd = options.values.has('cwd')
  if (!explicitGlobal && !explicitCwd) {
    const globalHomeRoot = await resolveGlobalRoot(options.env)
    const pickedScope = await select<RuleScope>({
      message: '选择规则初始化范围',
      options: [
        { value: 'project', label: `当前项目（${options.cwd}）` },
        { value: 'global', label: `全局用户目录（${globalHomeRoot}）` },
      ],
      initialValue: 'project',
      input,
      output,
    })
    if (pickedScope === 'global') {
      if (options.values.has('frontend-root') || options.values.has('backend-root')) {
        throw new RuleCastError('全局模式不支持 --frontend-root 或 --backend-root 子目录范围', { errorCode: 'ARGUMENT_INVALID' })
      }
      options.global = true
      options.flags.add('global')
      options.cwd = globalHomeRoot
    }
  }

  // Step 2: Domains selection
  const frontendLangHints = Object.keys(catalog.domains.frontend.languages).map(formatLanguageLabel).join('/')
  const frontendFwHints = Object.keys(catalog.domains.frontend.languages[catalog.domains.frontend.defaultLanguage]?.frameworks ?? {})
    .map((fw) => FRAMEWORK_LABELS[fw] ?? fw)
    .join('/')
  const backendLangHints = Object.keys(catalog.domains.backend.languages).map(formatLanguageLabel).join('/')
  const backendFwHints = Object.keys(catalog.domains.backend.languages[catalog.domains.backend.defaultLanguage]?.frameworks ?? {})
    .map((fw) => FRAMEWORK_LABELS[fw] ?? fw)
    .join('/')

  const selectedDomains = await multiselect<'common' | 'frontend' | 'backend'>({
    message: '选择要启用的规则领域',
    options: [
      { value: 'common', label: '通用基线 (common)', hint: '密钥脱敏、外部输入校验、Git 提交规范', selected: true },
      { value: 'frontend', label: '前端领域 (frontend)', hint: `${frontendLangHints}${frontendFwHints ? `、${frontendFwHints}` : ''}、请求、样式与交互` },
      { value: 'backend', label: '后端领域 (backend)', hint: `${backendLangHints}${backendFwHints ? `、${backendFwHints}` : ''}、数据访问、缓存与安全契约` },
    ],
    required: true,
    input,
    output,
  })
  const useCommon = selectedDomains.includes('common')
  const useFrontend = selectedDomains.includes('frontend')
  const useBackend = selectedDomains.includes('backend')

  // Step 3: Language & Framework per selected domain (driven by catalog.domains metadata)
  const frontendLanguage = await promptOrResolveDomainLanguage(useFrontend, options, 'frontend-language', '选择前端语言', catalog.domains.frontend, input, output)
  if (useFrontend && !options.values.has('frontend-framework')) {
    const pickedFrontendFw = await promptDomainFramework('frontend', frontendLanguage, catalog.domains.frontend, '选择前端技术栈', input, output)
    options.values.set('frontend-framework', pickedFrontendFw)
  }

  const backendLanguage = await promptOrResolveDomainLanguage(useBackend, options, 'backend-language', '选择后端语言', catalog.domains.backend, input, output)
  if (useBackend && !options.values.has('backend-framework')) {
    const pickedBackendFw = await promptDomainFramework('backend', backendLanguage, catalog.domains.backend, '选择后端技术栈', input, output)
    options.values.set('backend-framework', pickedBackendFw)
  }

  // Step 4: Modules selection
  if (!options.values.has('modules')) {
    const frontendFramework = useFrontend
      ? resolveFrameworkOption(options, 'frontend-framework', catalog.domains.frontend, frontendLanguage)
      : undefined
    const backendFramework = useBackend
      ? resolveFrameworkOption(options, 'backend-framework', catalog.domains.backend, backendLanguage)
      : undefined

    const baseIds = baseModuleIds(catalog)
    const frontendLangSpec = catalog.domains.frontend.languages[frontendLanguage]!
    const activeFrontendFwId = frontendFramework === undefined ? undefined : frontendLangSpec.frameworks[frontendFramework]
    const activeFrontendFwClosure = activeFrontendFwId === undefined
      ? new Set<string>()
      : new Set(resolveModules(catalog, [activeFrontendFwId], true).resolved)
    const disabledFrontendFwIds = new Set(
      Object.values(frontendLangSpec.frameworks).filter((fwId) => !activeFrontendFwClosure.has(fwId)),
    )

    const backendLangSpec = catalog.domains.backend.languages[backendLanguage]!
    const activeBackendFwId = backendFramework === undefined ? undefined : backendLangSpec.frameworks[backendFramework]
    const activeBackendFwClosure = activeBackendFwId === undefined
      ? new Set<string>()
      : new Set(resolveModules(catalog, [activeBackendFwId], true).resolved)
    const disabledBackendFwIds = new Set(
      Object.values(backendLangSpec.frameworks).filter((fwId) => !activeBackendFwClosure.has(fwId)),
    )

    const moduleMap = catalogMap(catalog)
    const moduleOptions: MultiSelectOption<string>[] = []
    for (const module of catalog.modules) {
      if (module.status !== 'stable') continue
      if (useCommon && module.id.startsWith('common.')) {
        moduleOptions.push({ value: module.id, label: module.id, hint: module.description, selected: true })
      } else if (useFrontend && module.id.startsWith('frontend.') && !baseIds.has(module.id)) {
        const closure = resolveModules(catalog, [module.id], true).resolved
        if (!closure.some((dep) => disabledFrontendFwIds.has(dep)) && !hasConflictWithActiveSet(closure, activeFrontendFwClosure, moduleMap)) {
          moduleOptions.push({ value: module.id, label: module.id, hint: module.description })
        }
      } else if (useBackend && module.id.startsWith('backend.') && !baseIds.has(module.id)) {
        if (!isCompatibleBackendLanguage(module.id, backendLanguage, catalog)) continue
        const closure = resolveModules(catalog, [module.id], true).resolved
        if (!closure.some((dep) => disabledBackendFwIds.has(dep)) && !hasConflictWithActiveSet(closure, activeBackendFwClosure, moduleMap)) {
          moduleOptions.push({ value: module.id, label: module.id, hint: module.description })
        }
      }
    }

    const pickedModules = moduleOptions.length > 0
      ? await multiselect<string>({
          message: '选择要安装的规则模块（按空格勾选）',
          options: moduleOptions,
          required: !useFrontend && !useBackend,
          input,
          output,
        })
      : []

    if (pickedModules.some((id) => id.startsWith('common.'))) options.flags.add('common')
    if (useFrontend) options.flags.add('frontend')
    if (useBackend) options.flags.add('backend')
    options.values.set('modules', pickedModules.join(','))
  } else {
    for (const domain of selectedDomains) options.flags.add(domain)
  }

  // Step 5: Target Agents selection
  if (!options.values.has('agents')) {
    const pickedAgents = await promptTargetAgents(options)
    options.values.set('agents', pickedAgents.join(','))
  }

  return configFromOptions(options, catalog)
}

async function resolveCatalogUpgradeAuth(options: CommandOptions, catalog: Catalog): Promise<boolean> {
  const scope = resolveScope(options)
  const hasManifest = await access(path.join(options.cwd, MANIFEST_PATH)).then(() => true, () => false)
  if (!hasManifest) return false
  const previous = await readManifest(options.cwd, scope)
  if (previous.catalog.version === catalog.version) return false
  if (!isInteractive(options)) {
    throw new RuleCastError(`当前 CLI 无法按锁定 catalog ${previous.catalog.version} 重建`, {
      exitCode: 2,
      errorCode: 'CATALOG_VERSION_MISMATCH',
      recovery: '使用匹配版本的 CLI，或显式执行 update。',
    })
  }
  const confirmed = await confirm({
    message: `当前目录 catalog 锁为 ${previous.catalog.version}（当前 CLI 为 ${catalog.version}），是否随本次操作同步升级？`,
    initialValue: true,
    input: getInput(options),
    output: getOutput(options),
  })
  if (!confirmed) {
    throw new RuleCastError(`当前 CLI 无法按锁定 catalog ${previous.catalog.version} 重建`, {
      exitCode: 2,
      errorCode: 'CATALOG_VERSION_MISMATCH',
      recovery: '使用匹配版本的 CLI，或显式执行 update。',
    })
  }
  return true
}

async function authorize(plan: Awaited<ReturnType<typeof prepareCoordination>>['plan'], options: CommandOptions): Promise<void> {
  console.log(formatPlan(plan))
  if (!plan.files.some((file) => file.action !== 'skip')) return
  if (options.yes) return
  if (!isInteractive(options)) {
    throw new RuleCastError('无 TTY 写入需要 --yes 确认显示的计划', { exitCode: 2, errorCode: 'CONFIRMATION_REQUIRED' })
  }
  const confirmed = await confirm({
    message: '确认执行以上写入计划？',
    initialValue: true,
    input: getInput(options),
    output: getOutput(options),
  })
  if (!confirmed) {
    throw new RuleCastError('用户取消操作', { exitCode: 2, errorCode: 'CANCELLED' })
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

function inferDomainAutoInit(
  id: string,
  domain: 'frontend' | 'backend',
  catalog: Catalog,
): { language: string; framework?: string | undefined; isFrameworkModule: boolean } {
  const domainSpec = catalog.domains[domain]
  let language = domainSpec.defaultLanguage
  if (domain === 'backend') {
    const firstSegment = id.slice('backend.'.length).split('.')[0]!
    if (domainSpec.languages[firstSegment] !== undefined) {
      language = firstSegment
    }
  } else {
    for (const [langKey, langSpec] of Object.entries(domainSpec.languages)) {
      if (langSpec.moduleId === id || Object.values(langSpec.frameworks).includes(id)) {
        language = langKey
        break
      }
    }
  }

  const langSpec = domainSpec.languages[language]!
  const directMatch = Object.entries(langSpec.frameworks).find(([, fwModuleId]) => fwModuleId === id)
  if (directMatch !== undefined) {
    return { language, framework: directMatch[0], isFrameworkModule: true }
  }
  const closure = new Set(resolveModules(catalog, [id], true).resolved)
  const matchedFrameworks = Object.entries(langSpec.frameworks).filter(([, fwModuleId]) => closure.has(fwModuleId))
  let requiredFramework: string | undefined
  let maxDepth = -1
  for (const [fwKey, fwModuleId] of matchedFrameworks) {
    const depth = resolveModules(catalog, [fwModuleId], true).resolved.length
    if (depth > maxDepth) {
      maxDepth = depth
      requiredFramework = fwKey
    }
  }
  return { language, framework: requiredFramework, isFrameworkModule: false }
}

function hasConflictWithActiveSet(
  candidateClosure: string[],
  activeSet: Set<string>,
  moduleMap: Map<string, Catalog['modules'][number]>,
): boolean {
  for (const candidateId of candidateClosure) {
    const candidateModule = moduleMap.get(candidateId)
    if (candidateModule?.conflicts.some((conflictId) => activeSet.has(conflictId)) === true) return true
  }
  for (const activeId of activeSet) {
    const activeModule = moduleMap.get(activeId)
    if (activeModule?.conflicts.some((conflictId) => candidateClosure.includes(conflictId)) === true) return true
  }
  return false
}

export function addModuleToConfig(
  config: RuleCastConfig,
  id: string,
  catalog: Catalog = loadCatalogSync(),
  options: { autoEnableDomain?: boolean | undefined; newlyCreatedDomains?: Set<'frontend' | 'backend'> | undefined } = {},
): void {
  if (!catalogMap(catalog).has(id)) {
    throw new RuleCastError(`未知模块：${id}`, { errorCode: 'MODULE_UNKNOWN', recovery: MODULE_UNKNOWN_RECOVERY })
  }
  if (id.startsWith('common.')) {
    config.domains.common ??= { modules: [] }
    config.domains.common.modules = [...new Set([...config.domains.common.modules, shortModuleName(id, undefined, catalog)])].sort()
    return
  }
  if (id.startsWith('frontend.')) {
    const autoEnable = options.autoEnableDomain === true
    if (config.domains.frontend === undefined) {
      if (!autoEnable) throw new RuleCastError('项目未启用 frontend 领域', { errorCode: 'DOMAIN_DISABLED' })
      const inferred = inferDomainAutoInit(id, 'frontend', catalog)
      config.domains.frontend = {
        language: inferred.language,
        ...(inferred.framework === undefined ? {} : { framework: inferred.framework }),
        modules: [],
      }
      options.newlyCreatedDomains?.add('frontend')
    } else if (autoEnable && config.domains.frontend.framework === undefined) {
      const inferred = inferDomainAutoInit(id, 'frontend', catalog)
      if (inferred.framework !== undefined && (inferred.isFrameworkModule || options.newlyCreatedDomains?.has('frontend') === true)) {
        config.domains.frontend.framework = inferred.framework
      }
    }
    if (explicitModulesFromConfig(config, catalog).includes(id)) return
    config.domains.frontend.modules = [...new Set([...config.domains.frontend.modules, shortModuleName(id, config.domains.frontend.language, catalog)])].sort()
    return
  }
  if (id.startsWith('backend.')) {
    const autoEnable = options.autoEnableDomain === true
    if (config.domains.backend === undefined) {
      if (!autoEnable) throw new RuleCastError('项目未启用 backend 领域', { errorCode: 'DOMAIN_DISABLED' })
      const inferred = inferDomainAutoInit(id, 'backend', catalog)
      config.domains.backend = {
        language: inferred.language,
        ...(inferred.framework === undefined ? {} : { framework: inferred.framework }),
        modules: [],
      }
      options.newlyCreatedDomains?.add('backend')
    } else if (autoEnable && config.domains.backend.framework === undefined) {
      const inferred = inferDomainAutoInit(id, 'backend', catalog)
      if (inferred.framework !== undefined && (inferred.isFrameworkModule || options.newlyCreatedDomains?.has('backend') === true)) {
        config.domains.backend.framework = inferred.framework
      }
    }
    assertBackendModuleLanguage(id, config.domains.backend.language, catalog)
    if (explicitModulesFromConfig(config, catalog).includes(id)) return
    config.domains.backend.modules = [...new Set([...config.domains.backend.modules, shortModuleName(id, config.domains.backend.language, catalog)])].sort()
    return
  }
  throw new RuleCastError(`未知或不可添加模块：${id}`, { errorCode: 'MODULE_UNKNOWN', recovery: MODULE_UNKNOWN_RECOVERY })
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

function isCompatibleBackendLanguage(id: string, configuredLanguage: string, catalog: Catalog): boolean {
  const rest = id.slice('backend.'.length)
  const firstSegment = rest.split('.')[0]!
  return catalog.domains.backend.languages[firstSegment] === undefined || firstSegment === configuredLanguage
}

function assertBackendModuleLanguage(id: string, configuredLanguage: string, catalog: Catalog): void {
  const rest = id.slice('backend.'.length)
  const firstSegment = rest.split('.')[0]!
  if (catalog.domains.backend.languages[firstSegment] !== undefined && firstSegment !== configuredLanguage) {
    throw new RuleCastError(`模块 ${id} 需要后端语言 ${firstSegment}，当前配置为 ${configuredLanguage}`, { errorCode: 'DOMAIN_LANGUAGE_MISMATCH' })
  }
}

function collectMultiArguments(flagValue: string | undefined, positionals: string[]): string[] {
  const combined = [
    ...(flagValue === undefined ? [] : csv(flagValue)),
    ...positionals.flatMap((item) => csv(item)),
  ]
  return [...new Set(combined)]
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
