import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, access, mkdir, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { sha256 } from '../../src/manifest/manifest.js'

const rootDirectory = path.resolve(import.meta.dirname, '../..')
const cli = path.join(rootDirectory, 'src/cli.ts')

function run(project: string, args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', cli, ...args, '--cwd', project], { cwd: rootDirectory, encoding: 'utf8' })
}

test('non-interactive init requires dependency and write authorization', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-no-auth-'))
  const result = run(project, ['init', '--frontend', '--modules', 'frontend.vue-router', '--agents', 'cursor', '--yes'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /DEPENDENCY_AUTH_REQUIRED/u)
  await assert.rejects(access(path.join(project, '.lingar/manifest.json')))
})

test('i18n, storage and interaction modules generate independent scoped rules without forcing vue when framework is none', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-frontend-modules-'))
  const result = run(project, [
    'init',
    '--frontend',
    '--frontend-framework', 'none',
    '--modules', 'frontend.i18n,frontend.storage,frontend.interaction',
    '--agents', 'cursor',
    '--with-deps',
    '--yes',
  ])
  assert.equal(result.status, 0, result.stderr)
  const i18n = await readFile(path.join(project, '.cursor/rules/lingar-frontend-i18n.mdc'), 'utf8')
  const storage = await readFile(path.join(project, '.cursor/rules/lingar-frontend-storage.mdc'), 'utf8')
  const interaction = await readFile(path.join(project, '.cursor/rules/lingar-frontend-interaction.mdc'), 'utf8')
  assert.match(i18n, /Intl\.NumberFormat/u)
  assert.match(storage, /HttpOnly/u)
  assert.match(storage, /localStorage/u)
  assert.match(interaction, /danger\/warning 确认/u)
  await assert.rejects(access(path.join(project, '.cursor/rules/lingar-frontend-vue-framework.mdc')))
  assert.equal(run(project, ['doctor']).status, 0)
})

test('common rules, monorepo domain roots, Cursor alwaysApply and Claude global rules work end to end', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-monorepo-common-'))
  const result = run(project, [
    'init',
    '--common',
    '--frontend',
    '--frontend-root', 'apps/web',
    '--backend',
    '--backend-root', 'services/order',
    '--agents', 'cursor,claude',
    '--with-deps',
    '--yes',
  ])
  assert.equal(result.status, 0, result.stderr)

  const cursorCommon = await readFile(path.join(project, '.cursor/rules/lingar-common-security.mdc'), 'utf8')
  const cursorVue = await readFile(path.join(project, '.cursor/rules/lingar-frontend-vue-framework.mdc'), 'utf8')
  const cursorSpring = await readFile(path.join(project, '.cursor/rules/lingar-backend-java-spring-boot-transactions.mdc'), 'utf8')
  const claudeCommon = await readFile(path.join(project, '.claude/rules/lingar/common-git.md'), 'utf8')
  const claudeTs = await readFile(path.join(project, '.claude/rules/lingar/frontend-typescript.md'), 'utf8')

  assert.match(cursorCommon, /^alwaysApply: true$/mu)
  assert.match(cursorVue, /^alwaysApply: false$/mu)
  assert.match(cursorVue, /apps\/web\/\*\*\/src\/\*\*\/\*\.vue/u)
  assert.match(cursorSpring, /services\/order\/\*\*\/src\/main\/java\/\*\*\/\*ServiceImpl\.java/u)
  assert.doesNotMatch(claudeCommon, /^---\npaths:/u)
  assert.match(claudeTs, /^---\npaths:\n {2}- "apps\/web\/\*\*\/\*\.ts"/u)

  assert.equal(run(project, ['remove', 'git', '--yes']).status, 0)
  await assert.rejects(access(path.join(project, '.claude/rules/lingar/common-git.md')))
  assert.equal(run(project, ['add', 'common.git', '--yes']).status, 0)
  assert.equal(run(project, ['doctor']).status, 0)
})

