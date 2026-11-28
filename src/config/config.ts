import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse, stringify } from 'yaml'
import { RuleCastError } from '../errors.js'
import { AGENTS, type Agent, type Catalog, type CommonSelection, type DomainSelection, type RuleCastConfig, type RuleScope } from '../types.js'
import { loadCatalog, loadCatalogSync, normalizeModuleId } from '../catalog/catalog.js'
import { assertNoSymlinkAncestors } from './safePath.js'

export const CONFIG_PATH = '.rulecast/rulecast.config.yaml'

export async function readConfig(projectRoot: string, expectedScope: RuleScope = 'project'): Promise<RuleCastConfig> {
  const configPath = path.join(projectRoot, CONFIG_PATH)
  try {
    await assertNoSymlinkAncestors(projectRoot, CONFIG_PATH)
    const catalog = await loadCatalog()
    const config = validateConfig(parse(await readFile(configPath, 'utf8')) as unknown, catalog)
    assertConfigScope(config, expectedScope)
    return config
  } catch (error) {
    if (error instanceof RuleCastError) throw error
    throw new RuleCastError('无法读取或解析 RuleCast 配置', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH, cause: error })
  }
}

export function assertConfigScope(config: Pick<RuleCastConfig, 'scope'>, expectedScope: RuleScope): void {
  const actualScope: RuleScope = config.scope ?? 'project'
  if (actualScope !== expectedScope) {
    throw new RuleCastError(
      expectedScope === 'global'
        ? '目标目录的配置属于项目作用域，不能使用 --global 操作'
        : '目标目录的配置属于全局作用域（scope: global），请使用 --global (-g) 操作',
      { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH },
    )
  }
}

export function validateConfig(value: unknown, catalog: Catalog = loadCatalogSync()): RuleCastConfig {
  if (!isRecord(value) || value.version !== 1 || value.ruleLanguage !== 'zh-CN' || !isRecord(value.domains)) {
    throw new RuleCastError('配置必须使用 version: 1、ruleLanguage: zh-CN 和 domains', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH })
  }
  assertKnownKeys(value, ['version', 'scope', 'ruleLanguage', 'domains', 'agents', 'customRulesDir'], '配置')
  if (value.scope !== undefined && value.scope !== 'project' && value.scope !== 'global') {
    throw new RuleCastError('配置 scope 只能为 project 或 global', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH })
  }
  const scope = value.scope as RuleScope | undefined
  assertKnownKeys(value.domains, ['common', 'frontend', 'backend'], 'domains')
  const domains: RuleCastConfig['domains'] = {}
  if (value.domains.common !== undefined) domains.common = validateCommon(value.domains.common, catalog)
  if (value.domains.frontend !== undefined) domains.frontend = validateDomain(value.domains.frontend, 'frontend', catalog)
  if (value.domains.backend !== undefined) domains.backend = validateDomain(value.domains.backend, 'backend', catalog)
  if (scope === 'global' && (domains.frontend?.root !== undefined || domains.backend?.root !== undefined)) {
    throw new RuleCastError('全局配置不支持 domains.<domain>.root 子目录范围', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH })
  }
  if (domains.common === undefined && domains.frontend === undefined && domains.backend === undefined) {
    throw new RuleCastError('至少选择 common、frontend 或 backend 之一', { errorCode: 'CONFIG_INVALID' })
  }
  if (domains.frontend === undefined && domains.backend === undefined && domains.common !== undefined && domains.common.modules.length === 0) {
    throw new RuleCastError('仅启用 common 领域时必须至少选择一个模块', { errorCode: 'CONFIG_INVALID' })
  }
  if (!Array.isArray(value.agents) || value.agents.length === 0 || !value.agents.every((agent) => AGENTS.includes(agent as Agent))) {
    throw new RuleCastError('agents 必须包含至少一个受支持目标', { errorCode: 'CONFIG_INVALID' })
  }
  if (typeof value.customRulesDir !== 'string' || !isSafeRelativePath(value.customRulesDir)) {
    throw new RuleCastError('customRulesDir 必须是项目内相对路径', { errorCode: 'CONFIG_INVALID' })
  }
  return {
    version: 1,
    ...(scope === undefined ? {} : { scope }),
    ruleLanguage: 'zh-CN',
    domains,
    agents: [...new Set(value.agents as Agent[])].sort(),
    customRulesDir: value.customRulesDir,
  }
}

export function serializeConfig(config: RuleCastConfig): string {
  return stringify(config, { lineWidth: 0, sortMapEntries: false })
}

