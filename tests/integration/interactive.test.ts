import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { runCommand, type CommandOptions } from '../../src/commands/commands.js'
import { readConfig } from '../../src/config/config.js'
import { RuleCastError } from '../../src/errors.js'
import type { PromptInputStream, PromptOutputStream } from '../../src/ui/prompts.js'

// eslint-disable-next-line no-control-regex
const ANSI_REGEX = /\x1b\[[0-9;?]*[a-zA-Z]/gu

function createScriptedTty(steps: Array<{ match: RegExp; keys: string }>): {
  input: PromptInputStream & PassThrough
  output: PromptOutputStream & PassThrough
  getTranscript: () => string
} {
  let cursor = 0
  let buffer = ''
  const allChunks: string[] = []

  const input = Object.assign(new PassThrough(), {
    isTTY: true,
    isRaw: false,
    setRawMode(mode: boolean) {
      input.isRaw = mode
      return input
    },
  })

  const output = Object.assign(new PassThrough(), {
    isTTY: true,
    columns: 120,
  })

  output.on('data', (chunk: Buffer | string) => {
    const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8')
    allChunks.push(text)
    buffer += text.replace(ANSI_REGEX, '')
    while (cursor < steps.length && steps[cursor]!.match.test(buffer)) {
      const action = steps[cursor]!
      cursor += 1
      buffer = ''
      setImmediate(() => {
        input.write(action.keys)
      })
    }
  })

  return {
    input,
    output,
    getTranscript: () => allChunks.join('').replace(ANSI_REGEX, ''),
  }
}

function makeInteractiveOptions(
  cwd: string,
  tty: { input: PromptInputStream; output: PromptOutputStream },
  overrides: Partial<CommandOptions> = {},
): CommandOptions {
  return {
    cwd,
    yes: false,
    withDeps: false,
    force: false,
    values: new Map(),
    flags: new Set(),
    positionals: [],
    stdin: tty.input,
    stdout: tty.output,
    ...overrides,
  }
}

test('interactive init supports Step 1 scope switch to global, domain/framework/module/agent pickers, and confirm', async () => {
  const projectDir = await mkdtemp(path.join(tmpdir(), 'rulecast-tty-init-proj-'))
  const globalHome = await mkdtemp(path.join(tmpdir(), 'rulecast-tty-init-global-'))
  // Pre-create .claude in globalHome so Step 5 auto-detects and preselects 'claude'
  await mkdir(path.join(globalHome, '.claude'), { recursive: true })

  const tty = createScriptedTty([
    // Step 1: Scope -> Down arrow to pick 'global', Enter
    { match: /选择规则初始化范围/u, keys: '\x1b[B\r' },
    // Step 2: Domains -> 'common' is preselected; Down to 'frontend', Space to select, Enter
    { match: /选择要启用的规则领域/u, keys: '\x1b[B \r' },
    // Step 3: Frontend stack -> Up arrow wraps to 'none' (TypeScript only), Enter
    { match: /选择前端技术栈/u, keys: '\x1b[A\r' },
    // Step 4: Modules -> 'common.security' & 'common.git' are preselected; Down twice to 'frontend.vite', Space, Enter
    { match: /选择要安装的规则模块/u, keys: '\x1b[B\x1b[B \r' },
    // Step 5: Agents -> 'claude' was auto-detected in globalHome; also Space on index 0 ('cursor'), Enter
    { match: /选择要生成的目标 AI 编辑器/u, keys: ' \r' },
    // Plan confirmation -> Enter (initialValue: true)
    { match: /确认执行以上写入计划？/u, keys: '\r' },
  ])

  const options = makeInteractiveOptions(projectDir, tty, {
    env: { ...process.env, RULECAST_GLOBAL_HOME: globalHome },
  })
  const code = await runCommand('init', options)
  assert.equal(code, 0)
  assert.equal(options.global, true)
  assert.equal(options.cwd, globalHome)

  // Verify projectDir stayed untouched while globalHome received global rules
  await assert.rejects(access(path.join(projectDir, '.rulecast')))
  const globalConfig = await readConfig(globalHome, 'global')
  assert.equal(globalConfig.scope, 'global')
  assert.equal(globalConfig.domains.frontend?.language, 'typescript')
  assert.equal(globalConfig.domains.frontend?.framework, undefined)
  assert.deepEqual(globalConfig.domains.frontend?.modules, ['vite'])
  assert.deepEqual(globalConfig.agents, ['claude', 'cursor'])

  // Verify Vue-only modules (like frontend.pinia) were filtered out when frontend framework was 'none'
  const transcript = tty.getTranscript()
  assert.doesNotMatch(transcript, /frontend\.pinia/u)
  assert.match(transcript, /frontend\.vite/u)
})

test('interactive add, remove, and target add/remove work end-to-end with no positional arguments', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-tty-lifecycle-'))
  await mkdir(path.join(project, '.cursor'), { recursive: true })

  // 1) Interactive init in project mode (--cwd supplied so Step 1 skipped): select only 'frontend' (uncheck common), Vue stack, 0 add-ons, default detected 'cursor'
  const initTty = createScriptedTty([
    { match: /选择要启用的规则领域/u, keys: ' \x1b[B \r' },
    { match: /选择前端技术栈/u, keys: '\r' },
    { match: /选择要安装的规则模块/u, keys: '\r' },
    { match: /选择要生成的目标 AI 编辑器/u, keys: '\r' },
    { match: /确认执行以上写入计划？/u, keys: '\r' },
  ])
  assert.equal(
    await runCommand('init', makeInteractiveOptions(project, initTty, { values: new Map([['cwd', project]]) })),
    0,
  )

  // 2) Interactive add with no args: pick 'common.security' (index 0) and 'common.git' (index 1) -> Space, Down, Space, Enter, then confirm
  const addTty = createScriptedTty([
    { match: /选择要新增的规则模块/u, keys: ' \x1b[B \r' },
    { match: /确认执行以上写入计划？/u, keys: 'y' },
  ])
  assert.equal(await runCommand('add', makeInteractiveOptions(project, addTty)), 0)
  await access(path.join(project, '.cursor/rules/rulecast-common-security.mdc'))
  await access(path.join(project, '.cursor/rules/rulecast-common-git.mdc'))

  // 3) Interactive add backend.java.redisson on frontend-only project in TTY WITHOUT --with-deps -> auto-enables backend + deps!
  const crossDomainTty = createScriptedTty([
    { match: /确认执行以上写入计划？/u, keys: 'y' },
  ])
  assert.equal(
    await runCommand('add', makeInteractiveOptions(project, crossDomainTty, { positionals: ['redisson'] })),
    0,
  )
  const afterRedissonConfig = await readConfig(project)
  assert.equal(afterRedissonConfig.domains.backend?.language, 'java')
  assert.equal(afterRedissonConfig.domains.backend?.framework, undefined)
  assert.deepEqual(afterRedissonConfig.domains.backend?.modules, ['redisson'])
  await access(path.join(project, '.cursor/rules/rulecast-backend-java-redisson-coordination.mdc'))
  await access(path.join(project, '.cursor/rules/rulecast-backend-java-redis.mdc'))
  await access(path.join(project, '.cursor/rules/rulecast-backend-redis-cache.mdc'))

  // 4) Interactive remove with no args: removable list is ['backend.java.redisson', 'common.git', 'common.security'] -> select first two and remove in one transaction!
  const removeTty = createScriptedTty([
    { match: /选择要移除的规则模块/u, keys: ' \x1b[B \r' },
    { match: /确认执行以上写入计划？/u, keys: '\r' },
  ])
  assert.equal(await runCommand('remove', makeInteractiveOptions(project, removeTty)), 0)
  await assert.rejects(access(path.join(project, '.cursor/rules/rulecast-backend-java-redisson-coordination.mdc')))
  await assert.rejects(access(path.join(project, '.cursor/rules/rulecast-common-git.mdc')))
  await access(path.join(project, '.cursor/rules/rulecast-common-security.mdc'))

  // 5) Interactive target add with no args: unenabled agents are ['claude', 'codex', 'qoder', 'vscode'] -> press 'a' to select all 4!
  const targetAddTty = createScriptedTty([
    { match: /选择要新增的目标 AI 编辑器/u, keys: 'a\r' },
    { match: /确认执行以上写入计划？/u, keys: '\r' },
  ])
  assert.equal(await runCommand('target', makeInteractiveOptions(project, targetAddTty, { positionals: ['add'] })), 0)
  assert.deepEqual((await readConfig(project)).agents, ['claude', 'codex', 'cursor', 'qoder', 'vscode'])

  // Calling target add again when all 5 agents are enabled returns 0 immediately without hanging on prompts
  const noopTargetAddTty = createScriptedTty([])
  assert.equal(await runCommand('target', makeInteractiveOptions(project, noopTargetAddTty, { positionals: ['add'] })), 0)

  // 6) Interactive target remove: trying to remove all 5 agents throws AGENT_REQUIRED
  const removeAllAgentsTty = createScriptedTty([
    { match: /选择要移除的目标 AI 编辑器/u, keys: 'a\r' },
  ])
  await assert.rejects(
    runCommand('target', makeInteractiveOptions(project, removeAllAgentsTty, { positionals: ['remove'] })),
    (error: unknown) => error instanceof RuleCastError && error.errorCode === 'AGENT_REQUIRED',
  )

  // Removing 2 agents interactively succeeds and preserves remaining 3
  const targetRemoveTty = createScriptedTty([
    { match: /选择要移除的目标 AI 编辑器/u, keys: ' \x1b[B \r' },
    { match: /确认执行以上写入计划？/u, keys: '\r' },
  ])
  assert.equal(await runCommand('target', makeInteractiveOptions(project, targetRemoveTty, { positionals: ['remove'] })), 0)
  assert.deepEqual((await readConfig(project)).agents, ['cursor', 'qoder', 'vscode'])

  // Declining confirmation throws CANCELLED (exitCode 2) without mutating files
  const declineTty = createScriptedTty([
    { match: /确认执行以上写入计划？/u, keys: 'n' },
  ])
  await assert.rejects(
    runCommand('remove', makeInteractiveOptions(project, declineTty, { positionals: ['common.security'] })),
    (error: unknown) => error instanceof RuleCastError && error.errorCode === 'CANCELLED' && error.exitCode === 2,
  )
  assert.match(await readFile(path.join(project, '.cursor/rules/rulecast-common-security.mdc'), 'utf8'), /跨栈安全基线规则/u)
})

