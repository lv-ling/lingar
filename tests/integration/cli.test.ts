import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, access, mkdir, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { sha256 } from '../../src/manifest/manifest.js'

const rootDirectory = path.resolve(import.meta.dirname, '../..')
const cli = path.join(rootDirectory, 'src/cli.ts')
const tsxLoader = import.meta.resolve('tsx')

function run(project: string, args: string[]) {
  return spawnSync(process.execPath, ['--import', tsxLoader, cli, ...args, '--cwd', project], { cwd: rootDirectory, encoding: 'utf8' })
}

function runRaw(args: string[], options: { cwd?: string; globalHome?: string } = {}) {
  return spawnSync(process.execPath, ['--import', tsxLoader, cli, ...args], {
    cwd: options.cwd ?? rootDirectory,
    encoding: 'utf8',
    env: {
      ...process.env,
      ...(options.globalHome === undefined ? {} : { RULECAST_GLOBAL_HOME: options.globalHome }),
    },
  })
}

function runGlobal(globalHome: string, args: string[], cwd?: string) {
  return runRaw(args, { globalHome, ...(cwd === undefined ? {} : { cwd }) })
}

test('non-interactive init requires dependency and write authorization', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-no-auth-'))
  const result = run(project, ['init', '--frontend', '--modules', 'frontend.vue-router', '--agents', 'cursor', '--yes'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /DEPENDENCY_AUTH_REQUIRED/u)
  await assert.rejects(access(path.join(project, '.rulecast/manifest.json')))
})

test('i18n, storage and interaction modules generate independent scoped rules without forcing vue when framework is none', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-frontend-modules-'))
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
  const i18n = await readFile(path.join(project, '.cursor/rules/rulecast-frontend-i18n.mdc'), 'utf8')
  const storage = await readFile(path.join(project, '.cursor/rules/rulecast-frontend-storage.mdc'), 'utf8')
  const interaction = await readFile(path.join(project, '.cursor/rules/rulecast-frontend-interaction.mdc'), 'utf8')
  assert.match(i18n, /Intl\.NumberFormat/u)
  assert.match(storage, /HttpOnly/u)
  assert.match(storage, /localStorage/u)
  assert.match(interaction, /danger\/warning 确认/u)
  await assert.rejects(access(path.join(project, '.cursor/rules/rulecast-frontend-vue-framework.mdc')))
  assert.equal(run(project, ['doctor']).status, 0)
})

test('common rules, monorepo domain roots, Cursor alwaysApply and Claude global rules work end to end', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-monorepo-common-'))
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

  const cursorCommon = await readFile(path.join(project, '.cursor/rules/rulecast-common-security.mdc'), 'utf8')
  const cursorVue = await readFile(path.join(project, '.cursor/rules/rulecast-frontend-vue-framework.mdc'), 'utf8')
  const cursorSpring = await readFile(path.join(project, '.cursor/rules/rulecast-backend-java-spring-boot-transactions.mdc'), 'utf8')
  const claudeCommon = await readFile(path.join(project, '.claude/rules/rulecast/common-git.md'), 'utf8')
  const claudeTs = await readFile(path.join(project, '.claude/rules/rulecast/frontend-typescript.md'), 'utf8')

  assert.match(cursorCommon, /^alwaysApply: true$/mu)
  assert.match(cursorVue, /^alwaysApply: false$/mu)
  assert.match(cursorVue, /apps\/web\/\*\*\/src\/\*\*\/\*\.vue/u)
  assert.match(cursorSpring, /services\/order\/\*\*\/src\/main\/java\/\*\*\/\*ServiceImpl\.java/u)
  assert.doesNotMatch(claudeCommon, /^---\npaths:/u)
  assert.match(claudeTs, /^---\npaths:\n {2}- "apps\/web\/\*\*\/\*\.ts"/u)

  assert.equal(run(project, ['remove', 'git', '--yes']).status, 0)
  await assert.rejects(access(path.join(project, '.claude/rules/rulecast/common-git.md')))
  assert.equal(run(project, ['add', 'common.git', '--yes']).status, 0)
  assert.equal(run(project, ['doctor']).status, 0)
})

