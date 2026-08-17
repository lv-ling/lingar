import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCatalog, resolveModules } from '../../src/catalog/catalog.js'
import { LingARError } from '../../src/errors.js'

test('catalog contains the 9 frontend and 8 backend v1 modules', async () => {
  const catalog = await loadCatalog()
  assert.equal(catalog.modules.filter((module) => module.id.startsWith('frontend.')).length, 9)
  assert.equal(catalog.modules.filter((module) => module.id.startsWith('backend.java')).length, 8)
  assert.equal(new Set(catalog.modules.map((module) => module.id)).size, 17)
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
