import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadCatalog } from '../../src/catalog/catalog.js'
import { customIdPrefix, loadCustomRules, loadEffectiveRules } from '../../src/rules/rules.js'
import type { RuleCastConfig } from '../../src/types.js'

test('customIdPrefix supports common, frontend/shared, frontend/<framework>, backend/shared and any backend/<lang>', () => {
  assert.equal(customIdPrefix('common/naming.md'), 'custom.common')
  assert.equal(customIdPrefix('common/security/baseline.md'), 'custom.common')
  assert.equal(customIdPrefix('frontend/shared/storage/browser-storage.md'), 'custom.frontend.storage')
  assert.equal(customIdPrefix('frontend/shared/tailwindcss/style.md'), 'custom.frontend.tailwindcss')
  assert.equal(customIdPrefix('frontend/storage/browser-storage.md'), 'custom.frontend.storage')
  assert.equal(customIdPrefix('frontend/vue/core/project-structure.md'), 'custom.frontend.vue')
  assert.equal(customIdPrefix('frontend/vue/project-structure.md'), 'custom.frontend.vue')
  assert.equal(customIdPrefix('frontend/vue/pinia/state.md'), 'custom.frontend.pinia')
  assert.equal(customIdPrefix('frontend/react/core/hooks-state.md'), 'custom.frontend.react')
  assert.equal(customIdPrefix('frontend/nextjs/core/app-router.md'), 'custom.frontend.nextjs')
  assert.equal(customIdPrefix('backend/shared/redis/cache.md'), 'custom.backend.redis')
  assert.equal(customIdPrefix('backend/shared/openapi/schema-examples.md'), 'custom.backend.openapi')
  assert.equal(customIdPrefix('backend/java/general/transaction.md'), 'custom.backend.java')
  assert.equal(customIdPrefix('backend/java/spring-boot/transactions.md'), 'custom.backend.java.spring-boot')
  assert.equal(customIdPrefix('backend/go/general/concurrency.md'), 'custom.backend.go')
  assert.equal(customIdPrefix('backend/go/gin/middleware.md'), 'custom.backend.go.gin')
  assert.equal(customIdPrefix('backend/python/fastapi/routes.md'), 'custom.backend.python.fastapi')
})

test('custom rules validate frontmatter and multi-language domain routing', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'rulecast-custom-'))
  const javaDir = path.join(root, '.rulecast/rules/custom/backend/java/general')
  const goDir = path.join(root, '.rulecast/rules/custom/backend/go/gin')
  await mkdir(javaDir, { recursive: true })
  await mkdir(goDir, { recursive: true })
  await writeFile(path.join(javaDir, 'transaction.md'), '---\nid: custom.backend.java.transaction\ntitle: 事务\ndescription: 事务边界\nglobs:\n  - "**/src/main/java/**/*.java"\n---\n# 事务\n\n必须明确事务边界。\n')
  await writeFile(path.join(goDir, 'context.md'), '---\nid: custom.backend.go.gin.context\ntitle: Gin Context\ndescription: Context 传递约定\nglobs:\n  - "**/*.go"\n---\n# Gin Context\n\n禁止跨 goroutine 复用 gin.Context。\n')
  const rules = await loadCustomRules(root, '.rulecast/rules/custom')
  assert.deepEqual(rules.map((rule) => rule.id), ['custom.backend.go.gin.context', 'custom.backend.java.transaction'])
})

test('custom rules reject escaping globs', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'rulecast-custom-invalid-'))
  const directory = path.join(root, '.rulecast/rules/custom/common')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'invalid.md'), '---\nid: custom.common.invalid\ntitle: Invalid\ndescription: Invalid\nglobs:\n  - "../outside"\n---\n# Invalid\n')
  await assert.rejects(loadCustomRules(root, '.rulecast/rules/custom'))
})

