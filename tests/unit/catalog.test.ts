import assert from 'node:assert/strict'
import test from 'node:test'
import { baseModuleIds, loadCatalog, normalizeModuleId, resolveCatalogRules, resolveModules } from '../../src/catalog/catalog.js'
import { RuleCastError } from '../../src/errors.js'

test('catalog 1.5.0 contains common, frontend (vue/react/nextjs/shared), shared backend and java backend modules', async () => {
  const catalog = await loadCatalog()
  assert.equal(catalog.version, '1.5.0')
  assert.ok(catalog.modules.filter((module) => module.id.startsWith('common.')).length >= 2)
  assert.ok(catalog.modules.filter((module) => module.id.startsWith('frontend.')).length >= 15)
  assert.equal(catalog.modules.filter((module) => module.id === 'backend.redis' || module.id === 'backend.openapi').length, 2)
  assert.ok(catalog.modules.filter((module) => module.id.startsWith('backend.java')).length >= 8)
  assert.equal(new Set(catalog.modules.map((module) => module.id)).size, catalog.modules.length)
  assert.deepEqual([...baseModuleIds(catalog)].sort(), [
    'backend.java',
    'backend.java.spring-boot',
    'frontend.nextjs',
    'frontend.react',
    'frontend.typescript',
    'frontend.vue',
  ])
})

test('4-layer rule paths separate common, frontend/shared vs framework trees, and backend/shared vs java', async () => {
  const catalog = await loadCatalog()
  for (const module of catalog.modules) {
    for (const rule of resolveCatalogRules(module)) {
      if (module.id.startsWith('common.')) {
        assert.ok(rule.rulePath.startsWith('common/'), rule.rulePath)
      } else if (['frontend.vue', 'frontend.vue-router', 'frontend.pinia', 'frontend.element-plus'].includes(module.id)) {
        assert.ok(rule.rulePath.startsWith('frontend/vue/'), rule.rulePath)
      } else if (module.id === 'frontend.react') {
        assert.ok(rule.rulePath.startsWith('frontend/react/'), rule.rulePath)
      } else if (module.id === 'frontend.nextjs') {
        assert.ok(rule.rulePath.startsWith('frontend/nextjs/'), rule.rulePath)
      } else if (module.id.startsWith('frontend.')) {
        assert.ok(rule.rulePath.startsWith('frontend/shared/'), rule.rulePath)
      } else if (module.id === 'backend.redis' || module.id === 'backend.openapi') {
        assert.ok(rule.rulePath.startsWith('backend/shared/'), rule.rulePath)
      } else {
        assert.ok(rule.rulePath.startsWith('backend/java/'), rule.rulePath)
      }
    }
  }
})

test('react, nextjs, tailwindcss and unocss resolve closures, allow coexistence with overlap warnings, and conflict engine stays intact', async () => {
  const catalog = await loadCatalog()
  const reactRules = resolveCatalogRules(catalog.modules.find((module) => module.id === 'frontend.react')!)
  const nextRules = resolveCatalogRules(catalog.modules.find((module) => module.id === 'frontend.nextjs')!)
  assert.equal(reactRules.length, 6)
  assert.equal(nextRules.length, 5)

  const nextResolution = resolveModules(catalog, ['frontend.nextjs', 'frontend.tailwindcss'], true)
  assert.deepEqual(nextResolution.resolved.sort(), [
    'frontend.nextjs',
    'frontend.react',
    'frontend.tailwindcss',
    'frontend.typescript',
  ])
  assert.deepEqual(nextResolution.addedDependencies, ['frontend.react', 'frontend.typescript'])

  // Coexistence pairs resolve cleanly with non-blocking overlap notices
  const cssPair = resolveModules(catalog, ['frontend.tailwindcss', 'frontend.unocss'], true)
  assert.deepEqual(cssPair.resolved.sort(), ['frontend.tailwindcss', 'frontend.unocss'])
  assert.ok(cssPair.overlaps.includes('frontend.tailwindcss ↔ frontend.unocss'))

  const nextVitePair = resolveModules(catalog, ['frontend.nextjs', 'frontend.vite'], true)
  assert.ok(nextVitePair.resolved.includes('frontend.nextjs'))
  assert.ok(nextVitePair.resolved.includes('frontend.vite'))
  assert.ok(nextVitePair.overlaps.includes('frontend.nextjs ↔ frontend.vite'))

  const vueReactPair = resolveModules(catalog, ['frontend.vue', 'frontend.react'], true)
  assert.ok(vueReactPair.resolved.includes('frontend.vue'))
  assert.ok(vueReactPair.resolved.includes('frontend.react'))
  assert.ok(vueReactPair.overlaps.includes('frontend.vue ↔ frontend.react'))

  // Verify the resolver's hard MODULE_CONFLICT mechanism still works when a catalog declares explicit conflicts
  const syntheticConflictCatalog = {
    ...catalog,
    modules: catalog.modules.map((module) => (
      module.id === 'frontend.tailwindcss'
        ? { ...module, conflicts: ['frontend.unocss'] }
        : module
    )),
  }
  assert.throws(
    () => resolveModules(syntheticConflictCatalog, ['frontend.tailwindcss', 'frontend.unocss'], true),
    (error: unknown) => error instanceof RuleCastError && error.errorCode === 'MODULE_CONFLICT',
  )
})

