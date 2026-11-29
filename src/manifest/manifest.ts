import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { RuleCastError } from '../errors.js'
import { AGENTS, type Agent, type CandidateFile, type Manifest, type RuleScope } from '../types.js'
import { assertNoSymlinkAncestors } from '../config/safePath.js'
import { VERSION } from '../version.js'

export const MANIFEST_PATH = '.rulecast/manifest.json'
const SUPPORTED_GENERATOR_NAMES = new Set(['rulecast', 'rulecast-cli'])

export function sha256(content: string): string {
  const normalized = content.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n')
  return `sha256:${createHash('sha256').update(normalized, 'utf8').digest('hex')}`
}

export async function readManifest(projectRoot: string, expectedScope?: RuleScope): Promise<Manifest> {
  try {
    await assertNoSymlinkAncestors(projectRoot, MANIFEST_PATH)
    const manifest = validateManifest(JSON.parse(await readFile(path.join(projectRoot, MANIFEST_PATH), 'utf8')) as unknown)
    if (expectedScope !== undefined) assertManifestScope(manifest, expectedScope)
    return manifest
  } catch (error) {
    if (error instanceof RuleCastError) throw error
    throw new RuleCastError('无法读取或解析 manifest', { errorCode: 'MANIFEST_INVALID', path: MANIFEST_PATH, cause: error })
  }
}

export function assertManifestScope(manifest: Pick<Manifest, 'scope'>, expectedScope: RuleScope): void {
  const actualScope: RuleScope = manifest.scope ?? 'project'
  if (actualScope !== expectedScope) {
    throw new RuleCastError(
      expectedScope === 'global'
        ? '目标目录的 manifest 属于项目作用域，不能使用 --global 操作'
        : '目标目录的 manifest 属于全局作用域（scope: global），请使用 --global (-g) 操作',
      { errorCode: 'CONFIG_INVALID', path: MANIFEST_PATH },
    )
  }
}

export function createManifest(options: { scope?: RuleScope; catalogVersion: string; explicitModules: string[]; resolvedModules: string[]; agents: Agent[]; candidates: CandidateFile[] }): Manifest {
  return {
    schemaVersion: 1,
    ...(options.scope === 'global' ? { scope: 'global' } : {}),
    generator: { name: 'rulecast', version: VERSION },
    catalog: { version: options.catalogVersion },
    explicitModules: [...options.explicitModules].sort(),
    resolvedModules: [...options.resolvedModules].sort(),
    agents: [...options.agents].sort(),
    files: options.candidates.map((file) => ({
      path: file.path,
      kind: file.kind,
      owners: [...file.owners].sort(),
      sources: [...file.sources].sort(),
      hash: sha256(file.content),
    })).sort((a, b) => a.path.localeCompare(b.path, 'en')),
  }
}

export function serializeManifest(manifest: Manifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`
}

export function validateManifest(value: unknown): Manifest {
  if (
    !isRecord(value)
    || value.schemaVersion !== 1
    || (value.scope !== undefined && value.scope !== 'project' && value.scope !== 'global')
    || !isRecord(value.generator)
    || typeof value.generator.name !== 'string'
    || !SUPPORTED_GENERATOR_NAMES.has(value.generator.name)
    || typeof value.generator.version !== 'string'
    || !isRecord(value.catalog)
    || typeof value.catalog.version !== 'string'
    || !Array.isArray(value.files)
  ) {
    throw new RuleCastError('manifest schema 无效', { errorCode: 'MANIFEST_INVALID', path: MANIFEST_PATH })
  }
  const manifest = value as unknown as Manifest
  if (!Array.isArray(manifest.explicitModules) || !Array.isArray(manifest.resolvedModules) || !Array.isArray(manifest.agents) || !manifest.agents.every((agent) => AGENTS.includes(agent))) {
    throw new RuleCastError('manifest 模块或 Agent 字段无效', { errorCode: 'MANIFEST_INVALID', path: MANIFEST_PATH })
  }
  const paths = new Set<string>()
  for (const file of manifest.files) {
    if (paths.has(file.path) || path.isAbsolute(file.path) || file.path.split('/').includes('..') || !/^sha256:[a-f0-9]{64}$/u.test(file.hash)) {
      throw new RuleCastError(`manifest 文件记录无效：${file.path}`, { errorCode: 'MANIFEST_INVALID', path: MANIFEST_PATH })
    }
    paths.add(file.path)
  }
  return {
    ...manifest,
    generator: { name: 'rulecast', version: value.generator.version },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