export function explicitModulesFromConfig(config: RuleCastConfig, catalog: Catalog = loadCatalogSync()): string[] {
  const ids: string[] = []
  if (config.domains.common !== undefined) {
    ids.push(...config.domains.common.modules.map((module) => normalizeModuleId(module, 'common', undefined, catalog)))
  }
  const frontend = config.domains.frontend
  if (frontend !== undefined) {
    const langSpec = catalog.domains.frontend.languages[frontend.language]
    if (langSpec !== undefined) {
      ids.push(frontend.framework !== undefined ? langSpec.frameworks[frontend.framework]! : langSpec.moduleId)
    }
    ids.push(...frontend.modules.map((module) => normalizeModuleId(module, 'frontend', frontend.language, catalog)))
  }
  const backend = config.domains.backend
  if (backend !== undefined) {
    const langSpec = catalog.domains.backend.languages[backend.language]
    if (langSpec !== undefined) {
      ids.push(backend.framework !== undefined ? langSpec.frameworks[backend.framework]! : langSpec.moduleId)
    }
    ids.push(...backend.modules.map((module) => normalizeModuleId(module, 'backend', backend.language, catalog)))
  }
  return [...new Set(ids)].sort()
}

export function shortModuleName(id: string, language?: string, catalog: Catalog = loadCatalogSync()): string {
  if (id.startsWith('common.')) return id.slice('common.'.length)
  if (id.startsWith('frontend.')) return id.slice('frontend.'.length)
  if (id.startsWith('backend.')) {
    const rest = id.slice('backend.'.length)
    if (!rest.includes('.')) {
      if (catalog.domains.backend.languages[rest] !== undefined) return rest
      const lang = language ?? catalog.domains.backend.defaultLanguage
      const hasLanguageBinding = catalog.modules.some((module) => module.id === `backend.${lang}.${rest}`)
      return hasLanguageBinding ? id : rest
    }
    const dotIndex = rest.indexOf('.')
    const modLang = rest.slice(0, dotIndex)
    const modName = rest.slice(dotIndex + 1)
    const targetLang = language ?? modLang
    return modLang === targetLang ? modName : id
  }
  return id
}

function validateCommon(value: unknown, catalog: Catalog): CommonSelection {
  if (!isRecord(value) || !Array.isArray(value.modules) || !value.modules.every((item) => typeof item === 'string' && item.trim().length > 0)) {
    throw new RuleCastError('domains.common 格式无效', { errorCode: 'CONFIG_INVALID' })
  }
  assertKnownKeys(value, ['modules'], 'domains.common')
  const normalized = (value.modules as string[]).map((item) => {
    const id = normalizeModuleId(item, 'common', undefined, catalog)
    return id.startsWith('common.') ? shortModuleName(id, undefined, catalog) : item
  })
  return { modules: [...new Set(normalized)].sort() }
}

function validateDomain(value: unknown, domain: 'frontend' | 'backend', catalog: Catalog): DomainSelection {
  if (!isRecord(value) || typeof value.language !== 'string' || !Array.isArray(value.modules) || !value.modules.every((item) => typeof item === 'string' && item.trim().length > 0)) {
    throw new RuleCastError(`domains.${domain} 格式无效`, { errorCode: 'CONFIG_INVALID' })
  }
  assertKnownKeys(value, ['language', 'framework', 'root', 'modules'], `domains.${domain}`)
  const domainSpec = catalog.domains[domain]
  const langSpec = domainSpec.languages[value.language]
  if (langSpec === undefined) {
    throw new RuleCastError(`domains.${domain}.language 不受支持：${value.language}`, { errorCode: 'CONFIG_INVALID' })
  }
  let framework: string | undefined
  if (value.framework !== undefined && value.framework !== 'none') {
    if (typeof value.framework !== 'string' || langSpec.frameworks[value.framework] === undefined) {
      throw new RuleCastError(`domains.${domain}.framework 不受支持：${String(value.framework)}`, { errorCode: 'CONFIG_INVALID' })
    }
    framework = value.framework
  }
  const root = value.root === undefined ? undefined : normalizeDomainRoot(value.root, `domains.${domain}`)
  const language = value.language
  const modules = [...new Set((value.modules as string[]).map((item) => {
    const id = normalizeModuleId(item, domain, language, catalog)
    const expectedPrefix = `${domain}.`
    return id.startsWith(expectedPrefix) ? shortModuleName(id, language, catalog) : item
  }))].sort()
  return {
    language,
    ...(framework === undefined ? {} : { framework }),
    ...(root === undefined ? {} : { root }),
    modules,
  }
}

function normalizeDomainRoot(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new RuleCastError(`${label}.root 必须是安全的项目内相对 POSIX 路径`, { errorCode: 'CONFIG_INVALID' })
  }
  const trimmed = value.replace(/\/+$/u, '')
  if (
    trimmed.length === 0
    || value.startsWith('/')
    || path.isAbsolute(trimmed)
    || value.includes('\\')
    || trimmed.split('/').some((segment) => segment.length === 0 || segment === '.' || segment === '..')
  ) {
    throw new RuleCastError(`${label}.root 必须是安全的项目内相对 POSIX 路径`, { errorCode: 'CONFIG_INVALID' })
  }
  return trimmed
}

function assertKnownKeys(value: Record<string, unknown>, allowed: string[], label: string): void {
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key))
  if (unknown.length > 0) throw new RuleCastError(`${label} 包含未知字段：${unknown.join(', ')}`, { errorCode: 'CONFIG_INVALID' })
}

function isSafeRelativePath(value: string): boolean {
  return value.length > 0 && !path.isAbsolute(value) && !value.split(/[\\/]/).includes('..')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