test('vue module resolves to 8 focused rule documents under frontend/vue/core/', async () => {
  const catalog = await loadCatalog()
  const vue = catalog.modules.find((module) => module.id === 'frontend.vue')
  assert.ok(vue)
  const rules = resolveCatalogRules(vue)
  assert.equal(rules.length, 8)
  assert.ok(rules.every((rule) => rule.rulePath.startsWith('frontend/vue/core/')))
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

test('backend modules resolve to 36 focused rule documents with shared + java bindings', async () => {
  const catalog = await loadCatalog()
  const backend = catalog.modules.filter((module) => module.id.startsWith('backend.'))
  const ids = backend.flatMap((module) => resolveCatalogRules(module).map((rule) => rule.id))

  assert.equal(ids.length, 36)
  assert.ok(ids.includes('backend.redis.cache'))
  assert.ok(ids.includes('backend.redis.consistency'))
  assert.ok(ids.includes('backend.redis.operations'))
  assert.ok(ids.includes('backend.java.redis'))
  assert.ok(ids.includes('backend.openapi.api-documentation'))
  assert.ok(ids.includes('backend.openapi.schema-examples'))
  assert.ok(ids.includes('backend.openapi.compatibility-governance'))
  assert.ok(ids.includes('backend.java.openapi'))
})

test('multi-module Java and nested frontend globs cover real-world naming conventions', async () => {
  const catalog = await loadCatalog()
  const springBoot = catalog.modules.find((module) => module.id === 'backend.java.spring-boot')!
  const springRules = resolveCatalogRules(springBoot)
  const transactions = springRules.find((rule) => rule.id === 'backend.java.spring-boot.transactions')!
  const webApi = springRules.find((rule) => rule.id === 'backend.java.spring-boot.web-api')!

  assert.ok(transactions.globs.includes('**/src/main/java/**/*ServiceImpl.java'))
  assert.ok(transactions.globs.includes('**/src/main/java/**/*UseCase.java'))
  assert.ok(transactions.globs.includes('**/src/main/java/**/*CommandHandler.java'))
  assert.ok(transactions.globs.includes('**/src/main/java/**/*Facade.java'))
  assert.ok(webApi.globs.includes('**/src/main/java/**/*DTO.java'))
  assert.ok(webApi.globs.includes('**/src/main/java/**/*Dto.java'))
  assert.ok(webApi.globs.includes('**/src/main/java/**/*VO.java'))
  assert.ok(webApi.globs.includes('**/src/main/java/**/*Vo.java'))
  assert.ok(webApi.globs.includes('**/src/main/java/**/*Cmd.java'))
  assert.ok(webApi.globs.includes('**/src/main/java/**/*Command.java'))
  assert.ok(webApi.globs.includes('**/src/main/java/**/*Query.java'))
  assert.ok(webApi.globs.includes('**/src/main/java/**/*Resource.java'))

  const configRule = springRules.find((rule) => rule.id === 'backend.java.spring-boot.configuration')!
  assert.ok(configRule.globs.includes('**/src/main/java/**/*Config.java'))

  const vite = resolveCatalogRules(catalog.modules.find((module) => module.id === 'frontend.vite')!)[0]!
  assert.ok(!vite.globs.includes('**/src/**/*'))

  const axios = resolveCatalogRules(catalog.modules.find((module) => module.id === 'frontend.axios')!)[0]!
  assert.ok(axios.globs.includes('**/src/http/**/*.ts'))
  assert.ok(axios.globs.includes('**/src/request/**/*.ts'))
  assert.ok(axios.globs.includes('**/src/utils/request.ts'))

  const vueRouter = resolveCatalogRules(catalog.modules.find((module) => module.id === 'frontend.vue-router')!)[0]!
  assert.ok(vueRouter.globs.includes('**/src/pages/**/*.vue'))
})

test('dependency closure is deterministic, backward-compatible for redis/openapi, and requires authorization', async () => {
  const catalog = await loadCatalog()
  assert.throws(() => resolveModules(catalog, ['backend.java.mybatis-plus'], false), (error: unknown) => {
    assert.ok(error instanceof RuleCastError)
    assert.equal(error.errorCode, 'DEPENDENCY_AUTH_REQUIRED')
    return true
  })
  const result = resolveModules(catalog, ['backend.java.mybatis-plus', 'backend.java.redisson', 'backend.java.openapi'], true)
  assert.deepEqual(result.resolved.sort(), [
    'backend.java',
    'backend.java.mybatis',
    'backend.java.mybatis-plus',
    'backend.java.openapi',
    'backend.java.redis',
    'backend.java.redisson',
    'backend.java.spring-boot',
    'backend.openapi',
    'backend.redis',
  ])
  assert.deepEqual(result.addedDependencies, [
    'backend.java',
    'backend.java.mybatis',
    'backend.java.redis',
    'backend.java.spring-boot',
    'backend.openapi',
    'backend.redis',
  ])

  assert.equal(normalizeModuleId('security', 'common', undefined, catalog), 'common.security')
  assert.equal(normalizeModuleId('redis', 'backend', 'java', catalog), 'backend.java.redis')
  assert.equal(normalizeModuleId('backend.redis', 'backend', 'java', catalog), 'backend.redis')
})