test('all backend modules generate shared + java focused rules for every agent', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-backend-modules-'))
  const modules = [
    'backend.java.mybatis-plus',
    'backend.java.redis',
    'backend.java.redisson',
    'backend.java.spring-security',
    'backend.java.openapi',
  ].join(',')
  const result = run(project, [
    'init',
    '--backend',
    '--modules', modules,
    '--agents', 'cursor,codex,claude,qoder,vscode',
    '--with-deps',
    '--yes',
  ])

  assert.equal(result.status, 0, result.stderr)
  assert.match(await readFile(path.join(project, '.cursor/rules/lingar-backend-java-language.mdc'), 'utf8'), /# Java 语言与类型规则/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/lingar-backend-java-language.mdc'), 'utf8'), /sealed interface/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/lingar-backend-redis-cache.mdc'), 'utf8'), /# Redis 缓存建模规则/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/lingar-backend-java-redis.mdc'), 'utf8'), /StringRedisTemplate/u)
  assert.match(await readFile(path.join(project, '.qoder/rules/lingar/backend-java-spring-boot-observability.md'), 'utf8'), /低基数/u)
  assert.match(await readFile(path.join(project, '.claude/rules/lingar/backend-java-spring-security-authorization.md'), 'utf8'), /租户隔离/u)
  assert.match(await readFile(path.join(project, '.github/instructions/lingar-backend-openapi-compatibility-governance.instructions.md'), 'utf8'), /semantic diff/u)
  assert.match(await readFile(path.join(project, '.github/instructions/lingar-backend-java-openapi.instructions.md'), 'utf8'), /GroupedOpenApi/u)
  assert.equal(run(project, ['diff']).status, 0)
  assert.equal(run(project, ['doctor']).status, 0)
})

test('init is idempotent and shared content survives target changes', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-init-'))
  await writeFile(path.join(project, 'AGENTS.md'), '# User instructions\n')
  const init = run(project, ['init', '--frontend', '--modules', 'frontend.vue-router,frontend.vite', '--agents', 'cursor,codex,qoder', '--with-deps', '--yes'])
  assert.equal(init.status, 0, init.stderr)
  assert.match(await readFile(path.join(project, 'AGENTS.md'), 'utf8'), /# User instructions/u)
  assert.equal(run(project, ['diff']).status, 0)
  assert.equal(run(project, ['doctor']).status, 0)

  const remove = run(project, ['target', 'remove', 'qoder', '--yes'])
  assert.equal(remove.status, 0, remove.stderr)
  const agents = await readFile(path.join(project, 'AGENTS.md'), 'utf8')
  assert.match(agents, /# User instructions/u)
  assert.match(agents, /codex/u)
  assert.doesNotMatch(agents, /codex, qoder/u)
})

test('drift blocks sync until force creates a backup', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-drift-'))
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const target = path.join(project, '.cursor/rules/lingar-frontend-vue-framework.mdc')
  await writeFile(target, `${await readFile(target, 'utf8')}\nmanual edit\n`)
  assert.equal(run(project, ['doctor']).status, 2)
  const blocked = run(project, ['target', 'sync', '--yes'])
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /FILE_DRIFT/u)
  const forced = run(project, ['target', 'sync', '--yes', '--force'])
  assert.equal(forced.status, 0, forced.stderr)
  assert.doesNotMatch(await readFile(target, 'utf8'), /manual edit/u)
  assert.match(forced.stdout, /备份/u)
})

