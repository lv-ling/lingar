import { access } from 'node:fs/promises'
import path from 'node:path'
import { renderAgentFiles } from '../adapters/adapters.js'
import { loadCatalog, resolveModules } from '../catalog/catalog.js'
import { explicitModulesFromConfig, serializeConfig } from '../config/config.js'
import { LingARError } from '../errors.js'
import { createManifest, MANIFEST_PATH, readManifest } from '../manifest/manifest.js'
import { loadEffectiveRules } from '../rules/rules.js'
import { commitPlan, createPlan } from '../transaction/transaction.js'
import type { CoordinationPlan, LingARConfig, Manifest } from '../types.js'

export async function prepareCoordination(projectRoot: string, config: LingARConfig, options: { allowDependencies: boolean; force?: boolean; allowCatalogUpgrade?: boolean } ): Promise<{ plan: CoordinationPlan; previous?: Manifest; dependencies: string[]; overlaps: string[] }> {
  const catalog = await loadCatalog()
  const previous = await readOptionalManifest(projectRoot)
  if (previous !== undefined && previous.catalog.version !== catalog.version && options.allowCatalogUpgrade !== true) {
    throw new LingARError(`当前 CLI 无法按锁定 catalog ${previous.catalog.version} 重建`, {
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
    throw new LingARError(`需要补齐依赖：${unauthorizedDependencies.join(', ')}；请使用 --with-deps 授权`, {
      errorCode: 'DEPENDENCY_AUTH_REQUIRED',
    })
  }
  const rules = await loadEffectiveRules(projectRoot, config, catalog, resolution.resolved)
  const candidates = renderAgentFiles(config.agents, rules)
  const manifest = createManifest({
    catalogVersion: catalog.version,
    explicitModules: explicit,
    resolvedModules: resolution.resolved,
    agents: config.agents,
    candidates,
  })
  const plan = await createPlan(projectRoot, candidates, manifest, previous, options.force ?? false)
  return { plan, ...(previous === undefined ? {} : { previous }), dependencies: unauthorizedDependencies, overlaps: resolution.overlaps }
}

export async function applyCoordination(projectRoot: string, config: LingARConfig, plan: CoordinationPlan): Promise<{ backupDirectory?: string; changed: number }> {
  return commitPlan(projectRoot, plan, serializeConfig(config))
}

async function readOptionalManifest(projectRoot: string): Promise<Manifest | undefined> {
  try {
    await access(path.join(projectRoot, MANIFEST_PATH))
    return await readManifest(projectRoot)
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') return undefined
    throw error
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
