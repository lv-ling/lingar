import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'yaml'
import { RULES_ROOT, catalogMap, loadCatalogSync, resolveCatalogRules } from '../catalog/catalog.js'
import { RuleCastError } from '../errors.js'
import type { Catalog, RuleCastConfig, RuleSource } from '../types.js'
import { assertNoSymlinkAncestors } from '../config/safePath.js'

export async function loadEffectiveRules(projectRoot: string, config: RuleCastConfig, catalog: Catalog, resolvedModules: string[]): Promise<RuleSource[]> {
  const modules = catalogMap(catalog)
  const frontendRoot = config.domains.frontend?.root
  const backendRoot = config.domains.backend?.root

  const officialGroups = await Promise.all(resolvedModules.map(async (moduleId): Promise<RuleSource[]> => {
    const module = modules.get(moduleId)
    if (!module) throw new RuleCastError(`锁定模块不存在：${moduleId}`, { errorCode: 'CATALOG_VERSION_MISMATCH' })
    const domainRoot = moduleId.startsWith('frontend.') ? frontendRoot : moduleId.startsWith('backend.') ? backendRoot : undefined
    return Promise.all(resolveCatalogRules(module).map(async (rule): Promise<RuleSource> => {
      const filePath = path.join(RULES_ROOT, rule.rulePath)
      let content: string
      try {
        content = normalizeText(await readFile(filePath, 'utf8'))
      } catch (error) {
        throw new RuleCastError(`官方规则正文缺失：${rule.id}`, { errorCode: 'CATALOG_INVALID', path: rule.rulePath, cause: error })
      }
      return {
        id: rule.id,
        title: firstHeading(content) ?? rule.id,
        description: rule.description,
        globs: scopeGlobs(rule.globs, domainRoot),
        content,
        source: `${rule.id}@${catalog.version}`,
        custom: false,
      }
    }))
  }))
  const official = officialGroups.flat()
  const custom = await loadCustomRules(projectRoot, config.customRulesDir, catalog)
  const byTopic = new Map<string, RuleSource>()
  for (const rule of official) byTopic.set(topicKey(rule.id), rule)
  for (const rule of custom) byTopic.set(topicKey(rule.id), rule)
  return [...byTopic.values()].sort(compareRules)
}

export async function loadCustomRules(projectRoot: string, relativeDirectory: string, catalog: Catalog = loadCatalogSync()): Promise<RuleSource[]> {
  await assertNoSymlinkAncestors(projectRoot, relativeDirectory)
  const root = path.resolve(projectRoot, relativeDirectory)
  if (!isWithin(projectRoot, root)) throw new RuleCastError('自定义规则目录逃逸项目根', { errorCode: 'CUSTOM_PATH_ESCAPE', path: relativeDirectory })
  let files: string[]
  try {
    files = await walkMarkdown(root)
  } catch (error) {
    if (isMissing(error)) return []
    throw error
  }
  const rules = await Promise.all(files.map((file) => parseCustomRule(root, file, catalog)))
  const ids = new Set<string>()
  for (const rule of rules) {
    if (ids.has(rule.id)) throw new RuleCastError(`自定义规则 ID 重复：${rule.id}`, { errorCode: 'CUSTOM_DUPLICATE_ID' })
    ids.add(rule.id)
  }
  return rules.sort(compareRules)
}

