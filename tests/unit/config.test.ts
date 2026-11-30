import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadCatalogSync, validateCatalog } from '../../src/catalog/catalog.js'
import { addModuleToConfig, configFromOptions, inferModuleId, removeModuleFromConfig } from '../../src/commands/commands.js'
import { assertConfigScope, explicitModulesFromConfig, serializeConfig, validateConfig } from '../../src/config/config.js'
import { resolveGlobalRoot } from '../../src/config/projectRoot.js'
import { RuleCastError } from '../../src/errors.js'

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
    customRulesDir: '.rulecast/rules/custom',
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
    customRulesDir: '.rulecast/rules/custom',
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

test('config validates built-in react, nextjs, tailwindcss and unocss selections', () => {
  const reactConfig = validateConfig({
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      frontend: { language: 'typescript', framework: 'react', modules: ['vite', 'tailwindcss'] },
    },
    agents: ['cursor'],
    customRulesDir: '.rulecast/rules/custom',
  })
  assert.deepEqual(explicitModulesFromConfig(reactConfig), [
    'frontend.react',
    'frontend.tailwindcss',
    'frontend.vite',
  ])

  const nextConfig = validateConfig({
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      frontend: { language: 'typescript', framework: 'nextjs', modules: ['unocss'] },
    },
    agents: ['cursor'],
    customRulesDir: '.rulecast/rules/custom',
  })
  assert.deepEqual(explicitModulesFromConfig(nextConfig), [
    'frontend.nextjs',
    'frontend.unocss',
  ])
})

test('config validates multi-language and multi-framework extensions from catalog metadata without validator rewrites', () => {
  const base = loadCatalogSync()
  const extendedCatalog = validateCatalog({
    version: '1.6.0-test',
    domains: {
      frontend: {
        defaultLanguage: 'typescript',
        defaultFramework: 'vue',
        languages: {
          typescript: {
            moduleId: 'frontend.typescript',
            frameworks: {
              ...base.domains.frontend.languages.typescript!.frameworks,
              svelte: 'frontend.svelte',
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
        id: 'frontend.svelte',
        version: '1.0.0',
        status: 'stable',
        rulePath: 'frontend/svelte/core/framework.md',
        globs: ['**/src/**/*.svelte'],
        requires: ['frontend.typescript'],
        conflicts: ['frontend.vue'],
        overlaps: [],
        description: 'Svelte 框架约定',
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
      frontend: { language: 'typescript', framework: 'svelte', modules: ['axios'] },
      backend: { language: 'go', framework: 'gin', modules: ['redis', 'openapi'] },
    },
    agents: ['cursor'],
    customRulesDir: '.rulecast/rules/custom',
  }, extendedCatalog)

  assert.deepEqual(explicitModulesFromConfig(config, extendedCatalog), [
    'backend.go.gin',
    'backend.openapi',
    'backend.redis',
    'frontend.axios',
    'frontend.svelte',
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
      customRulesDir: '.rulecast/rules/custom',
    }))
  }
})

test('global scope config serializes scope: global, rejects domain root, and guards scope mismatches', async () => {
  const globalHome = await mkdtemp(path.join(tmpdir(), 'rulecast-global-unit-'))
  assert.equal(await resolveGlobalRoot({ RULECAST_GLOBAL_HOME: globalHome }), path.resolve(globalHome))

  const globalConfig = configFromOptions({
    cwd: globalHome,
    global: true,
    yes: true,
    withDeps: false,
    force: false,
    values: new Map([['agents', 'cursor,claude,codex']]),
    flags: new Set(['global', 'common']),
    positionals: [],
  })
  assert.equal(globalConfig.scope, 'global')
  assert.deepEqual(globalConfig.domains.common?.modules, ['git', 'security'])
  assert.match(serializeConfig(globalConfig), /^version: 1\nscope: global\n/u)

  assert.throws(
    () => validateConfig({
      version: 1,
      scope: 'global',
      ruleLanguage: 'zh-CN',
      domains: { frontend: { language: 'typescript', root: 'apps/web', modules: [] } },
      agents: ['cursor'],
      customRulesDir: '.rulecast/rules/custom',
    }),
    (error: unknown) => error instanceof RuleCastError && error.errorCode === 'CONFIG_INVALID',
  )

  assert.throws(
    () => configFromOptions({
      cwd: globalHome,
      global: true,
      yes: true,
      withDeps: false,
      force: false,
      values: new Map([['agents', 'cursor'], ['backend-root', 'services/order']]),
      flags: new Set(['global', 'backend']),
      positionals: [],
    }),
    (error: unknown) => error instanceof RuleCastError && error.errorCode === 'ARGUMENT_INVALID',
  )

  assert.throws(
    () => assertConfigScope({ scope: 'global' }, 'project'),
    (error: unknown) => error instanceof RuleCastError && error.errorCode === 'CONFIG_INVALID',
  )
  assert.throws(
    () => assertConfigScope({}, 'global'),
    (error: unknown) => error instanceof RuleCastError && error.errorCode === 'CONFIG_INVALID',
  )
})
