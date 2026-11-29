import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

const repositoryRoot = path.resolve(import.meta.dirname, '../..')

function resolveNpmCliJs(): string | undefined {
  const envPath = process.env.npm_execpath
  if (envPath !== undefined && /\.[cm]?js$/iu.test(envPath) && existsSync(envPath)) {
    return envPath
  }
  const adjacentNpmCli = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js')
  if (existsSync(adjacentNpmCli)) {
    return adjacentNpmCli
  }
  return undefined
}

function quoteCmdArgument(argument: string): string {
  return /[\s"&()^<>|]/u.test(argument) ? `"${argument.replaceAll('"', '""')}"` : argument
}

function execWindowsBatch(batchFile: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }): string {
  const comSpec = process.env.ComSpec ?? 'cmd.exe'
  const commandLine = `"${[batchFile, ...args].map(quoteCmdArgument).join(' ')}"`
  const result = spawnSync(comSpec, ['/d', '/s', '/c', commandLine], {
    cwd: options.cwd,
    env: options.env,
    encoding: 'utf8',
    windowsVerbatimArguments: true,
  })
  if (result.error !== undefined) throw result.error
  if (result.status !== 0) {
    throw new Error(`Command failed (${String(result.status)}): ${batchFile} ${args.join(' ')}\n${result.stderr}`)
  }
  return result.stdout
}

function runNpm(args: string[], cwd: string): void {
  const npmCliJs = resolveNpmCliJs()
  if (npmCliJs !== undefined) {
    execFileSync(process.execPath, [npmCliJs, ...args], { cwd, stdio: 'pipe' })
    return
  }
  if (process.platform === 'win32') {
    execWindowsBatch('npm.cmd', args, { cwd, env: process.env })
    return
  }
  execFileSync('npm', args, { cwd, stdio: 'pipe' })
}

function runBinary(binary: string, args: string[], env: NodeJS.ProcessEnv, cwd: string): string {
  if (process.platform === 'win32') {
    return execWindowsBatch(binary, args, { cwd, env })
  }
  return execFileSync(binary, args, { cwd, env, encoding: 'utf8' })
}

test('published tarball installs and runs without registry or source paths', async () => {
  const rootPackage = JSON.parse(await readFile(path.join(repositoryRoot, 'package.json'), 'utf8')) as { version: string }
  runNpm(['run', 'build'], repositoryRoot)
  const cache = await mkdtemp(path.join(tmpdir(), 'rulecast-pack-cache-'))
  const packDirectory = await mkdtemp(path.join(tmpdir(), 'rulecast-pack-'))
  const installDirectory = await mkdtemp(path.join(tmpdir(), 'rulecast-install-'))
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-packed-project-'))
  const globalHome = await mkdtemp(path.join(tmpdir(), 'rulecast-packed-global-'))
  runNpm(['pack', '--pack-destination', packDirectory, '--cache', cache], repositoryRoot)
  const tarball = path.join(packDirectory, `linglab-rulecast-${rootPackage.version}.tgz`)
  await writeFile(path.join(installDirectory, 'package.json'), '{"private":true}\n')
  runNpm(['install', tarball, '--cache', cache, '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], installDirectory)
  const installedPackage = JSON.parse(await readFile(path.join(installDirectory, 'node_modules/@linglab/rulecast/package.json'), 'utf8')) as {
    name: string
    bin: { rulecast: string }
    publishConfig: { access: string }
  }
  assert.equal(installedPackage.name, '@linglab/rulecast')
  assert.equal(installedPackage.bin.rulecast, 'dist/cli.js')
  assert.equal(installedPackage.publishConfig.access, 'public')

  const binary = path.join(installDirectory, `node_modules/.bin/rulecast${process.platform === 'win32' ? '.cmd' : ''}`)
  const env = { ...process.env, RULECAST_GLOBAL_HOME: globalHome }
  assert.equal(runBinary(binary, ['--version'], env, installDirectory).trim(), rootPackage.version)
  assert.equal(runBinary(binary, ['-v'], env, installDirectory).trim(), rootPackage.version)
  runBinary(binary, ['init', '--cwd', project, '--common', '--frontend', '--modules', 'frontend.vue-router', '--agents', 'cursor,codex,claude', '--with-deps', '--yes'], env, installDirectory)
  runBinary(binary, ['diff', '--cwd', project], env, installDirectory)
  runBinary(binary, ['doctor', '--cwd', project], env, installDirectory)
  const manifest = JSON.parse(await readFile(path.join(project, '.rulecast/manifest.json'), 'utf8')) as { generator: { name: string }; scope?: string }
  assert.equal(manifest.generator.name, 'rulecast')
  assert.equal(manifest.scope, undefined)
  const commonSecurity = await readFile(path.join(project, '.cursor/rules/rulecast-common-security.mdc'), 'utf8')
  assert.match(commonSecurity, /^alwaysApply: true$/mu)
  const vueStructure = await readFile(path.join(project, '.cursor/rules/rulecast-frontend-vue-project-structure.mdc'), 'utf8')
  assert.match(vueStructure, /src\/views\/<module>\/<page-name>\/index\.vue/u)
  const generated = `${await readFile(path.join(project, 'AGENTS.md'), 'utf8')}\n${await readFile(path.join(project, '.cursor/rules/rulecast-frontend-vue-router.mdc'), 'utf8')}`
  for (const forbiddenRepo of [repositoryRoot, repositoryRoot.replaceAll('\\', '/')]) {
    assert.ok(!generated.includes(forbiddenRepo))
  }
  assert.ok(!generated.includes('node_modules'))
  assert.ok(!generated.includes('.npm/_npx'))

  runBinary(binary, ['init', '-g', '--common', '--agents', 'cursor,codex,claude,qoder,vscode', '--yes'], env, installDirectory)
  runBinary(binary, ['diff', '-g'], env, installDirectory)
  runBinary(binary, ['doctor', '-g'], env, installDirectory)
  const globalManifest = JSON.parse(await readFile(path.join(globalHome, '.rulecast/manifest.json'), 'utf8')) as { generator: { name: string }; scope?: string }
  assert.equal(globalManifest.generator.name, 'rulecast')
  assert.equal(globalManifest.scope, 'global')
  const globalCursorSkill = await readFile(path.join(globalHome, '.cursor/skills/rulecast-common-security/SKILL.md'), 'utf8')
  assert.match(globalCursorSkill, /^---\nname: "rulecast-common-security"/u)
  const globalCodexAgents = await readFile(path.join(globalHome, '.codex/AGENTS.md'), 'utf8')
  assert.match(globalCodexAgents, /~\/\.rulecast\/rules\/codex\/rulecast-common-security\.md/u)
  for (const forbiddenRepo of [repositoryRoot, repositoryRoot.replaceAll('\\', '/')]) {
    assert.ok(!globalCodexAgents.includes(forbiddenRepo))
  }
  for (const forbiddenHome of [globalHome, globalHome.replaceAll('\\', '/')]) {
    assert.ok(!globalCodexAgents.includes(forbiddenHome))
  }
})
