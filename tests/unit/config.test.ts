import assert from 'node:assert/strict'
import test from 'node:test'
import { explicitModulesFromConfig, serializeConfig, validateConfig } from '../../src/config/config.js'

test('config normalizes agents, modules and canonical explicit IDs', () => {
  const config = validateConfig({
    version: 1,
    ruleLanguage: 'zh-CN',
    domains: {
      frontend: { language: 'typescript', framework: 'vue', modules: ['vite', 'vite', 'vue-router'] },
      backend: { language: 'java', framework: 'spring-boot', modules: ['mybatis-plus'] },
    },
    agents: ['cursor', 'codex', 'cursor'],
    customRulesDir: '.lingar/rules/custom',
  })
  assert.deepEqual(config.agents, ['codex', 'cursor'])
  assert.deepEqual(explicitModulesFromConfig(config), ['backend.java.mybatis-plus', 'backend.java.spring-boot', 'frontend.vite', 'frontend.vue', 'frontend.vue-router'])
  assert.match(serializeConfig(config), /ruleLanguage: zh-CN/u)
})

test('config rejects paths that escape the project', () => {
  assert.throws(() => validateConfig({ version: 1, ruleLanguage: 'zh-CN', domains: { frontend: { language: 'typescript', framework: 'vue', modules: [] } }, agents: ['cursor'], customRulesDir: '../rules' }))
})
