import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse, stringify } from 'yaml'
import { LingARError } from '../errors.js'
import { AGENTS, type Agent, type DomainSelection, type LingARConfig } from '../types.js'
import { normalizeModuleId } from '../catalog/catalog.js'
import { assertNoSymlinkAncestors } from './safePath.js'

export const CONFIG_PATH = '.lingar/lingar.config.yaml'

export async function readConfig(projectRoot: string): Promise<LingARConfig> {
  const configPath = path.join(projectRoot, CONFIG_PATH)
  try {
    await assertNoSymlinkAncestors(projectRoot, CONFIG_PATH)
    return validateConfig(parse(await readFile(configPath, 'utf8')) as unknown)
  } catch (error) {
    if (error instanceof LingARError) throw error
    throw new LingARError('无法读取或解析 LingAR 配置', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH, cause: error })
  }
}

export function validateConfig(value: unknown): LingARConfig {
  if (!isRecord(value) || value.version !== 1 || value.ruleLanguage !== 'zh-CN' || !isRecord(value.domains)) {
    throw new LingARError('配置必须使用 version: 1、ruleLanguage: zh-CN 和 domains', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH })
  }
  assertKnownKeys(value, ['version', 'ruleLanguage', 'domains', 'agents', 'customRulesDir'], '配置')
  assertKnownKeys(value.domains, ['frontend', 'backend'], 'domains')
  const domains: LingARConfig['domains'] = {}
  if (value.domains.frontend !== undefined) domains.frontend = validateDomain(value.domains.frontend, 'frontend')
  if (value.domains.backend !== undefined) domains.backend = validateDomain(value.domains.backend, 'backend')
  if (domains.frontend === undefined && domains.backend === undefined) throw new LingARError('至少选择 frontend 或 backend', { errorCode: 'CONFIG_INVALID' })
  if (!Array.isArray(value.agents) || value.agents.length === 0 || !value.agents.every((agent) => AGENTS.includes(agent as Agent))) {
    throw new LingARError('agents 必须包含至少一个受支持目标', { errorCode: 'CONFIG_INVALID' })
  }
  if (typeof value.customRulesDir !== 'string' || !isSafeRelativePath(value.customRulesDir)) {
    throw new LingARError('customRulesDir 必须是项目内相对路径', { errorCode: 'CONFIG_INVALID' })
  }
  return {
    version: 1,
    ruleLanguage: 'zh-CN',
    domains,
    agents: [...new Set(value.agents as Agent[])].sort(),
    customRulesDir: value.customRulesDir,
  }
}

export function serializeConfig(config: LingARConfig): string {
  return stringify(config, { lineWidth: 0, sortMapEntries: false })
}

export function explicitModulesFromConfig(config: LingARConfig): string[] {
  const ids: string[] = []
  const frontend = config.domains.frontend
  if (frontend !== undefined) {
    ids.push(frontend.framework === 'vue' ? 'frontend.vue' : 'frontend.typescript')
    ids.push(...frontend.modules.map((module) => normalizeModuleId(module, 'frontend')))
  }
  const backend = config.domains.backend
  if (backend !== undefined) {
    ids.push(backend.framework === 'spring-boot' ? 'backend.java.spring-boot' : 'backend.java')
    ids.push(...backend.modules.map((module) => normalizeModuleId(module, 'backend')))
  }
  return [...new Set(ids)].sort()
}

export function shortModuleName(id: string): string {
  if (id === 'backend.java') return 'java'
  return id.split('.').at(-1)!
}

function validateDomain(value: unknown, domain: 'frontend' | 'backend'): DomainSelection {
  if (!isRecord(value) || typeof value.language !== 'string' || !Array.isArray(value.modules) || !value.modules.every((item) => typeof item === 'string')) {
    throw new LingARError(`domains.${domain} 格式无效`, { errorCode: 'CONFIG_INVALID' })
  }
  assertKnownKeys(value, ['language', 'framework', 'modules'], `domains.${domain}`)
  if (domain === 'frontend' && (value.language !== 'typescript' || value.framework !== 'vue')) throw new LingARError('v1 frontend 必须为 typescript/vue', { errorCode: 'CONFIG_INVALID' })
  if (domain === 'backend' && (value.language !== 'java' || value.framework !== 'spring-boot')) throw new LingARError('v1 backend 必须为 java/spring-boot', { errorCode: 'CONFIG_INVALID' })
  return { language: value.language, framework: value.framework as string, modules: [...new Set(value.modules as string[])].sort() }
}

function assertKnownKeys(value: Record<string, unknown>, allowed: string[], label: string): void {
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key))
  if (unknown.length > 0) throw new LingARError(`${label} 包含未知字段：${unknown.join(', ')}`, { errorCode: 'CONFIG_INVALID' })
}

function isSafeRelativePath(value: string): boolean {
  return value.length > 0 && !path.isAbsolute(value) && !value.split(/[\\/]/).includes('..')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
