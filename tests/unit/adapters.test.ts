import assert from 'node:assert/strict'
import test from 'node:test'
import { extractManagedBlock, mergeManagedBlock, removeManagedBlock, renderAgentFiles } from '../../src/adapters/adapters.js'
import type { RuleSource } from '../../src/types.js'

const rule: RuleSource = {
  id: 'frontend.typescript',
  title: 'TypeScript',
  description: 'TypeScript rules',
  globs: ['**/*.ts'],
  content: '# TypeScript\n\nUse strict types.\n',
  source: 'frontend.typescript@1.0.0',
  custom: false,
}

test('all adapters render project-relative deterministic files', () => {
  const files = renderAgentFiles(['cursor', 'codex', 'claude', 'qoder', 'vscode'], [rule])
  assert.ok(files.some((file) => file.path.endsWith('.mdc')))
  assert.ok(files.some((file) => file.path === 'AGENTS.md' && file.owners.length === 2))
  assert.ok(files.some((file) => file.path === '.lingar/rules/codex/lingar-frontend-typescript.md'))
  assert.ok(files.some((file) => file.path === 'CLAUDE.md'))
  assert.ok(files.some((file) => file.path.endsWith('.instructions.md')))
  assert.ok(files.every((file) => !file.path.startsWith('/')))
})

test('codex keeps detailed rules outside the size-limited AGENTS.md block', () => {
  const largeRule = { ...rule, content: `# TypeScript\n\n${'Detailed rule.\n'.repeat(4_000)}` }
  const files = renderAgentFiles(['codex'], [largeRule])
  const agents = files.find((file) => file.path === 'AGENTS.md')!.content
  const detail = files.find((file) => file.path.includes('.lingar/rules/codex/'))!.content

  assert.ok(Buffer.byteLength(agents, 'utf8') < 32 * 1024)
  assert.match(agents, /修改匹配文件前，必须读取/u)
  assert.equal(detail, largeRule.content)
  assert.doesNotMatch(agents, /Detailed rule/u)
})

test('managed blocks preserve and remove unmanaged content', () => {
  const block = renderAgentFiles(['codex'], [rule]).find((file) => file.path === 'AGENTS.md')!.content
  const merged = mergeManagedBlock('# User content\n', block)
  assert.match(merged, /# User content/u)
  assert.equal(extractManagedBlock(merged), block)
  assert.equal(removeManagedBlock(merged), '# User content')
})
