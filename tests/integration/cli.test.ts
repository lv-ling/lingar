import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, access, mkdir, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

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
  const target = path.join(project, '.cursor/rules/lingar-frontend-vue.mdc')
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

test('rule and target management commands preserve the catalog lock', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-commands-'))
  assert.equal(run(project, ['init', '--backend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const blocked = run(project, ['add', 'mybatis-plus', '--yes'])
  assert.equal(blocked.status, 1)
  assert.match(blocked.stderr, /DEPENDENCY_AUTH_REQUIRED/u)
  assert.equal(run(project, ['add', 'mybatis-plus', '--with-deps', '--yes']).status, 0)
  assert.match(run(project, ['list']).stdout, /enabled\tbackend\.java\.mybatis-plus/u)
  assert.equal(run(project, ['target', 'add', 'claude', '--yes']).status, 0)
  assert.match(run(project, ['target', 'list']).stdout, /enabled\tclaude/u)
  assert.equal(run(project, ['remove', 'mybatis-plus', '--yes']).status, 0)
  assert.equal(run(project, ['update', '--yes']).status, 0)
  const manifest = JSON.parse(await readFile(path.join(project, '.lingar/manifest.json'), 'utf8')) as { catalog: { version: string }; explicitModules: string[] }
  assert.equal(manifest.catalog.version, '1.0.0')
  assert.ok(!manifest.explicitModules.includes('backend.java.mybatis-plus'))
})

test('validated custom rules participate in target sync', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'lingar-custom-sync-'))
  assert.equal(run(project, ['init', '--frontend', '--agents', 'cursor', '--with-deps', '--yes']).status, 0)
  const customDirectory = path.join(project, '.lingar/rules/custom/frontend/vue')
  await mkdir(customDirectory, { recursive: true })
  await writeFile(path.join(customDirectory, 'component-boundary.md'), '---\nid: custom.frontend.vue.component-boundary\ntitle: 组件边界\ndescription: 项目组件边界\nglobs:\n  - "src/**/*.vue"\n---\n# 组件边界\n\n页面不得直接访问底层存储。\n')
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
  assert.equal(updated.catalog.version, '1.0.0')
})
