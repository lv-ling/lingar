import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { renderAgentFiles } from '../../src/adapters/adapters.js'
import { loadCatalog, resolveCatalogRules, RULES_ROOT } from '../../src/catalog/catalog.js'
import type { RuleSource } from '../../src/types.js'

test('every backend rule has the required reviewable structure', async () => {
  const catalog = await loadCatalog()
  const definitions = catalog.modules
    .filter((module) => module.id.startsWith('backend.java'))
    .flatMap(resolveCatalogRules)

  assert.equal(definitions.length, 34)
  assert.equal(new Set(definitions.map((rule) => rule.id)).size, 34)
  assert.equal(new Set(definitions.map((rule) => rule.rulePath)).size, 34)

  for (const definition of definitions) {
    const content = await readFile(path.join(RULES_ROOT, definition.rulePath), 'utf8')
    assert.match(content, /^# \S+/u, definition.id)
    assert.match(content, /^## 适用范围$/mu, definition.id)
    assert.match(content, /^## 正确示例$/mu, definition.id)
    assert.match(content, /^## 反例$/mu, definition.id)
    assert.match(content, /^## 自检清单$/mu, definition.id)
    assert.match(content, /- \[ \] /u, definition.id)
    assert.ok(content.length >= 800, `${definition.id} is too short to be reviewable`)
  }
})

test('all backend rules fit active Qoder and Codex routing limits', async () => {
  const catalog = await loadCatalog()
  const definitions = catalog.modules
    .filter((module) => module.id.startsWith('backend.java'))
    .flatMap(resolveCatalogRules)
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

  const files = renderAgentFiles(['qoder', 'codex'], rules)
  const qoderSize = files
    .filter((file) => file.path.startsWith('.qoder/rules/'))
    .reduce((total, file) => total + file.content.length, 0)
  const agents = files.find((file) => file.path === 'AGENTS.md')

  assert.ok(qoderSize < 100_000)
  assert.ok(agents)
  assert.ok(Buffer.byteLength(agents.content, 'utf8') < 32 * 1024)
})
