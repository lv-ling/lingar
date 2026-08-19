import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCatalog, resolveCatalogRules, resolveModules } from '../../src/catalog/catalog.js'
import { LingARError } from '../../src/errors.js'

test('catalog contains the 12 frontend and 8 backend modules', async () => {
  const catalog = await loadCatalog()
  assert.equal(catalog.modules.filter((module) => module.id.startsWith('frontend.')).length, 12)
  assert.equal(catalog.modules.filter((module) => module.id.startsWith('backend.java')).length, 8)
  assert.equal(new Set(catalog.modules.map((module) => module.id)).size, 20)
  assert.ok(catalog.modules.some((module) => module.id === 'frontend.i18n'))
  assert.ok(catalog.modules.some((module) => module.id === 'frontend.storage'))
  assert.ok(catalog.modules.some((module) => module.id === 'frontend.interaction'))
})

test('vue module resolves to focused rule documents with stable IDs', async () => {
  const catalog = await loadCatalog()
  const vue = catalog.modules.find((module) => module.id === 'frontend.vue')
  assert.ok(vue)
  const rules = resolveCatalogRules(vue)
  assert.equal(rules.length, 8)
  assert.deepEqual(rules.map((rule) => rule.id), [
    'frontend.vue.framework',
    'frontend.vue.project-structure',
    'frontend.vue.component-conventions',
    'frontend.vue.reactivity',
    'frontend.vue.composables',
    'frontend.vue.template-accessibility',
    'frontend.vue.performance',
    'frontend.vue.testing',
  ])
})

test('backend modules resolve to 34 focused rule documents with stable IDs', async () => {
  const catalog = await loadCatalog()
  const backend = catalog.modules.filter((module) => module.id.startsWith('backend.java'))
  const ids = backend.flatMap((module) => resolveCatalogRules(module).map((rule) => rule.id))

  assert.equal(catalog.version, '1.3.0')
  assert.equal(ids.length, 34)
  assert.deepEqual(ids, [
    'backend.java.language',
    'backend.java.project-structure',
    'backend.java.error-handling',
    'backend.java.concurrency',
    'backend.java.testing',
    'backend.java.engineering-quality',
    'backend.java.spring-boot.framework',
    'backend.java.spring-boot.web-api',
    'backend.java.spring-boot.configuration',
    'backend.java.spring-boot.validation-errors',
    'backend.java.spring-boot.transactions',
    'backend.java.spring-boot.resilience',
    'backend.java.spring-boot.observability',
    'backend.java.spring-boot.testing',
    'backend.java.mybatis.data-access',
    'backend.java.mybatis.dynamic-sql',
    'backend.java.mybatis.performance',
    'backend.java.mybatis-plus.data-access',
    'backend.java.mybatis-plus.write-safety',
    'backend.java.mybatis-plus.plugins-governance',
    'backend.java.redis.cache',
    'backend.java.redis.consistency',
    'backend.java.redis.operations',
    'backend.java.redisson.coordination',
    'backend.java.redisson.primitives',
    'backend.java.redisson.reliability',
    'backend.java.spring-security.security',
    'backend.java.spring-security.authentication-session',
    'backend.java.spring-security.authorization',
    'backend.java.spring-security.web-protection',
    'backend.java.spring-security.audit-testing',
    'backend.java.openapi.api-documentation',
    'backend.java.openapi.schema-examples',
    'backend.java.openapi.compatibility-governance',
  ])
  assert.ok(backend.every((module) => module.version === '1.1.0'))
})

test('dependency closure is deterministic and requires explicit authorization', async () => {
  const catalog = await loadCatalog()
  assert.throws(() => resolveModules(catalog, ['backend.java.mybatis-plus'], false), (error: unknown) => {
    assert.ok(error instanceof LingARError)
    assert.equal(error.errorCode, 'DEPENDENCY_AUTH_REQUIRED')
    return true
  })
  const result = resolveModules(catalog, ['backend.java.mybatis-plus', 'backend.java.redisson'], true)
  assert.deepEqual(result.resolved, ['backend.java', 'backend.java.mybatis', 'backend.java.mybatis-plus', 'backend.java.redis', 'backend.java.redisson'])
  assert.deepEqual(result.addedDependencies, ['backend.java', 'backend.java.mybatis', 'backend.java.redis'])
})