test('custom rules override common, frontend/shared, frontend/vue, backend/shared and backend/java exact IDs', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'rulecast-custom-override-'))
  const commonDir = path.join(root, '.rulecast/rules/custom/common/security')
  const feSharedDir = path.join(root, '.rulecast/rules/custom/frontend/shared/storage')
  const vueCoreDir = path.join(root, '.rulecast/rules/custom/frontend/vue/core')
  const beSharedDir = path.join(root, '.rulecast/rules/custom/backend/shared/redis')
  const springDir = path.join(root, '.rulecast/rules/custom/backend/java/spring-boot')
  await Promise.all([commonDir, feSharedDir, vueCoreDir, beSharedDir, springDir].map((dir) => mkdir(dir, { recursive: true })))

  await writeFile(path.join(commonDir, 'baseline.md'), '---\nid: custom.common.security\ntitle: 企业安全基线\ndescription: 覆盖通用安全基线\nglobs:\n  - "**/*"\n---\n# 企业安全基线\n\n接入企业 KMS。\n')
  await writeFile(path.join(feSharedDir, 'browser-storage.md'), '---\nid: custom.frontend.storage\ntitle: 浏览器存储\ndescription: 项目存储规范\nglobs:\n  - "**/src/**/*.ts"\n---\n# 浏览器存储\n\n仅使用项目存储适配器。\n')
  await writeFile(path.join(vueCoreDir, 'project-structure.md'), '---\nid: custom.frontend.vue.project-structure\ntitle: 项目目录\ndescription: 项目覆盖目录规范\nglobs:\n  - "**/src/views/**/*"\n---\n# 项目目录\n\n这是项目专属目录规范。\n')
  await writeFile(path.join(beSharedDir, 'cache.md'), '---\nid: custom.backend.redis.cache\ntitle: 企业缓存建模\ndescription: 覆盖共享 Redis 缓存建模\nglobs:\n  - "**/*.java"\n---\n# 企业缓存建模\n\n统一使用企业缓存前缀。\n')
  await writeFile(path.join(springDir, 'transactions.md'), '---\nid: custom.backend.java.spring-boot.transactions\ntitle: 项目事务\ndescription: 项目事务覆盖\nglobs:\n  - "**/src/main/java/**/*.java"\n---\n# 项目事务\n\n使用项目事务边界。\n')

  const config: RuleCastConfig = {
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      common: { modules: ['security'] },
      frontend: { language: 'typescript', framework: 'vue', modules: ['storage'] },
      backend: { language: 'java', framework: 'spring-boot', modules: ['redis'] },
    },
    agents: ['cursor'],
    customRulesDir: '.rulecast/rules/custom',
  }
  const catalog = await loadCatalog()
  const rules = await loadEffectiveRules(root, config, catalog, [
    'common.security',
    'frontend.vue',
    'frontend.storage',
    'backend.redis',
    'backend.java.redis',
    'backend.java.spring-boot',
  ])

  const ids = rules.map((rule) => rule.id)
  assert.ok(ids.includes('custom.common.security'))
  assert.ok(!ids.includes('common.security'))
  assert.ok(ids.includes('custom.frontend.storage'))
  assert.ok(!ids.includes('frontend.storage'))
  assert.ok(ids.includes('custom.frontend.vue.project-structure'))
  assert.ok(!ids.includes('frontend.vue.project-structure'))
  assert.ok(ids.includes('frontend.vue.testing'))
  assert.ok(ids.includes('custom.backend.redis.cache'))
  assert.ok(!ids.includes('backend.redis.cache'))
  assert.ok(ids.includes('backend.redis.consistency'))
  assert.ok(ids.includes('backend.java.redis'))
  assert.ok(ids.includes('custom.backend.java.spring-boot.transactions'))
  assert.ok(!ids.includes('backend.java.spring-boot.transactions'))
})

test('domain root prefixes official frontend and backend module globs while keeping common global', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'rulecast-domain-root-'))
  const config: RuleCastConfig = {
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      common: { modules: ['security'] },
      frontend: { language: 'typescript', root: 'apps/web', modules: [] },
      backend: { language: 'java', root: 'services/order', modules: [] },
    },
    agents: ['cursor'],
    customRulesDir: '.rulecast/rules/custom',
  }
  const catalog = await loadCatalog()
  const rules = await loadEffectiveRules(root, config, catalog, ['common.security', 'frontend.typescript', 'backend.java'])

  const commonSecurity = rules.find((rule) => rule.id === 'common.security')!
  const tsRule = rules.find((rule) => rule.id === 'frontend.typescript')!
  const javaLang = rules.find((rule) => rule.id === 'backend.java.language')!

  assert.deepEqual(commonSecurity.globs, ['**/*'])
  assert.deepEqual(tsRule.globs, [
    'apps/web/**/*.ts',
    'apps/web/**/*.tsx',
    'apps/web/**/*.mts',
    'apps/web/**/*.cts',
    'apps/web/**/*.vue',
    'apps/web/**/tsconfig*.json',
  ])
  assert.deepEqual(javaLang.globs, ['services/order/**/src/main/java/**/*.java'])
})