test('interactive init supports Next.js + Select All (including Tailwind + UnoCSS) and interactive add prompts upfront for old catalog lock upgrades', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-tty-nextjs-'))
  await mkdir(path.join(project, '.cursor'), { recursive: true })

  // Init: select only 'frontend', pick 'nextjs' (index 2: vue -> react -> nextjs), press 'a' to select ALL compatible modules (including both tailwindcss & unocss), default detected 'cursor', confirm
  const initTty = createScriptedTty([
    { match: /选择要启用的规则领域/u, keys: ' \x1b[B \r' },
    { match: /选择前端技术栈/u, keys: '\x1b[B\x1b[B\r' },
    { match: /选择要安装的规则模块/u, keys: 'a\r' },
    { match: /选择要生成的目标 AI 编辑器/u, keys: '\r' },
    { match: /确认执行以上写入计划？/u, keys: '\r' },
  ])
  assert.equal(
    await runCommand('init', makeInteractiveOptions(project, initTty, { values: new Map([['cwd', project]]) })),
    0,
  )

  const initTranscript = initTty.getTranscript()
  assert.match(initTranscript, /TypeScript \+ Next\.js/u)
  assert.match(initTranscript, /frontend\.tailwindcss/u)
  assert.match(initTranscript, /frontend\.unocss/u)
  assert.doesNotMatch(initTranscript, /frontend\.pinia/u)

  const config = await readConfig(project)
  assert.equal(config.domains.frontend?.framework, 'nextjs')
  assert.ok(config.domains.frontend?.modules.includes('tailwindcss'))
  assert.ok(config.domains.frontend?.modules.includes('unocss'))
  await access(path.join(project, '.cursor/rules/rulecast-frontend-nextjs-app-router.mdc'))
  await access(path.join(project, '.cursor/rules/rulecast-frontend-react-components.mdc'))
  await access(path.join(project, '.cursor/rules/rulecast-frontend-tailwindcss.mdc'))
  await access(path.join(project, '.cursor/rules/rulecast-frontend-unocss.mdc'))

  // Simulate older catalog lock (1.4.0): interactive add prompts upfront BEFORE opening module list and completes in one transaction
  const manifestPath = path.join(project, '.rulecast/manifest.json')
  const outdatedManifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  outdatedManifest.catalog.version = '1.4.0'
  await writeFile(manifestPath, `${JSON.stringify(outdatedManifest, null, 2)}\n`)

  const addUpgradeTty = createScriptedTty([
    { match: /是否随本次操作同步升级？/u, keys: 'y' },
    { match: /选择要新增的规则模块/u, keys: ' \r' },
    { match: /确认执行以上写入计划？/u, keys: 'y' },
  ])
  assert.equal(await runCommand('add', makeInteractiveOptions(project, addUpgradeTty)), 0)
  const upgraded = JSON.parse(await readFile(manifestPath, 'utf8')) as { catalog: { version: string } }
  assert.equal(upgraded.catalog.version, '1.5.0')
  await access(path.join(project, '.cursor/rules/rulecast-common-security.mdc'))
})