test('all backend modules generate shared + java focused rules for every agent', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-backend-modules-'))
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
  assert.match(await readFile(path.join(project, '.cursor/rules/rulecast-backend-java-language.mdc'), 'utf8'), /# Java 语言与类型规则/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/rulecast-backend-java-language.mdc'), 'utf8'), /sealed interface/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/rulecast-backend-redis-cache.mdc'), 'utf8'), /# Redis 缓存建模规则/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/rulecast-backend-java-redis.mdc'), 'utf8'), /StringRedisTemplate/u)
  assert.match(await readFile(path.join(project, '.qoder/rules/rulecast/backend-java-spring-boot-observability.md'), 'utf8'), /低基数/u)
  assert.match(await readFile(path.join(project, '.claude/rules/rulecast/backend-java-spring-security-authorization.md'), 'utf8'), /租户隔离/u)
  assert.match(await readFile(path.join(project, '.github/instructions/rulecast-backend-openapi-compatibility-governance.instructions.md'), 'utf8'), /semantic diff/u)
  assert.match(await readFile(path.join(project, '.github/instructions/rulecast-backend-java-openapi.instructions.md'), 'utf8'), /GroupedOpenApi/u)
  assert.equal(run(project, ['diff']).status, 0)
  assert.equal(run(project, ['doctor']).status, 0)
})

test('init is idempotent and shared content survives target changes', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-init-'))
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
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-drift-'))
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const target = path.join(project, '.cursor/rules/rulecast-frontend-vue-framework.mdc')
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
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-commands-'))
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
  const manifest = JSON.parse(await readFile(path.join(project, '.rulecast/manifest.json'), 'utf8')) as { catalog: { version: string }; explicitModules: string[] }
  assert.equal(manifest.catalog.version, '1.5.0')
  assert.ok(!manifest.explicitModules.includes('backend.java.mybatis-plus'))
  assert.ok(!manifest.explicitModules.includes('backend.java.redis'))
  assert.ok(manifest.explicitModules.includes('common.security'))
})

test('validated custom rules participate in target sync', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-custom-sync-'))
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const customDirectory = path.join(project, '.rulecast/rules/custom/frontend/vue')
  await mkdir(customDirectory, { recursive: true })
  await writeFile(path.join(customDirectory, 'component-boundary.md'), '---\nid: custom.frontend.vue.component-boundary\ntitle: 组件边界\ndescription: 项目组件边界\nglobs:\n  - "**/src/**/*.vue"\n---\n# 组件边界\n\n页面不得直接访问底层存储。\n')
  const sync = run(project, ['target', 'sync', '--yes'])
  assert.equal(sync.status, 0, sync.stderr)
  const generated = path.join(project, '.cursor/rules/rulecast-custom-frontend-vue-component-boundary.mdc')
  assert.match(await readFile(generated, 'utf8'), /页面不得直接访问底层存储/u)
  assert.equal(run(project, ['doctor']).status, 0)
})

test('agents auto uses product-specific traces and ignores .vscode alone', async () => {
  const detectedProject = await mkdtemp(path.join(tmpdir(), 'rulecast-auto-'))
  await mkdir(path.join(detectedProject, '.cursor'), { recursive: true })
  assert.equal(run(detectedProject, ['init', '--frontend', '--agents', 'auto', '--with-deps', '--yes']).status, 0)
  assert.match(run(detectedProject, ['target', 'list']).stdout, /enabled\tcursor/u)

  const vscodeOnly = await mkdtemp(path.join(tmpdir(), 'rulecast-vscode-only-'))
  await mkdir(path.join(vscodeOnly, '.vscode'), { recursive: true })
  const result = run(vscodeOnly, ['init', '--frontend', '--agents', 'auto', '--with-deps', '--yes'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /AGENT_AUTO_EMPTY/u)
})

test('generation refuses symlinked managed directories', { skip: process.platform === 'win32' }, async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-symlink-'))
  const outside = await mkdtemp(path.join(tmpdir(), 'rulecast-outside-'))
  await symlink(outside, path.join(project, '.cursor'))
  const result = run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /PATH_SYMLINK/u)
  await assert.rejects(access(path.join(outside, 'rules')))
})

