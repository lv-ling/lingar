import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { LingARError } from '../errors.js'
import type { Catalog, CatalogModule, ResolvedCatalogRule } from '../types.js'

const adjacentRulesRoot = fileURLToPath(new URL('../rules/', import.meta.url))
const sourceRulesRoot = fileURLToPath(new URL('../../rules/', import.meta.url))
export const RULES_ROOT = existsSync(path.join(adjacentRulesRoot, 'catalog.json')) ? adjacentRulesRoot : sourceRulesRoot
const CATALOG_PATH = path.join(RULES_ROOT, 'catalog.json')

let catalogPromise: Promise<Catalog> | undefined

export function loadCatalog(): Promise<Catalog> {
  catalogPromise ??= readFile(CATALOG_PATH, 'utf8').then((text) => validateCatalog(JSON.parse(text) as unknown))
  return catalogPromise
}

function validateCatalog(value: unknown): Catalog {
  if (!isRecord(value) || typeof value.version !== 'string' || !Array.isArray(value.modules)) {
    throw new LingARError('官方规则目录格式无效', { errorCode: 'CATALOG_INVALID' })
  }
  const modules = value.modules as CatalogModule[]
  const ids = new Set<string>()
  const ruleIds = new Set<string>()
  for (const module of modules) {
    if (!isValidModuleBase(module) || ids.has(module.id)) {
      throw new LingARError('官方规则目录包含无效或重复模块 ID', { errorCode: 'CATALOG_INVALID' })
    }
    ids.add(module.id)
    const definitions = resolveCatalogRules(module)
    for (const definition of definitions) {
      if (ruleIds.has(definition.id)) throw new LingARError(`官方规则 ID 重复：${definition.id}`, { errorCode: 'CATALOG_INVALID' })
      ruleIds.add(definition.id)
    }
  }
  for (const module of modules) {
    for (const dependency of module.requires) {
      if (!ids.has(dependency)) throw new LingARError(`模块 ${module.id} 的依赖不存在：${dependency}`, { errorCode: 'CATALOG_INVALID' })
    }
  }
  return { version: value.version, modules }
}

export function catalogMap(catalog: Catalog): Map<string, CatalogModule> {
  return new Map(catalog.modules.map((module) => [module.id, module]))
}

export function resolveCatalogRules(module: CatalogModule): ResolvedCatalogRule[] {
  const hasSingle = typeof module.rulePath === 'string' || module.globs !== undefined
  const hasMultiple = module.rules !== undefined
  if (hasSingle === hasMultiple) throw new LingARError(`模块 ${module.id} 必须且只能使用 rulePath/globs 或 rules`, { errorCode: 'CATALOG_INVALID' })
  if (hasMultiple) {
    if (!Array.isArray(module.rules) || module.rules.length === 0) throw new LingARError(`模块 ${module.id} 的 rules 不能为空`, { errorCode: 'CATALOG_INVALID' })
    const topics = new Set<string>()
    return module.rules.map((rule) => {
      if (!isRecord(rule) || typeof rule.topic !== 'string' || !isKebabCase(rule.topic) || topics.has(rule.topic) || typeof rule.rulePath !== 'string' || !isSafeRulePath(rule.rulePath) || !isStringArray(rule.globs) || rule.globs.length === 0 || typeof rule.description !== 'string' || rule.description.length === 0) {
        throw new LingARError(`模块 ${module.id} 包含无效或重复的规则定义`, { errorCode: 'CATALOG_INVALID' })
      }
      topics.add(rule.topic)
      return { id: `${module.id}.${rule.topic}`, rulePath: rule.rulePath, globs: rule.globs, description: rule.description }
    })
  }
  if (typeof module.rulePath !== 'string' || !isSafeRulePath(module.rulePath) || !isStringArray(module.globs) || module.globs.length === 0) {
    throw new LingARError(`模块 ${module.id} 的 rulePath/globs 无效`, { errorCode: 'CATALOG_INVALID' })
  }
  return [{ id: module.id, rulePath: module.rulePath, globs: module.globs, description: module.description }]
}

export function normalizeModuleId(input: string, domain?: 'frontend' | 'backend'): string {
  if (input.includes('.')) return input
  if (domain === 'frontend') return `frontend.${input}`
  if (domain === 'backend') return input === 'java' ? 'backend.java' : `backend.java.${input}`
  return input
}

export function resolveModules(catalog: Catalog, explicit: string[], allowDependencies: boolean): { resolved: string[]; addedDependencies: string[]; overlaps: string[] } {
  const modules = catalogMap(catalog)
  const explicitSet = new Set(explicit)
  const resolved = new Set<string>()
  const visiting = new Set<string>()

  const visit = (id: string): void => {
    const module = modules.get(id)
    if (!module) throw new LingARError(`未知模块：${id}`, { errorCode: 'MODULE_UNKNOWN' })
    if (visiting.has(id)) throw new LingARError(`模块依赖存在循环：${id}`, { errorCode: 'MODULE_CYCLE' })
    if (resolved.has(id)) return
    visiting.add(id)
    for (const dependency of module.requires) visit(dependency)
    visiting.delete(id)
    resolved.add(id)
  }

  for (const id of [...explicitSet].sort()) visit(id)
  const addedDependencies = [...resolved].filter((id) => !explicitSet.has(id)).sort()
  if (addedDependencies.length > 0 && !allowDependencies) {
    throw new LingARError(`需要补齐依赖：${addedDependencies.join(', ')}；请使用 --with-deps 授权`, {
      errorCode: 'DEPENDENCY_AUTH_REQUIRED',
    })
  }

  for (const id of resolved) {
    const module = modules.get(id)!
    const conflict = module.conflicts.find((candidate) => resolved.has(candidate))
    if (conflict) throw new LingARError(`模块互斥：${id} 与 ${conflict}`, { errorCode: 'MODULE_CONFLICT' })
  }

  const overlaps = [...resolved].flatMap((id) => modules.get(id)!.overlaps.filter((other) => resolved.has(other)).map((other) => `${id} ↔ ${other}`))
  return { resolved: [...resolved], addedDependencies, overlaps: [...new Set(overlaps)].sort() }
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