async function parseCustomRule(root: string, file: string, catalog: Catalog): Promise<RuleSource> {
  const relative = path.relative(root, file).split(path.sep).join('/')
  const text = await readFile(file, 'utf8')
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/u.exec(text.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n'))
  if (!match) throw new RuleCastError('自定义规则缺少合法 frontmatter', { errorCode: 'CUSTOM_FRONTMATTER', path: relative })
  const metadata = parse(match[1]!) as unknown
  if (!isRecord(metadata) || typeof metadata.id !== 'string' || typeof metadata.title !== 'string' || typeof metadata.description !== 'string' || !Array.isArray(metadata.globs) || metadata.globs.length === 0 || !metadata.globs.every((glob) => typeof glob === 'string' && glob.length > 0)) {
    throw new RuleCastError('自定义规则 frontmatter 必须包含 id/title/description/globs', { errorCode: 'CUSTOM_FRONTMATTER', path: relative })
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/u.test(path.basename(relative))) throw new RuleCastError('自定义规则文件名必须为 kebab-case', { errorCode: 'CUSTOM_PATH', path: relative })
  const expectedPrefix = customIdPrefix(relative, catalog)
  if (metadata.id !== expectedPrefix && !metadata.id.startsWith(`${expectedPrefix}.`)) throw new RuleCastError(`规则 ID 必须匹配目录前缀 ${expectedPrefix}`, { errorCode: 'CUSTOM_ID_PATH', path: relative })
  for (const glob of metadata.globs) {
    if (path.isAbsolute(glob) || glob.split(/[\\/]/).includes('..')) throw new RuleCastError('自定义规则 glob 不得为绝对路径或逃逸项目根', { errorCode: 'CUSTOM_GLOB', path: relative })
  }
  return {
    id: metadata.id,
    title: metadata.title,
    description: metadata.description,
    globs: metadata.globs,
    content: normalizeText(match[2]!),
    source: relative,
    custom: true,
  }
}

export function customIdPrefix(relative: string, catalog: Catalog = loadCatalogSync()): string {
  const parts = relative.split('/')
  parts.pop()
  if (parts.length === 0 || !parts.every(isKebabCase)) {
    throw new RuleCastError('自定义规则目录名必须为合法 kebab-case', { errorCode: 'CUSTOM_PATH', path: relative })
  }
  if (parts[0] === 'common') return 'custom.common'
  if (parts[0] === 'frontend' && parts.length >= 2) {
    if (parts[1] === 'shared') {
      if (parts[2] === undefined) throw new RuleCastError('frontend/shared 下必须指定技术目录', { errorCode: 'CUSTOM_PATH', path: relative })
      return `custom.frontend.${parts[2]}`
    }
    if (parts.length >= 3) {
      if (parts[2] === 'core') return `custom.frontend.${parts[1]}`
      if (catalog.modules.some((module) => module.id === `frontend.${parts[2]}`)) return `custom.frontend.${parts[2]}`
    }
    return `custom.frontend.${parts[1]}`
  }
  if (parts[0] === 'backend' && parts.length >= 2) {
    if (parts[1] === 'shared') {
      if (parts[2] === undefined) throw new RuleCastError('backend/shared 下必须指定技术目录', { errorCode: 'CUSTOM_PATH', path: relative })
      return `custom.backend.${parts[2]}`
    }
    const language = parts[1]!
    if (parts[2] !== undefined && parts[2] !== 'general' && parts[2] !== 'core') {
      return `custom.backend.${language}.${parts[2]}`
    }
    return `custom.backend.${language}`
  }
  throw new RuleCastError('自定义规则必须位于 common、frontend 或 backend 范围', { errorCode: 'CUSTOM_PATH', path: relative })
}

function scopeGlobs(globs: string[], domainRoot: string | undefined): string[] {
  if (domainRoot === undefined) return globs
  return globs.map((glob) => (glob.startsWith(`${domainRoot}/`) ? glob : `${domainRoot}/${glob}`))
}

function isKebabCase(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(value)
}

async function walkMarkdown(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const fullPath = path.join(root, entry.name)
    if (entry.isSymbolicLink()) throw new RuleCastError('自定义规则目录不允许符号链接', { errorCode: 'CUSTOM_SYMLINK', path: fullPath })
    if (entry.isDirectory()) files.push(...await walkMarkdown(fullPath))
    else if (entry.isFile() && entry.name.endsWith('.md')) files.push(fullPath)
  }
  return files
}

function firstHeading(content: string): string | undefined {
  return /^# (.+)$/mu.exec(content)?.[1]
}

function topicKey(id: string): string {
  return id.replace(/^custom\./u, '')
}

function compareRules(a: RuleSource, b: RuleSource): number {
  return a.id.localeCompare(b.id, 'en')
}

function normalizeText(text: string): string {
  return `${text.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n').trimEnd()}\n`
}

function isWithin(root: string, candidate: string): boolean {
  const relative = path.relative(path.resolve(root), candidate)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMissing(error: unknown): boolean {
  return isRecord(error) && error.code === 'ENOENT'
}
