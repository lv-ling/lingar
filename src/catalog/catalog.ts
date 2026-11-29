import { readFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { RuleCastError } from '../errors.js'
import type {
  Catalog,
  CatalogDomainDefinition,
  CatalogDomains,
  CatalogLanguageDefinition,
  CatalogModule,
  ResolvedCatalogRule,
} from '../types.js'

const adjacentRulesRoot = fileURLToPath(new URL('../rules/', import.meta.url))
const sourceRulesRoot = fileURLToPath(new URL('../../rules/', import.meta.url))
export const RULES_ROOT = existsSync(path.join(adjacentRulesRoot, 'catalog.json')) ? adjacentRulesRoot : sourceRulesRoot
const CATALOG_PATH = path.join(RULES_ROOT, 'catalog.json')

let cachedCatalog: Catalog | undefined
let catalogPromise: Promise<Catalog> | undefined

export function loadCatalogSync(): Catalog {
  cachedCatalog ??= validateCatalog(JSON.parse(readFileSync(CATALOG_PATH, 'utf8')) as unknown)
  return cachedCatalog
}

export function loadCatalog(): Promise<Catalog> {
  if (cachedCatalog !== undefined) return Promise.resolve(cachedCatalog)
  catalogPromise ??= readFile(CATALOG_PATH, 'utf8').then((text) => {
    cachedCatalog = validateCatalog(JSON.parse(text) as unknown)
    return cachedCatalog
  })
  return catalogPromise
}

export function validateCatalog(value: unknown): Catalog {
  if (!isRecord(value) || typeof value.version !== 'string' || !isRecord(value.domains) || !Array.isArray(value.modules)) {
    throw new RuleCastError('官方规则目录格式无效', { errorCode: 'CATALOG_INVALID' })
  }
  const modules = value.modules as CatalogModule[]
  const ids = new Set<string>()
  const ruleIds = new Set<string>()
  for (const module of modules) {
    if (!isValidModuleBase(module) || ids.has(module.id)) {
      throw new RuleCastError('官方规则目录包含无效或重复模块 ID', { errorCode: 'CATALOG_INVALID' })
    }
    ids.add(module.id)
    const definitions = resolveCatalogRules(module)
    for (const definition of definitions) {
      if (ruleIds.has(definition.id)) throw new RuleCastError(`官方规则 ID 重复：${definition.id}`, { errorCode: 'CATALOG_INVALID' })
      ruleIds.add(definition.id)
    }
  }
  for (const module of modules) {
    for (const dependency of module.requires) {
      if (!ids.has(dependency)) throw new RuleCastError(`模块 ${module.id} 的依赖不存在：${dependency}`, { errorCode: 'CATALOG_INVALID' })
    }
  }
  const domains = validateCatalogDomains(value.domains, ids)
  return { version: value.version, domains, modules }
}

export function catalogMap(catalog: Catalog): Map<string, CatalogModule> {
  return new Map(catalog.modules.map((module) => [module.id, module]))
}

export function baseModuleIds(catalog: Catalog = loadCatalogSync()): Set<string> {
  const ids = new Set<string>()
  for (const domain of [catalog.domains.frontend, catalog.domains.backend]) {
    for (const language of Object.values(domain.languages)) {
      ids.add(language.moduleId)
      for (const frameworkModuleId of Object.values(language.frameworks)) {
        ids.add(frameworkModuleId)
      }
    }
  }
  return ids
}

export function resolveCatalogRules(module: CatalogModule): ResolvedCatalogRule[] {
  const hasSingle = typeof module.rulePath === 'string' || module.globs !== undefined
  const hasMultiple = module.rules !== undefined
  if (hasSingle === hasMultiple) throw new RuleCastError(`模块 ${module.id} 必须且只能使用 rulePath/globs 或 rules`, { errorCode: 'CATALOG_INVALID' })
  if (hasMultiple) {
    if (!Array.isArray(module.rules) || module.rules.length === 0) throw new RuleCastError(`模块 ${module.id} 的 rules 不能为空`, { errorCode: 'CATALOG_INVALID' })
    const topics = new Set<string>()
    return module.rules.map((rule) => {
      if (!isRecord(rule) || typeof rule.topic !== 'string' || !isKebabCase(rule.topic) || topics.has(rule.topic) || typeof rule.rulePath !== 'string' || !isSafeRulePath(rule.rulePath) || !isStringArray(rule.globs) || rule.globs.length === 0 || typeof rule.description !== 'string' || rule.description.length === 0) {
        throw new RuleCastError(`模块 ${module.id} 包含无效或重复的规则定义`, { errorCode: 'CATALOG_INVALID' })
      }
      topics.add(rule.topic)
      return { id: `${module.id}.${rule.topic}`, rulePath: rule.rulePath, globs: rule.globs, description: rule.description }
    })
  }
  if (typeof module.rulePath !== 'string' || !isSafeRulePath(module.rulePath) || !isStringArray(module.globs) || module.globs.length === 0) {
    throw new RuleCastError(`模块 ${module.id} 的 rulePath/globs 无效`, { errorCode: 'CATALOG_INVALID' })
  }
  return [{ id: module.id, rulePath: module.rulePath, globs: module.globs, description: module.description }]
}

export function normalizeModuleId(
  input: string,
  domain?: 'common' | 'frontend' | 'backend',
  language?: string,
  catalog: Catalog = loadCatalogSync(),
): string {
  if (input.includes('.')) return input
  if (domain === 'common') return `common.${input}`
  if (domain === 'frontend') return `frontend.${input}`
  if (domain === 'backend') {
    const ids = new Set(catalog.modules.map((module) => module.id))
    const lang = language ?? catalog.domains.backend.defaultLanguage
    if (input === lang && ids.has(`backend.${lang}`)) return `backend.${lang}`
    if (ids.has(`backend.${lang}.${input}`)) return `backend.${lang}.${input}`
    if (ids.has(`backend.${input}`)) return `backend.${input}`
    return `backend.${lang}.${input}`
  }
  return input
}

export function resolveModules(catalog: Catalog, explicit: string[], allowDependencies: boolean): { resolved: string[]; addedDependencies: string[]; overlaps: string[] } {
  const modules = catalogMap(catalog)
  const explicitSet = new Set(explicit)
  const resolved = new Set<string>()
  const visiting = new Set<string>()

  const visit = (id: string): void => {
    const module = modules.get(id)
    if (!module) {
      throw new RuleCastError(`未知模块：${id}`, {
        errorCode: 'MODULE_UNKNOWN',
        recovery: '请运行 rulecast list 查看可用模块 ID，或在终端直接运行 rulecast add 打开交互式选择菜单。',
      })
    }
    if (visiting.has(id)) throw new RuleCastError(`模块依赖存在循环：${id}`, { errorCode: 'MODULE_CYCLE' })
    if (resolved.has(id)) return
    visiting.add(id)
    for (const dependency of module.requires) visit(dependency)
    visiting.delete(id)
    resolved.add(id)
  }

  for (const id of [...explicitSet].sort()) visit(id)
  const addedDependencies = [...resolved].filter((id) => !explicitSet.has(id)).sort()
  if (addedDependencies.length > 0 && !allowDependencies) {
    throw new RuleCastError(`需要补齐依赖：${addedDependencies.join(', ')}；请使用 --with-deps 授权`, {
      errorCode: 'DEPENDENCY_AUTH_REQUIRED',
    })
  }

  for (const id of resolved) {
    const module = modules.get(id)!
    const conflict = module.conflicts.find((candidate) => resolved.has(candidate))
    if (conflict) throw new RuleCastError(`模块互斥：${id} 与 ${conflict}`, { errorCode: 'MODULE_CONFLICT' })
  }

  const overlaps = [...resolved].flatMap((id) => modules.get(id)!.overlaps.filter((other) => resolved.has(other)).map((other) => `${id} ↔ ${other}`))
  return { resolved: [...resolved], addedDependencies, overlaps: [...new Set(overlaps)].sort() }
}

function validateCatalogDomains(value: Record<string, unknown>, moduleIds: Set<string>): CatalogDomains {
  const keys = Object.keys(value)
  if (keys.length !== 2 || !isRecord(value.frontend) || !isRecord(value.backend)) {
    throw new RuleCastError('官方规则目录 domains 定义无效', { errorCode: 'CATALOG_INVALID' })
  }
  return {
    frontend: validateCatalogDomain(value.frontend, 'frontend', moduleIds),
    backend: validateCatalogDomain(value.backend, 'backend', moduleIds),
  }
}

function validateCatalogDomain(value: Record<string, unknown>, name: string, moduleIds: Set<string>): CatalogDomainDefinition {
  if (typeof value.defaultLanguage !== 'string' || !isRecord(value.languages)) {
    throw new RuleCastError(`官方规则目录 domains.${name} 定义无效`, { errorCode: 'CATALOG_INVALID' })
  }
  const languages: Record<string, CatalogLanguageDefinition> = {}
  for (const [langKey, rawLang] of Object.entries(value.languages)) {
    if (!isKebabCase(langKey) || !isRecord(rawLang) || typeof rawLang.moduleId !== 'string' || !moduleIds.has(rawLang.moduleId) || !isRecord(rawLang.frameworks)) {
      throw new RuleCastError(`官方规则目录 domains.${name}.languages.${langKey} 定义无效`, { errorCode: 'CATALOG_INVALID' })
    }
    const frameworks: Record<string, string> = {}
    for (const [fwKey, fwModuleId] of Object.entries(rawLang.frameworks)) {
      if (!isKebabCase(fwKey) || typeof fwModuleId !== 'string' || !moduleIds.has(fwModuleId)) {
        throw new RuleCastError(`官方规则目录 domains.${name}.languages.${langKey}.frameworks.${fwKey} 定义无效`, { errorCode: 'CATALOG_INVALID' })
      }
      frameworks[fwKey] = fwModuleId
    }
    languages[langKey] = { moduleId: rawLang.moduleId, frameworks }
  }
  const defaultLangSpec = languages[value.defaultLanguage]
  if (defaultLangSpec === undefined) {
    throw new RuleCastError(`官方规则目录 domains.${name}.defaultLanguage 不存在`, { errorCode: 'CATALOG_INVALID' })
  }
  let defaultFramework: string | undefined
  if (value.defaultFramework !== undefined) {
    if (typeof value.defaultFramework !== 'string' || defaultLangSpec.frameworks[value.defaultFramework] === undefined) {
      throw new RuleCastError(`官方规则目录 domains.${name}.defaultFramework 无效`, { errorCode: 'CATALOG_INVALID' })
    }
    defaultFramework = value.defaultFramework
  }
  return {
    defaultLanguage: value.defaultLanguage,
    ...(defaultFramework === undefined ? {} : { defaultFramework }),
    languages,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidModuleBase(value: unknown): value is CatalogModule {
  if (!isRecord(value)) return false
  return typeof value.id === 'string'
    && /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/u.test(value.id)
    && typeof value.version === 'string'
    && ['stable', 'experimental', 'planned'].includes(String(value.status))
    && isStringArray(value.requires)
    && isStringArray(value.conflicts)
    && isStringArray(value.overlaps)
    && typeof value.description === 'string'
    && value.description.length > 0
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isKebabCase(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(value)
}

function isSafeRulePath(value: string): boolean {
  const segments = value.split('/')
  return value.length > 3
    && value.endsWith('.md')
    && !path.isAbsolute(value)
    && !value.includes('\\')
    && segments.every((segment) => segment.length > 0 && segment !== '.' && segment !== '..')
}