test('target sync preserves the catalog lock and update changes it explicitly', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-version-lock-'))
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const manifestPath = path.join(project, '.rulecast/manifest.json')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  manifest.catalog.version = '0.9.0'
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  const sync = run(project, ['target', 'sync', '--yes'])
  assert.equal(sync.status, 2)
  assert.match(sync.stderr, /CATALOG_VERSION_MISMATCH/u)
  const update = run(project, ['update', '--yes', '--force'])
  assert.equal(update.status, 0, update.stderr)
  const updated = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  assert.equal(updated.catalog.version, '1.5.0')
})

test('v1.3 to v1.4 rulecast update migrates redis and openapi split rules transactionally', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-v13-to-v14-upgrade-'))
  const managedDirectory = path.join(project, '.cursor/rules')
  const stateDirectory = path.join(project, '.rulecast')
  const oldRedisPath = '.cursor/rules/rulecast-backend-java-redis-cache.mdc'
  const oldOpenapiPath = '.cursor/rules/rulecast-backend-java-openapi-api-documentation.mdc'
  const oldRedisContent = '# Old v1.3 Java Redis cache rule\n'
  const oldOpenapiContent = '# Old v1.3 Java OpenAPI rule\n'

  await mkdir(managedDirectory, { recursive: true })
  await mkdir(stateDirectory, { recursive: true })
  await writeFile(path.join(project, oldRedisPath), oldRedisContent)
  await writeFile(path.join(project, oldOpenapiPath), oldOpenapiContent)
  await writeFile(
    path.join(stateDirectory, 'rulecast.config.yaml'),
    'version: 1\nruleLanguage: zh-CN\ndomains:\n  backend:\n    language: java\n    framework: spring-boot\n    modules:\n      - openapi\n      - redis\nagents:\n  - cursor\ncustomRulesDir: .rulecast/rules/custom\n',
  )
  await writeFile(path.join(stateDirectory, 'manifest.json'), `${JSON.stringify({
    schemaVersion: 1,
    generator: { name: 'rulecast', version: '1.0.0' },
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
  assert.match(updated.stdout, /DELETE\s+\.cursor\/rules\/rulecast-backend-java-redis-cache\.mdc/u)
  assert.match(updated.stdout, /DELETE\s+\.cursor\/rules\/rulecast-backend-java-openapi-api-documentation\.mdc/u)
  assert.match(updated.stdout, /ADD\s+\.cursor\/rules\/rulecast-backend-redis-cache\.mdc/u)
  assert.match(updated.stdout, /ADD\s+\.cursor\/rules\/rulecast-backend-java-redis\.mdc/u)
  assert.match(updated.stdout, /ADD\s+\.cursor\/rules\/rulecast-backend-openapi-api-documentation\.mdc/u)
  assert.match(updated.stdout, /ADD\s+\.cursor\/rules\/rulecast-backend-java-openapi\.mdc/u)
  assert.match(updated.stdout, /备份/u)

  await assert.rejects(access(path.join(project, oldRedisPath)))
  await assert.rejects(access(path.join(project, oldOpenapiPath)))
  assert.match(await readFile(path.join(project, '.cursor/rules/rulecast-backend-redis-cache.mdc'), 'utf8'), /# Redis 缓存建模规则/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/rulecast-backend-java-redis.mdc'), 'utf8'), /# Spring Data Redis 集成规则/u)
  assert.match(await readFile(path.join(project, '.cursor/rules/rulecast-backend-java-openapi.mdc'), 'utf8'), /# Springdoc OpenAPI 集成规则/u)

  const manifest = JSON.parse(await readFile(path.join(stateDirectory, 'manifest.json'), 'utf8')) as {
    generator: { name: string }
    catalog: { version: string }
    resolvedModules: string[]
  }
  assert.equal(manifest.generator.name, 'rulecast')
  assert.equal(manifest.catalog.version, '1.5.0')
  assert.ok(manifest.resolvedModules.includes('backend.redis'))
  assert.ok(manifest.resolvedModules.includes('backend.openapi'))
  assert.equal(run(project, ['diff']).status, 0)
  assert.equal(run(project, ['doctor']).status, 0)
})

test('short flags -h and -v work and document -g, --global', async () => {
  const globalHome = await mkdtemp(path.join(tmpdir(), 'rulecast-short-flags-'))
  const helpResult = runGlobal(globalHome, ['-h'])
  assert.equal(helpResult.status, 0)
  assert.match(helpResult.stdout, /-g, --global/u)

  const pkg = JSON.parse(await readFile(path.join(rootDirectory, 'package.json'), 'utf8')) as { version: string }
  const versionResult = runGlobal(globalHome, ['-v'])
  assert.equal(versionResult.status, 0)
  assert.equal(versionResult.stdout.trim(), pkg.version)
})

test('multi-module add/remove, domain auto-enablement with --with-deps, and MODULE_UNKNOWN recovery work', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-multi-and-autodomain-'))
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)

  // Non-TTY without --with-deps still rejects cross-domain add with DOMAIN_DISABLED
  const domainBlocked = run(project, ['add', 'backend.java.redis', '--yes'])
  assert.equal(domainBlocked.status, 1)
  assert.match(domainBlocked.stderr, /DOMAIN_DISABLED/u)

  // Unknown module prints helpful recovery guidance
  const unknownMod = run(project, ['add', 'nonexistent.module', '--yes'])
  assert.equal(unknownMod.status, 1)
  assert.match(unknownMod.stderr, /MODULE_UNKNOWN/u)
  assert.match(unknownMod.stderr, /rulecast list/u)
  assert.match(unknownMod.stderr, /rulecast add/u)

  // Cross-domain add with --with-deps auto-initializes backend (language: java, omitting framework when spring-boot is not required)
  const addRedisAndCommon = run(project, ['add', 'backend.java.redis', 'common.security,common.git', '--with-deps', '--yes'])
  assert.equal(addRedisAndCommon.status, 0, addRedisAndCommon.stderr)
  assert.match(addRedisAndCommon.stdout, /依赖补齐：backend\.java, backend\.redis/u)
  const configAfterRedis = await readFile(path.join(project, '.rulecast/rulecast.config.yaml'), 'utf8')
  assert.match(configAfterRedis, /language: java/u)
  assert.doesNotMatch(configAfterRedis, /framework: spring-boot/u)
  await access(path.join(project, '.cursor/rules/rulecast-backend-java-redis.mdc'))
  await access(path.join(project, '.cursor/rules/rulecast-common-security.mdc'))
  await access(path.join(project, '.cursor/rules/rulecast-common-git.mdc'))

  // Multi-module remove (space + comma separated) in one transaction
  const multiRemove = run(project, ['remove', 'common.git', 'frontend.axios,backend.java.redis', '--yes'])
  assert.equal(multiRemove.status, 0, multiRemove.stderr)
  await assert.rejects(access(path.join(project, '.cursor/rules/rulecast-common-git.mdc')))
  await assert.rejects(access(path.join(project, '.cursor/rules/rulecast-backend-java-redis.mdc')))
  await access(path.join(project, '.cursor/rules/rulecast-common-security.mdc'))

  // Fresh common-only project: adding backend.java.spring-security with --with-deps auto-sets framework: spring-boot
  const project2 = await mkdtemp(path.join(tmpdir(), 'rulecast-autodomain-fw-'))
  assert.equal(run(project2, ['init', '--common', '--agents', 'cursor', '--yes']).status, 0)
  const addSpringSec = run(project2, ['add', 'backend.java.spring-security', 'frontend.pinia', '--with-deps', '--yes'])
  assert.equal(addSpringSec.status, 0, addSpringSec.stderr)
  const config2 = await readFile(path.join(project2, '.rulecast/rulecast.config.yaml'), 'utf8')
  assert.match(config2, /framework: spring-boot/u)
  assert.match(config2, /framework: vue/u)
  assert.equal(run(project2, ['doctor']).status, 0)
})

test('global mode (-g / --global) supports full lifecycle across all 5 agents and preserves unmanaged user blocks', async () => {
  const globalHome = await mkdtemp(path.join(tmpdir(), 'rulecast-global-lifecycle-'))
  await mkdir(path.join(globalHome, '.codex'), { recursive: true })
  await mkdir(path.join(globalHome, '.claude'), { recursive: true })
  await writeFile(path.join(globalHome, '.codex/AGENTS.md'), '# Global Codex user preferences\n')
  await writeFile(path.join(globalHome, '.claude/CLAUDE.md'), '# Global Claude user preferences\n')

  const init = runGlobal(globalHome, ['init', '-g', '--common', '--agents', 'cursor,codex,claude,qoder,vscode', '--yes'])
  assert.equal(init.status, 0, init.stderr)

  const configYaml = await readFile(path.join(globalHome, '.rulecast/rulecast.config.yaml'), 'utf8')
  assert.match(configYaml, /^version: 1\nscope: global\n/u)
  const manifest = JSON.parse(await readFile(path.join(globalHome, '.rulecast/manifest.json'), 'utf8')) as {
    scope?: string
    agents: string[]
    explicitModules: string[]
  }
  assert.equal(manifest.scope, 'global')
  assert.deepEqual(manifest.explicitModules, ['common.git', 'common.security'])

  const cursorSkill = await readFile(path.join(globalHome, '.cursor/skills/rulecast-common-security/SKILL.md'), 'utf8')
  assert.match(cursorSkill, /^---\nname: "rulecast-common-security"\ndescription: ".*（适用范围：\*\*\/\*）"\n---\n\n# 跨栈安全基线规则/u)
  await access(path.join(globalHome, '.cursor/skills/rulecast-common-git/SKILL.md'))

  const codexAgents = await readFile(path.join(globalHome, '.codex/AGENTS.md'), 'utf8')
  assert.match(codexAgents, /# Global Codex user preferences/u)
  assert.match(codexAgents, /~\/\.rulecast\/rules\/codex\/rulecast-common-security\.md/u)
  await access(path.join(globalHome, '.rulecast/rules/codex/rulecast-common-security.md'))

  const claudeRoot = await readFile(path.join(globalHome, '.claude/CLAUDE.md'), 'utf8')
  assert.match(claudeRoot, /# Global Claude user preferences/u)
  const claudeRule = await readFile(path.join(globalHome, '.claude/rules/rulecast/common-security.md'), 'utf8')
  assert.doesNotMatch(claudeRule, /^---\npaths:/u)

  await access(path.join(globalHome, '.qoder/AGENTS.md'))
  await access(path.join(globalHome, '.qoder/rules/rulecast/common-security.md'))
  await access(path.join(globalHome, '.copilot/copilot-instructions.md'))
  await access(path.join(globalHome, '.copilot/instructions/rulecast-common-security.instructions.md'))

  assert.equal(runGlobal(globalHome, ['diff', '-g']).status, 0)
  const doctor = runGlobal(globalHome, ['doctor', '-g'])
  assert.equal(doctor.status, 0, doctor.stderr)
  assert.match(doctor.stdout, /RuleCast 全局状态健康/u)

  const listBefore = runGlobal(globalHome, ['list', '-g'])
  assert.equal(listBefore.status, 0)
  assert.match(listBefore.stdout, /enabled\tcommon\.git/u)
  assert.match(listBefore.stdout, /enabled\tcommon\.security/u)

  assert.equal(runGlobal(globalHome, ['remove', '-g', 'git', '--yes']).status, 0)
  await assert.rejects(access(path.join(globalHome, '.cursor/skills/rulecast-common-git/SKILL.md')))
  await assert.rejects(access(path.join(globalHome, '.cursor/skills/rulecast-common-git')))
  assert.equal(runGlobal(globalHome, ['add', '-g', 'common.git', '--yes']).status, 0)
  await access(path.join(globalHome, '.cursor/skills/rulecast-common-git/SKILL.md'))

  const customDir = path.join(globalHome, '.rulecast/rules/custom/common')
  await mkdir(customDir, { recursive: true })
  await writeFile(
    path.join(customDir, 'audit.md'),
    '---\nid: custom.common.audit\ntitle: 全局审计约定\ndescription: 个人全局审计规则\nglobs:\n  - "**/*"\n---\n# 全局审计约定\n\n不在日志中输出个人令牌。\n',
  )
  assert.equal(runGlobal(globalHome, ['target', 'sync', '-g', '--yes']).status, 0)
  await access(path.join(globalHome, '.cursor/skills/rulecast-custom-common-audit/SKILL.md'))

  const removeCodex = runGlobal(globalHome, ['target', 'remove', '-g', 'codex', '--yes'])
  assert.equal(removeCodex.status, 0, removeCodex.stderr)
  const codexAfterRemove = await readFile(path.join(globalHome, '.codex/AGENTS.md'), 'utf8')
  assert.equal(codexAfterRemove.trim(), '# Global Codex user preferences')
  await assert.rejects(access(path.join(globalHome, '.rulecast/rules/codex/rulecast-common-security.md')))

  const removeClaude = runGlobal(globalHome, ['target', 'remove', '-g', 'claude', '--yes'])
  assert.equal(removeClaude.status, 0, removeClaude.stderr)
  const claudeAfterRemove = await readFile(path.join(globalHome, '.claude/CLAUDE.md'), 'utf8')
  assert.equal(claudeAfterRemove.trim(), '# Global Claude user preferences')
  await assert.rejects(access(path.join(globalHome, '.claude/rules/rulecast/common-security.md')))

  const manifestPath = path.join(globalHome, '.rulecast/manifest.json')
  const outdatedManifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  outdatedManifest.catalog.version = '1.3.0'
  await writeFile(manifestPath, `${JSON.stringify(outdatedManifest, null, 2)}\n`)
  assert.equal(runGlobal(globalHome, ['target', 'sync', '-g', '--yes']).status, 2)
  const updated = runGlobal(globalHome, ['update', '--global', '--yes', '--force'])
  assert.equal(updated.status, 0, updated.stderr)
  assert.equal(runGlobal(globalHome, ['diff', '--global']).status, 0)
  assert.equal(runGlobal(globalHome, ['doctor', '--global']).status, 0)
})

test('global --agents auto inspects global agent dot-directories', async () => {
  const globalHome = await mkdtemp(path.join(tmpdir(), 'rulecast-global-auto-'))
  await Promise.all(
    ['.cursor', '.codex', '.claude', '.qoder', '.copilot'].map((dir) => mkdir(path.join(globalHome, dir), { recursive: true })),
  )
  const init = runGlobal(globalHome, ['init', '-g', '--common', '--agents', 'auto', '--yes'])
  assert.equal(init.status, 0, init.stderr)
  const targetList = runGlobal(globalHome, ['target', 'list', '-g'])
  assert.equal(targetList.status, 0)
  for (const agent of ['cursor', 'codex', 'claude', 'qoder', 'vscode']) {
    assert.match(targetList.stdout, new RegExp(`enabled\\t${agent}`, 'u'))
  }
})

test('global conflict and isolation checks protect disk and prevent cross-scope misuse', async () => {
  const globalHome = await mkdtemp(path.join(tmpdir(), 'rulecast-global-isolated-'))
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-project-isolated-'))

  const cwdConflict = runRaw(['init', '-g', '--cwd', project, '--common', '--agents', 'cursor', '--yes'], { globalHome })
  assert.equal(cwdConflict.status, 1)
  assert.match(cwdConflict.stderr, /ARGUMENT_CONFLICT/u)
  assert.match(cwdConflict.stderr, /--global 与 --cwd 不能同时使用/u)
  await assert.rejects(access(path.join(project, '.rulecast')))
  await assert.rejects(access(path.join(globalHome, '.rulecast')))

  const feRootConflict = runGlobal(globalHome, ['init', '-g', '--frontend', '--frontend-root', 'apps/web', '--agents', 'cursor', '--with-deps', '--yes'])
  assert.equal(feRootConflict.status, 1)
  assert.match(feRootConflict.stderr, /ARGUMENT_INVALID/u)
  await assert.rejects(access(path.join(globalHome, '.rulecast')))

  const beRootConflict = runGlobal(globalHome, ['init', '--global', '--backend', '--backend-root', 'services/order', '--agents', 'cursor', '--with-deps', '--yes'])
  assert.equal(beRootConflict.status, 1)
  assert.match(beRootConflict.stderr, /ARGUMENT_INVALID/u)
  await assert.rejects(access(path.join(globalHome, '.rulecast')))

  // Initialize project locally and global home separately, verifying mutual isolation
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  assert.equal(runGlobal(globalHome, ['init', '-g', '--common', '--agents', 'claude,codex,cursor', '--yes'], project).status, 0)

  await assert.rejects(access(path.join(project, '.cursor/skills')))
  await assert.rejects(access(path.join(globalHome, '.cursor/rules')))
  assert.equal(run(project, ['doctor']).status, 0)
  assert.equal(runGlobal(globalHome, ['doctor', '-g'], project).status, 0)

  // Scope mismatch guards when pointing --cwd at globalHome or RULECAST_GLOBAL_HOME at project
  const accidentalCwdOnGlobal = run(globalHome, ['list'])
  assert.equal(accidentalCwdOnGlobal.status, 1)
  assert.match(accidentalCwdOnGlobal.stderr, /CONFIG_INVALID/u)

  const accidentalInitOnGlobal = run(globalHome, ['init', '--common', '--agents', 'cursor', '--yes'])
  assert.equal(accidentalInitOnGlobal.status, 1)
  assert.match(accidentalInitOnGlobal.stderr, /CONFIG_INVALID/u)

  const accidentalGlobalOnProject = runGlobal(project, ['diff', '-g'])
  assert.equal(accidentalGlobalOnProject.status, 1)
  assert.match(accidentalGlobalOnProject.stderr, /CONFIG_INVALID/u)

  const accidentalGlobalInitOnProject = runGlobal(project, ['init', '-g', '--common', '--agents', 'cursor', '--yes'])
  assert.equal(accidentalGlobalInitOnProject.status, 1)
  assert.match(accidentalGlobalInitOnProject.stderr, /CONFIG_INVALID/u)
})

test('react, nextjs, tailwindcss and unocss stacks generate rules cleanly, allow coexistence with overlap hints, and re-init upgrades old catalog locks', async () => {
  const nextProject = await mkdtemp(path.join(tmpdir(), 'rulecast-nextjs-tailwind-'))
  const nextInit = run(nextProject, [
    'init',
    '--common',
    '--frontend',
    '--frontend-framework', 'nextjs',
    '--modules', 'frontend.tailwindcss',
    '--agents', 'cursor,codex,claude,qoder,vscode',
    '--with-deps',
    '--yes',
  ])
  assert.equal(nextInit.status, 0, nextInit.stderr)
  assert.match(await readFile(path.join(nextProject, '.cursor/rules/rulecast-frontend-nextjs-app-router.mdc'), 'utf8'), /await params/u)
  assert.match(await readFile(path.join(nextProject, '.claude/rules/rulecast/frontend-react-components.md'), 'utf8'), /React 19/u)
  assert.match(await readFile(path.join(nextProject, '.github/instructions/rulecast-frontend-tailwindcss.instructions.md'), 'utf8'), /Tailwind CSS/u)
  assert.equal(run(nextProject, ['diff']).status, 0)
  assert.equal(run(nextProject, ['doctor']).status, 0)

  // Adding UnoCSS and Vite alongside Next.js + Tailwind CSS is allowed and warns about overlap
  const addUno = run(nextProject, ['add', 'unocss', 'vite', '--yes'])
  assert.equal(addUno.status, 0, addUno.stderr)
  assert.match(addUno.stderr, /职责重叠：/u)
  assert.match(await readFile(path.join(nextProject, '.cursor/rules/rulecast-frontend-unocss.mdc'), 'utf8'), /@unocss\/postcss/u)
  assert.equal(run(nextProject, ['doctor']).status, 0)

  // Re-running init on a project locked to an older catalog (1.4.0) seamlessly upgrades to 1.5.0
  const manifestPath = path.join(nextProject, '.rulecast/manifest.json')
  const oldManifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  oldManifest.catalog.version = '1.4.0'
  await writeFile(manifestPath, `${JSON.stringify(oldManifest, null, 2)}\n`)

  const reInit = run(nextProject, [
    'init',
    '--frontend',
    '--frontend-framework', 'react',
    '--modules', 'frontend.vite,frontend.unocss',
    '--agents', 'cursor',
    '--with-deps',
    '--yes',
  ])
  assert.equal(reInit.status, 0, reInit.stderr)
  const upgradedManifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  assert.equal(upgradedManifest.catalog.version, '1.5.0')
  assert.match(await readFile(path.join(nextProject, '.cursor/rules/rulecast-frontend-react-hooks-state.mdc'), 'utf8'), /useEffect/u)
  assert.equal(run(nextProject, ['doctor']).status, 0)
})
