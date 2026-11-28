import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCatalogSync, validateCatalog } from '../../src/catalog/catalog.js'
import { addModuleToConfig, inferModuleId, removeModuleFromConfig } from '../../src/commands/commands.js'
import { explicitModulesFromConfig, serializeConfig, validateConfig } from '../../src/config/config.js'

test('config normalizes common, agents, modules and canonical explicit IDs', () => {
  const config = validateConfig({
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      common: { modules: ['security', 'common.git', 'security'] },
      frontend: { language: 'typescript', framework: 'vue', modules: ['vite', 'vite', 'vue-router'] },
      backend: { language: 'java', framework: 'spring-boot', modules: ['mybatis-plus', 'redis'] },
    },
    agents: ['cursor', 'codex', 'cursor'],
    customRulesDir: '.lingar/rules/custom',
  })
  assert.deepEqual(config.agents, ['codex', 'cursor'])
  assert.deepEqual(config.domains.common?.modules, ['git', 'security'])
  assert.deepEqual(explicitModulesFromConfig(config), [
    'backend.java.mybatis-plus',
    'backend.java.redis',
    'backend.java.spring-boot',
    'common.git',
    'common.security',
    'frontend.vite',
    'frontend.vue',
    'frontend.vue-router',
  ])
  assert.match(serializeConfig(config), /ruleLanguage: zh-CN/u)
})

test('config supports optional framework (omitted or none) and domain root paths', () => {
  const config = validateConfig({
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      frontend: { language: 'typescript', root: 'apps/web/', modules: ['vite', 'axios'] },
      backend: { language: 'java', framework: 'none', root: 'services/order', modules: ['backend.redis'] },
    },
    agents: ['cursor'],
    customRulesDir: '.lingar/rules/custom',
  })

  assert.equal(config.domains.frontend?.framework, undefined)
  assert.equal(config.domains.frontend?.root, 'apps/web')
  assert.equal(config.domains.backend?.framework, undefined)
  assert.equal(config.domains.backend?.root, 'services/order')
  assert.deepEqual(explicitModulesFromConfig(config), [
    'backend.java',
    'backend.redis',
    'frontend.axios',
    'frontend.typescript',
    'frontend.vite',
  ])
})

test('config validates multi-language and multi-framework extensions from catalog metadata without validator rewrites', () => {
  const base = loadCatalogSync()
  const extendedCatalog = validateCatalog({
    version: '1.5.0-test',
    domains: {
      frontend: {
        defaultLanguage: 'typescript',
        defaultFramework: 'vue',
        languages: {
          typescript: {
            moduleId: 'frontend.typescript',
            frameworks: {
              vue: 'frontend.vue',
              react: 'frontend.react',
            },
          },
        },
      },
      backend: {
        defaultLanguage: 'java',
        defaultFramework: 'spring-boot',
        languages: {
          java: {
            moduleId: 'backend.java',
            frameworks: { 'spring-boot': 'backend.java.spring-boot' },
          },
          go: {
            moduleId: 'backend.go',
            frameworks: { gin: 'backend.go.gin' },
          },
        },
      },
    },
    modules: [
      ...base.modules,
      {
        id: 'frontend.react',
        version: '1.0.0',
        status: 'stable',
        rulePath: 'frontend/react/core/framework.md',
        globs: ['**/src/**/*.tsx'],
        requires: ['frontend.typescript'],
        conflicts: ['frontend.vue'],
        overlaps: [],
        description: 'React 框架约定',
      },
      {
        id: 'backend.go',
        version: '1.0.0',
        status: 'stable',
        rulePath: 'backend/go/general/language.md',
        globs: ['**/*.go'],
        requires: [],
        conflicts: [],
        overlaps: [],
        description: 'Go 语言约定',
      },
      {
        id: 'backend.go.gin',
        version: '1.0.0',
        status: 'stable',
        rulePath: 'backend/go/gin/framework.md',
        globs: ['**/*.go'],
        requires: ['backend.go'],
        conflicts: [],
        overlaps: [],
        description: 'Gin Web 框架约定',
      },
    ],
  })

  const config = validateConfig({
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      frontend: { language: 'typescript', framework: 'react', modules: ['axios'] },
      backend: { language: 'go', framework: 'gin', modules: ['redis', 'openapi'] },
    },
    agents: ['cursor'],
    customRulesDir: '.lingar/rules/custom',
  }, extendedCatalog)

  assert.deepEqual(explicitModulesFromConfig(config, extendedCatalog), [
    'backend.go.gin',
    'backend.openapi',
    'backend.redis',
    'frontend.axios',
    'frontend.react',
  ])

  const securityId = inferModuleId('security', extendedCatalog, config)
  assert.equal(securityId, 'common.security')
  addModuleToConfig(config, securityId, extendedCatalog)
  assert.deepEqual(config.domains.common?.modules, ['security'])
  assert.equal(removeModuleFromConfig(config, 'common.security', extendedCatalog), true)
  assert.equal(config.domains.common, undefined)
})

test('config rejects escaping customRulesDir and unsafe domain root paths', () => {
  assert.throws(() => validateConfig({
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: { frontend: { language: 'typescript', framework: 'vue', modules: [] } },
    agents: ['cursor'],
    customRulesDir: '../rules',
  }))

  for (const unsafeRoot of ['/abs/web', '../escape', 'apps/../escape', 'apps\\web', '.', './apps/web', '']) {
    assert.throws(() => validateConfig({
      version: 1,
      ruleLanguage: 'zh-CN',
      domains: { frontend: { language: 'typescript', root: unsafeRoot, modules: [] } },
      agents: ['cursor'],
      customRulesDir: '.lingar/rules/custom',
    }))
  }
})
