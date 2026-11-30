import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { renderAgentFiles } from '../../src/adapters/adapters.js'
import { loadCatalog, resolveCatalogRules, resolveModules, RULES_ROOT } from '../../src/catalog/catalog.js'
import type { RuleSource } from '../../src/types.js'

test('every official rule has reviewable structure, concrete examples, and no redundant checklist', async () => {
  const catalog = await loadCatalog()
  const definitions = catalog.modules.flatMap(resolveCatalogRules)

  assert.ok(definitions.length >= 69)
  assert.equal(new Set(definitions.map((rule) => rule.id)).size, definitions.length)
  assert.equal(new Set(definitions.map((rule) => rule.rulePath)).size, definitions.length)

  for (const definition of definitions) {
    assert.ok(
      definition.globs.every((glob) => !glob.includes('{') && !glob.includes('}')),
      `${definition.id} must expand brace globs for cross-agent compatibility`,
    )
    const content = await readFile(path.join(RULES_ROOT, definition.rulePath), 'utf8')
    assert.match(content, /^# \S+/u, definition.id)
    assert.match(content, /^## 适用范围$/mu, definition.id)
    assert.match(content, /^## 正确示例$/mu, definition.id)
    assert.match(content, /^## 反例$/mu, definition.id)
    assert.doesNotMatch(content, /^## 自检清单$/mu, `${definition.id} should not contain redundant checklist`)
    assert.ok(content.length >= 350, `${definition.id} is too short (${content.length})`)
  }
})

test('shared frontend and shared backend rules remain framework-neutral and language-neutral', async () => {
  const catalog = await loadCatalog()
  const sharedBackend = catalog.modules
    .filter((module) => module.id === 'backend.redis' || module.id === 'backend.openapi')
    .flatMap(resolveCatalogRules)

  assert.equal(sharedBackend.length, 6)
  for (const definition of sharedBackend) {
    assert.ok(definition.rulePath.startsWith('backend/shared/'), definition.rulePath)
    const content = await readFile(path.join(RULES_ROOT, definition.rulePath), 'utf8')
    assert.doesNotMatch(content, /```java/u, `${definition.id} should use language-neutral examples`)
  }

  const sharedFrontend = catalog.modules
    .flatMap(resolveCatalogRules)
    .filter((definition) => definition.rulePath.startsWith('frontend/shared/'))
  assert.ok(sharedFrontend.length >= 9)
  for (const definition of sharedFrontend) {
    const content = await readFile(path.join(RULES_ROOT, definition.rulePath), 'utf8')
    assert.doesNotMatch(content, /@vitejs\/plugin-vue/u, `${definition.id} must not hardcode Vue Vite plugin`)
    assert.doesNotMatch(content, /```vue/u, `${definition.id} should use framework-neutral code blocks`)
  }
})

test('realistic full-stack profiles (Vue+Java and Next.js+Java) fit Qoder and Codex context limits with headroom', async () => {
  const catalog = await loadCatalog()
  const moduleById = new Map(catalog.modules.map((module) => [module.id, module]))

  const profiles: Array<{ name: string; explicitIds: string[] }> = [
    {
      name: 'Vue 3 + UnoCSS + Java Spring Boot',
      explicitIds: catalog.modules
        .filter((module) => {
          if (module.id.startsWith('common.')) return true
          if (module.id === 'backend.redis' || module.id === 'backend.openapi' || module.id.startsWith('backend.java')) return true
          if (module.id === 'frontend.tailwindcss') return false
          if (module.id.startsWith('frontend.')) {
            const closure = resolveModules(catalog, [module.id], true).resolved
            return !closure.includes('frontend.react') && !closure.includes('frontend.nextjs')
          }
          return false
        })
        .map((module) => module.id),
    },
    {
      name: 'Next.js + React + Tailwind CSS + Java Spring Boot',
      explicitIds: catalog.modules
        .filter((module) => {
          if (module.id.startsWith('common.')) return true
          if (module.id === 'backend.redis' || module.id === 'backend.openapi' || module.id.startsWith('backend.java')) return true
          if (module.id === 'frontend.unocss' || module.id === 'frontend.vite') return false
          if (module.id.startsWith('frontend.')) {
            const closure = resolveModules(catalog, [module.id], true).resolved
            return !closure.includes('frontend.vue')
          }
          return false
        })
        .map((module) => module.id),
    },
  ]

  for (const profile of profiles) {
    const resolvedIds = resolveModules(catalog, profile.explicitIds, true).resolved
    const definitions = resolvedIds.flatMap((id) => resolveCatalogRules(moduleById.get(id)!))

    const rules: RuleSource[] = await Promise.all(definitions.map(async (definition) => {
      const content = await readFile(path.join(RULES_ROOT, definition.rulePath), 'utf8')
      return {
        id: definition.id,
        title: /^# (.+)$/mu.exec(content)?.[1] ?? definition.id,
        description: definition.description,
        globs: definition.globs,
        content,
        source: `${definition.id}@${catalog.version}`,
        custom: false,
      }
    }))

    const files = renderAgentFiles(['qoder', 'codex', 'claude'], rules)
    const qoderSize = files
      .filter((file) => file.path.startsWith('.qoder/rules/'))
      .reduce((total, file) => total + file.content.length, 0)
    const agents = files.find((file) => file.path === 'AGENTS.md')
    const claudeRoot = files.find((file) => file.path === 'CLAUDE.md')

    assert.ok(qoderSize < 95_000, `Expected ${profile.name} Qoder size < 95,000, got ${qoderSize}`)
    assert.ok(agents)
    assert.ok(Buffer.byteLength(agents.content, 'utf8') < 32 * 1024, `${profile.name} AGENTS.md exceeded 32 KiB`)
    assert.ok(claudeRoot)
    assert.ok(Buffer.byteLength(claudeRoot.content, 'utf8') < 6 * 1024, `${profile.name} CLAUDE.md exceeded 6 KiB`)

    const globalFiles = renderAgentFiles(['qoder', 'codex'], rules, 'global')
    const globalCodexAgents = globalFiles.find((file) => file.path === '.codex/AGENTS.md')
    assert.ok(globalCodexAgents)
    assert.ok(Buffer.byteLength(globalCodexAgents.content, 'utf8') < 32 * 1024)
  }
})