test('rule and target management commands handle short names without ambiguity and preserve catalog lock', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-commands-'))
  assert.equal(run(project, ['init', '--backend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const blocked = run(project, ['add', 'mybatis-plus', '--yes'])
  assert.equal(blocked.status, 1)
  assert.match(blocked.stderr, /DEPENDENCY_AUTH_REQUIRED/u)
  assert.equal(run(project, ['add', 'mybatis-plus', '--with-deps', '--yes']).status, 0)
  assert.equal(run(project, ['add', 'redis', '--with-deps', '--yes']).status, 0)
  assert.equal(run(project, ['add', 'security', '--yes']).status, 0)
  const listOut = run(project, ['list']).stdout
  assert.match(listOut, /enabled\tbackend\.java\.mybatis-plus/u)
  assert.match(listOut, /enabled\tbackend\.java\.redis/u)
  assert.match(listOut, /enabled\tcommon\.security/u)
  assert.equal(run(project, ['target', 'add', 'claude', '--yes']).status, 0)
  assert.match(run(project, ['target', 'list']).stdout, /enabled\tclaude/u)
  assert.equal(run(project, ['remove', 'mybatis-plus', '--yes']).status, 0)
  assert.equal(run(project, ['remove', 'redis', '--yes']).status, 0)
  assert.equal(run(project, ['update', '--yes']).status, 0)
  const manifest = JSON.parse(await readFile(path.join(project, '.lingar/manifest.json'), 'utf8')) as { catalog: { version: string }; explicitModules: string[] }
  assert.equal(manifest.catalog.version, '1.4.0')
  assert.ok(!manifest.explicitModules.includes('backend.java.mybatis-plus'))
  assert.ok(!manifest.explicitModules.includes('backend.java.redis'))
  assert.ok(manifest.explicitModules.includes('common.security'))
})

test('validated custom rules participate in target sync', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-custom-sync-'))
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const customDirectory = path.join(project, '.lingar/rules/custom/frontend/vue')
  await mkdir(customDirectory, { recursive: true })
  await writeFile(path.join(customDirectory, 'component-boundary.md'), '---\nid: custom.frontend.vue.component-boundary\ntitle: 组件边界\ndescription: 项目组件边界\nglobs:\n  - "**/src/**/*.vue"\n---\n# 组件边界\n\n页面不得直接访问底层存储。\n')
  const sync = run(project, ['target', 'sync', '--yes'])
  assert.equal(sync.status, 0, sync.stderr)
  const generated = path.join(project, '.cursor/rules/lingar-custom-frontend-vue-component-boundary.mdc')
  assert.match(await readFile(generated, 'utf8'), /页面不得直接访问底层存储/u)
  assert.equal(run(project, ['doctor']).status, 0)
})

test('agents auto uses product-specific traces and ignores .vscode alone', async () => {
  const detectedProject = await mkdtemp(path.join(tmpdir(), 'lingar-auto-'))
  await mkdir(path.join(detectedProject, '.cursor'), { recursive: true })
  assert.equal(run(detectedProject, ['init', '--frontend', '--agents', 'auto', '--with-deps', '--yes']).status, 0)
  assert.match(run(detectedProject, ['target', 'list']).stdout, /enabled\tcursor/u)

  const vscodeOnly = await mkdtemp(path.join(tmpdir(), 'lingar-vscode-only-'))
  await mkdir(path.join(vscodeOnly, '.vscode'), { recursive: true })
  const result = run(vscodeOnly, ['init', '--frontend', '--agents', 'auto', '--with-deps', '--yes'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /AGENT_AUTO_EMPTY/u)
})

test('generation refuses symlinked managed directories', { skip: process.platform === 'win32' }, async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-symlink-'))
  const outside = await mkdtemp(path.join(tmpdir(), 'lingar-outside-'))
  await symlink(outside, path.join(project, '.cursor'))
  const result = run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /PATH_SYMLINK/u)
  await assert.rejects(access(path.join(outside, 'rules')))
})

test('target sync preserves the catalog lock and update changes it explicitly', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-version-lock-'))
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const manifestPath = path.join(project, '.lingar/manifest.json')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  manifest.catalog.version = '0.9.0'
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  const sync = run(project, ['target', 'sync', '--yes'])
  assert.equal(sync.status, 2)
  assert.match(sync.stderr, /CATALOG_VERSION_MISMATCH/u)
  const update = run(project, ['update', '--yes', '--force'])
  assert.equal(update.status, 0, update.stderr)
  const updated = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  assert.equal(updated.catalog.version, '1.4.0')
})

