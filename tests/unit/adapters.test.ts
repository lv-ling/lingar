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
  assert.ok(files.some((file) => file.path === 'CLAUDE.md'))
  assert.ok(files.some((file) => file.path.endsWith('.instructions.md')))
  assert.ok(files.every((file) => !file.path.startsWith('/')))
})

test('managed blocks preserve and remove unmanaged content', () => {
  const block = renderAgentFiles(['codex'], [rule]).find((file) => file.path === 'AGENTS.md')!.content
  const merged = mergeManagedBlock('# User content\n', block)
  assert.match(merged, /# User content/u)
  assert.equal(extractManagedBlock(merged), block)
  assert.equal(removeManagedBlock(merged), '# User content')
})
