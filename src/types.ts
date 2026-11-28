export const AGENTS = ['cursor', 'codex', 'claude', 'qoder', 'vscode'] as const

export type Agent = (typeof AGENTS)[number]
export type FileKind = 'exclusive' | 'managed-block'
export type RuleScope = 'project' | 'global'

export interface CommonSelection {
  modules: string[]
}

export interface DomainSelection {
  language: string
  framework?: string
  root?: string
  modules: string[]
}

export interface RuleCastConfig {
  version: 1
  scope?: RuleScope
  ruleLanguage: 'zh-CN'
  domains: {
    common?: CommonSelection
    frontend?: DomainSelection
    backend?: DomainSelection
  }
  agents: Agent[]
  customRulesDir: string
}

export interface CatalogLanguageDefinition {
  moduleId: string
  frameworks: Record<string, string>
}

export interface CatalogDomainDefinition {
  defaultLanguage: string
  defaultFramework?: string
  languages: Record<string, CatalogLanguageDefinition>
}

export interface CatalogDomains {
  frontend: CatalogDomainDefinition
  backend: CatalogDomainDefinition
}

export interface CatalogModule {
  id: string
  version: string
  status: 'stable' | 'experimental' | 'planned'
  rulePath?: string
  rules?: CatalogRuleDefinition[]
  requires: string[]
  conflicts: string[]
  overlaps: string[]
  globs?: string[]
  description: string
}

export interface CatalogRuleDefinition {
  topic: string
  rulePath: string
  globs: string[]
  description: string
}

export interface ResolvedCatalogRule {
  id: string
  rulePath: string
  globs: string[]
  description: string
}

export interface Catalog {
  version: string
  domains: CatalogDomains
  modules: CatalogModule[]
}

export interface RuleSource {
  id: string
  title: string
  description: string
  globs: string[]
  content: string
  source: string
  custom: boolean
}

export interface CandidateFile {
  path: string
  kind: FileKind
  owners: Agent[]
  sources: string[]
  content: string
}

export interface ManifestFile {
  path: string
  kind: FileKind
  owners: Agent[]
  sources: string[]
  hash: string
}

export interface Manifest {
  schemaVersion: 1
  scope?: RuleScope
  generator: { name: 'rulecast'; version: string }
  catalog: { version: string }
  explicitModules: string[]
  resolvedModules: string[]
  agents: Agent[]
  files: ManifestFile[]
}

export type PlanAction = 'add' | 'modify' | 'delete' | 'skip'

export interface PlannedFile {
  path: string
  action: PlanAction
  kind: FileKind
  candidate?: CandidateFile
  previous?: ManifestFile
  finalContent?: string
}

export interface CoordinationPlan {
  files: PlannedFile[]
  manifest: Manifest
}
