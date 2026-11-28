import { access, readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'yaml'
import { renderAgentFiles } from '../adapters/adapters.js'
import { loadCatalog, resolveModules } from '../catalog/catalog.js'
import { assertConfigScope, CONFIG_PATH, explicitModulesFromConfig, serializeConfig } from '../config/config.js'
import { assertNoSymlinkAncestors } from '../config/safePath.js'
import { RuleCastError } from '../errors.js'
import { assertManifestScope, createManifest, MANIFEST_PATH, readManifest } from '../manifest/manifest.js'
import { loadEffectiveRules } from '../rules/rules.js'
import { commitPlan, createPlan } from '../transaction/transaction.js'
import type { CoordinationPlan, RuleCastConfig, Manifest, RuleScope } from '../types.js'

export async function prepareCoordination(projectRoot: string, config: RuleCastConfig, options: { allowDependencies: boolean; force?: boolean; allowCatalogUpgrade?: boolean } ): Promise<{ plan: CoordinationPlan; previous?: Manifest; dependencies: string[]; overlaps: string[] }> {
  const scope: RuleScope = config.scope ?? 'project'
  await assertExistingConfigScope(projectRoot, scope)
  const catalog = await loadCatalog()
  const previous = await readOptionalManifest(projectRoot, scope)
  if (previous !== undefined && previous.catalog.version !== catalog.version && options.allowCatalogUpgrade !== true) {
    throw new RuleCastError(`当前 CLI 无法按锁定 catalog ${previous.catalog.version} 重建`, {
      exitCode: 2,
      errorCode: 'CATALOG_VERSION_MISMATCH',
      recovery: '使用匹配版本的 CLI，或显式执行 update。',
    })
  }
  const explicit = explicitModulesFromConfig(config, catalog)
  const resolution = resolveModules(catalog, explicit, true)
  const previouslyResolved = new Set(previous?.resolvedModules ?? [])
  const unauthorizedDependencies = resolution.addedDependencies.filter((dependency) => !previouslyResolved.has(dependency))
  if (!options.allowDependencies && unauthorizedDependencies.length > 0) {
    throw new RuleCastError(`需要补齐依赖：${unauthorizedDependencies.join(', ')}；请使用 --with-deps 授权`, {
      errorCode: 'DEPENDENCY_AUTH_REQUIRED',
    })
  }
  const rules = await loadEffectiveRules(projectRoot, config, catalog, resolution.resolved)
  const candidates = renderAgentFiles(config.agents, rules, scope)
  const manifest = createManifest({
    ...(scope === 'global' ? { scope: 'global' } : {}),
    catalogVersion: catalog.version,
    explicitModules: explicit,
    resolvedModules: resolution.resolved,
    agents: config.agents,
    candidates,
  })
  const plan = await createPlan(projectRoot, candidates, manifest, previous, options.force ?? false)
  return { plan, ...(previous === undefined ? {} : { previous }), dependencies: unauthorizedDependencies, overlaps: resolution.overlaps }
}

export async function applyCoordination(projectRoot: string, config: RuleCastConfig, plan: CoordinationPlan): Promise<{ backupDirectory?: string; changed: number }> {
  return commitPlan(projectRoot, plan, serializeConfig(config))
}

async function assertExistingConfigScope(projectRoot: string, expectedScope: RuleScope): Promise<void> {
  const configPath = path.join(projectRoot, CONFIG_PATH)
  try {
    await access(configPath)
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') return
    throw error
  }
  try {
    await assertNoSymlinkAncestors(projectRoot, CONFIG_PATH)
    const raw = parse(await readFile(configPath, 'utf8')) as unknown
    if (!isRecord(raw)) {
      throw new RuleCastError('无法读取或解析 RuleCast 配置', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH })
    }
    if (raw.scope !== undefined && raw.scope !== 'project' && raw.scope !== 'global') {
      throw new RuleCastError('配置 scope 只能为 project 或 global', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH })
    }
    assertConfigScope({ ...(raw.scope === undefined ? {} : { scope: raw.scope as RuleScope }) }, expectedScope)
  } catch (error) {
    if (error instanceof RuleCastError) throw error
    throw new RuleCastError('无法读取或解析 RuleCast 配置', { errorCode: 'CONFIG_INVALID', path: CONFIG_PATH, cause: error })
  }
}

async function readOptionalManifest(projectRoot: string, expectedScope: RuleScope): Promise<Manifest | undefined> {
  try {
    await access(path.join(projectRoot, MANIFEST_PATH))
    const manifest = await readManifest(projectRoot)
    assertManifestScope(manifest, expectedScope)
    return manifest
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') return undefined
    throw error
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
