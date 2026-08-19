import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadCatalog } from '../../src/catalog/catalog.js'
import { loadCustomRules, loadEffectiveRules } from '../../src/rules/rules.js'
import type { LingARConfig } from '../../src/types.js'

test('custom rules validate frontmatter and domain routing', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'lingar-custom-'))
  const directory = path.join(root, '.lingar/rules/custom/backend/java/general')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'transaction.md'), '---\nid: custom.backend.java.transaction\ntitle: 事务\ndescription: 事务边界\nglobs:\n  - "src/main/java/**/*.java"\n---\n# 事务\n\n必须明确事务边界。\n')
  const rules = await loadCustomRules(root, '.lingar/rules/custom')
  assert.equal(rules.length, 1)
  assert.equal(rules[0]!.id, 'custom.backend.java.transaction')
})

test('custom rules reject escaping globs', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'lingar-custom-invalid-'))
  const directory = path.join(root, '.lingar/rules/custom/common')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'invalid.md'), '---\nid: custom.common.invalid\ntitle: Invalid\ndescription: Invalid\nglobs:\n  - "../outside"\n---\n# Invalid\n')
  await assert.rejects(loadCustomRules(root, '.lingar/rules/custom'))
})

test('custom rules override only the matching full scoped rule ID', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'lingar-custom-override-'))
  const directory = path.join(root, '.lingar/rules/custom/frontend/vue')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'project-structure.md'), '---\nid: custom.frontend.vue.project-structure\ntitle: 项目目录\ndescription: 项目覆盖目录规范\nglobs:\n  - "src/views/**/*"\n---\n# 项目目录\n\n这是项目专属目录规范。\n')
  const config: LingARConfig = {
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: { frontend: { language: 'typescript', framework: 'vue', modules: [] } },
    agents: ['cursor'],
    customRulesDir: '.lingar/rules/custom',
  }
  const rules = await loadEffectiveRules(root, config, await loadCatalog(), ['frontend.vue'])

  assert.equal(rules.length, 8)
  assert.ok(rules.some((rule) => rule.id === 'custom.frontend.vue.project-structure'))
  assert.ok(!rules.some((rule) => rule.id === 'frontend.vue.project-structure'))
  assert.ok(rules.some((rule) => rule.id === 'frontend.vue.testing'))
})

test('custom rules can replace a single-document module by its exact ID', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'lingar-custom-module-override-'))
  const directory = path.join(root, '.lingar/rules/custom/frontend/storage')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'browser-storage.md'), '---\nid: custom.frontend.storage\ntitle: 浏览器存储\ndescription: 项目存储规范\nglobs:\n  - "src/**/*.ts"\n---\n# 浏览器存储\n\n仅使用项目存储适配器。\n')
  const config: LingARConfig = {
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: { frontend: { language: 'typescript', framework: 'vue', modules: ['storage'] } },
    agents: ['cursor'],
    customRulesDir: '.lingar/rules/custom',
  }
  const rules = await loadEffectiveRules(root, config, await loadCatalog(), ['frontend.storage'])

  assert.deepEqual(rules.map((rule) => rule.id), ['custom.frontend.storage'])
})

test('custom backend rules override only an exact child topic', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'lingar-custom-backend-topic-'))
  const directory = path.join(root, '.lingar/rules/custom/backend/java/spring-boot')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'transactions.md'), '---\nid: custom.backend.java.spring-boot.transactions\ntitle: 项目事务\ndescription: 项目事务覆盖\nglobs:\n  - "src/main/java/**/*.java"\n---\n# 项目事务\n\n使用项目事务边界。\n')
  const config: LingARConfig = {
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: { backend: { language: 'java', framework: 'spring-boot', modules: [] } },
    agents: ['cursor'],
    customRulesDir: '.lingar/rules/custom',
  }
  const rules = await loadEffectiveRules(root, config, await loadCatalog(), ['backend.java.spring-boot'])

  assert.equal(rules.length, 8)
  assert.ok(rules.some((rule) => rule.id === 'custom.backend.java.spring-boot.transactions'))
  assert.ok(!rules.some((rule) => rule.id === 'backend.java.spring-boot.transactions'))
  assert.ok(rules.some((rule) => rule.id === 'backend.java.spring-boot.observability'))
})