test('v1.3 to v1.4 lingar update migrates redis and openapi split rules transactionally', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-v13-to-v14-upgrade-'))
  const managedDirectory = path.join(project, '.cursor/rules')
  const stateDirectory = path.join(project, '.lingar')
  const oldRedisPath = '.cursor/rules/lingar-backend-java-redis-cache.mdc'
  const oldOpenapiPath = '.cursor/rules/lingar-backend-java-openapi-api-documentation.mdc'
  const oldRedisContent = '# Old v1.3 Java Redis cache rule\n'
  const oldOpenapiContent = '# Old v1.3 Java OpenAPI rule\n'

  await mkdir(managedDirectory, { recursive: true })
  await mkdir(stateDirectory, { recursive: true })
  await writeFile(path.join(project, oldRedisPath), oldRedisContent)
  await writeFile(path.join(project, oldOpenapiPath), oldOpenapiContent)
  await writeFile(
    path.join(stateDirectory, 'lingar.config.yaml'),
    'version: 1\nruleLanguage: zh-CN\ndomains:\n  backend:\n    language: java\n    framework: spring-boot\n    modules:\n      - openapi\n      - redis\nagents:\n  - cursor\ncustomRulesDir: .lingar/rules/custom\n',
  )
  await writeFile(path.join(stateDirectory, 'manifest.json'), `${JSON.stringify({
    schemaVersion: 1,
    generator: { name: 'lingar', version: '1.0.0' },
    catalog: { version: '1.3.0' },
    explicitModules: ['backend.java.openapi', 'backend.java.redis', 'backend.java.spring-boot'],
    resolvedModules: ['backend.java', 'backend.java.openapi', 'backend.java.redis', 'backend.java.spring-boot'],
    agents: ['cursor'],
    files: [
      {
        path: oldOpenapiPath,
        kind: 'exclusive',
        owners: ['cursor'],
        sources: ['backend.java.openapi.api-documentation@1.3.0'],
        hash: sha256(oldOpenapiContent),
      },
      {
        path: oldRedisPath,
        kind: 'exclusive',
        owners: ['cursor'],
        sources: ['backend.java.redis.cache@1.3.0'],
        hash: sha256(oldRedisContent),
      },
    ],
  }, null, 2)}\n`)

  const updated = run(project, ['update', '--yes'])
  assert.equal(updated.status, 0, updated.stderr)
  assert.match(updated.stdout, /DELETE\s+\.cursor\/rules\/lingar-backend-java-redis-cache\.mdc/u)
  assert.match(updated.stdout, /DELETE\s+\.cursor\/rules\/lingar-backend-java-openapi-api-documentation\.mdc/u)
  assert.match(updated.stdout, /ADD\s+\.cursor\/rules\/lingar-backend-redis-cache\.mdc/u)
  assert.match(updated.stdout, /ADD\s+\.cursor\/rules\/lingar-backend-java-redis\.mdc/u)
  assert.match(updated.stdout, /ADD\s+\.cursor\/rules\/lingar-backend-openapi-api-documentation\.mdc/u)
  assert.match(updated.stdout, /ADD\s+\.cursor\/rules\/lingar-backend-java-openapi\.mdc/u)
  assert.match(updated.stdout, /备份/u)

  await assert.rejects(access(path.join(project, oldRedisPath)))
  await assert.rejects(access(path.join(project, oldOpenapiPath)))
  assert.match(await readFile(path.join(project, '.cursor/rules/lingar-backend-redis-cache.mdc'), 'utf8'), /# Redis 缓存建模规则/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/lingar-backend-java-redis.mdc'), 'utf8'), /# Spring Data Redis 集成规则/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/lingar-backend-java-openapi.mdc'), 'utf8'), /# Springdoc OpenAPI 集成规则/u)

  const manifest = JSON.parse(await readFile(path.join(stateDirectory, 'manifest.json'), 'utf8')) as {
    generator: { name: string }
    catalog: { version: string }
    resolvedModules: string[]
  }
  assert.equal(manifest.generator.name, 'lingar')
  assert.equal(manifest.catalog.version, '1.4.0')
  assert.ok(manifest.resolvedModules.includes('backend.redis'))
  assert.ok(manifest.resolvedModules.includes('backend.openapi'))
  assert.equal(run(project, ['diff']).status, 0)
  assert.equal(run(project, ['doctor']).status, 0)
})
