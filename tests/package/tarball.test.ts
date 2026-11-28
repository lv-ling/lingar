import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

const repositoryRoot = path.resolve(import.meta.dirname, '../..')

test('published tarball installs and runs without registry or source paths', async () => {
  execFileSync('npm', ['run', 'build'], { cwd: repositoryRoot, stdio: 'pipe' })
  const cache = await mkdtemp(path.join(tmpdir(), 'rulecast-pack-cache-'))
  const packDirectory = await mkdtemp(path.join(tmpdir(), 'rulecast-pack-'))
  const installDirectory = await mkdtemp(path.join(tmpdir(), 'rulecast-install-'))
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-packed-project-'))
  const globalHome = await mkdtemp(path.join(tmpdir(), 'rulecast-packed-global-'))
  execFileSync('npm', ['pack', '--pack-destination', packDirectory, '--cache', cache], { cwd: repositoryRoot, stdio: 'pipe' })
  const tarball = path.join(packDirectory, 'rulecast-1.0.0.tgz')
  execFileSync('npm', ['install', '--prefix', installDirectory, tarball, '--cache', cache, '--offline', '--ignore-scripts'], { cwd: repositoryRoot, stdio: 'pipe' })
  const binary = path.join(installDirectory, `node_modules/.bin/rulecast${process.platform === 'win32' ? '.cmd' : ''}`)
  const executionOptions = { encoding: 'utf8' as const, shell: process.platform === 'win32', env: { ...process.env, RULECAST_GLOBAL_HOME: globalHome } }
  assert.equal(execFileSync(binary, ['--version'], executionOptions).trim(), '1.0.0')
  assert.equal(execFileSync(binary, ['-v'], executionOptions).trim(), '1.0.0')
  execFileSync(binary, ['init', '--cwd', project, '--common', '--frontend', '--modules', 'frontend.vue-router', '--agents', 'cursor,codex,claude', '--with-deps', '--yes'], executionOptions)
  execFileSync(binary, ['diff', '--cwd', project], executionOptions)
  execFileSync(binary, ['doctor', '--cwd', project], executionOptions)
  const manifest = JSON.parse(await readFile(path.join(project, '.rulecast/manifest.json'), 'utf8')) as { generator: { name: string }; scope?: string }
  assert.equal(manifest.generator.name, 'rulecast')
  assert.equal(manifest.scope, undefined)
  const commonSecurity = await readFile(path.join(project, '.cursor/rules/rulecast-common-security.mdc'), 'utf8')
  assert.match(commonSecurity, /^alwaysApply: true$/mu)
  const vueStructure = await readFile(path.join(project, '.cursor/rules/rulecast-frontend-vue-project-structure.mdc'), 'utf8')
  assert.match(vueStructure, /src\/views\/<module>\/<page-name>\/index\.vue/u)
  const generated = `${await readFile(path.join(project, 'AGENTS.md'), 'utf8')}\n${await readFile(path.join(project, '.cursor/rules/rulecast-frontend-vue-router.mdc'), 'utf8')}`
  assert.ok(!generated.includes(repositoryRoot))
  assert.ok(!generated.includes('node_modules'))
  assert.ok(!generated.includes('.npm/_npx'))

  execFileSync(binary, ['init', '-g', '--common', '--agents', 'cursor,codex,claude,qoder,vscode', '--yes'], executionOptions)
  execFileSync(binary, ['diff', '-g'], executionOptions)
  execFileSync(binary, ['doctor', '-g'], executionOptions)
  const globalManifest = JSON.parse(await readFile(path.join(globalHome, '.rulecast/manifest.json'), 'utf8')) as { generator: { name: string }; scope?: string }
  assert.equal(globalManifest.generator.name, 'rulecast')
  assert.equal(globalManifest.scope, 'global')
  const globalCursorSkill = await readFile(path.join(globalHome, '.cursor/skills/rulecast-common-security/SKILL.md'), 'utf8')
  assert.match(globalCursorSkill, /^---\nname: "rulecast-common-security"/u)
  const globalCodexAgents = await readFile(path.join(globalHome, '.codex/AGENTS.md'), 'utf8')
  assert.match(globalCodexAgents, /~\/\.rulecast\/rules\/codex\/rulecast-common-security\.md/u)
  assert.ok(!globalCodexAgents.includes(repositoryRoot))
  assert.ok(!globalCodexAgents.includes(globalHome))
})
