import assert from 'node:assert/strict'
import test from 'node:test'
import { extractManagedBlock, mergeManagedBlock, removeManagedBlock, renderAgentFiles } from '../../src/adapters/adapters.js'
import type { RuleSource } from '../../src/types.js'

const scopedRule: RuleSource = {
  id: 'frontend.typescript',
  title: 'TypeScript',
  description: 'TypeScript rules',
  globs: ['**/*.ts'],
  content: '# TypeScript\n\nUse strict types.\n',
  source: 'frontend.typescript@1.4.0',
  custom: false,
}

const commonRule: RuleSource = {
  id: 'common.security',
  title: '跨栈安全基线规则',
  description: '通用安全基线',
  globs: ['**/*'],
  content: '# 跨栈安全基线规则\n\n严禁硬编码密钥。\n',
  source: 'common.security@1.4.0',
  custom: false,
}

const customCommonRule: RuleSource = {
  id: 'custom.common.audit',
  title: '自定义通用审计',
  description: '全局审计要求',
  globs: ['**/*'],
  content: '# 自定义通用审计\n\n保留审计追踪。\n',
  source: 'common/audit.md',
  custom: true,
}

const misleadingFrontendRule: RuleSource = {
  id: 'frontend.common.widgets',
  title: '前端共享小部件',
  description: '名字中含 .common. 但并非顶层 common 领域',
  globs: ['**/src/**/*.vue'],
  content: '# 前端共享小部件\n\n组件规范。\n',
  source: 'frontend/widgets/common.md',
  custom: true,
}

test('all adapters render project-relative deterministic files', () => {
  const files = renderAgentFiles(['cursor', 'codex', 'claude', 'qoder', 'vscode'], [scopedRule])
  assert.ok(files.some((file) => file.path.endsWith('.mdc')))
  assert.ok(files.some((file) => file.path === 'AGENTS.md' && file.owners.length === 2))
  assert.ok(files.some((file) => file.path === '.lingar/rules/codex/lingar-frontend-typescript.md'))
  assert.ok(files.some((file) => file.path === 'CLAUDE.md'))
  assert.ok(files.some((file) => file.path.endsWith('.instructions.md')))
  assert.ok(files.every((file) => !file.path.startsWith('/')))
})

test('cursor sets alwaysApply true only on common.* and custom.common.* rules', () => {
  const files = renderAgentFiles(['cursor'], [commonRule, customCommonRule, scopedRule, misleadingFrontendRule])
  const commonCursor = files.find((file) => file.path === '.cursor/rules/lingar-common-security.mdc')!.content
  const customCommonCursor = files.find((file) => file.path === '.cursor/rules/lingar-custom-common-audit.mdc')!.content
  const scopedCursor = files.find((file) => file.path === '.cursor/rules/lingar-frontend-typescript.mdc')!.content
  const misleadingCursor = files.find((file) => file.path === '.cursor/rules/lingar-frontend-common-widgets.mdc')!.content

  assert.match(commonCursor, /^alwaysApply: true$/mu)
  assert.match(customCommonCursor, /^alwaysApply: true$/mu)
  assert.match(scopedCursor, /^alwaysApply: false$/mu)
  assert.match(misleadingCursor, /^alwaysApply: false$/mu)
})

test('claude omits paths frontmatter for universal **/* rules and preserves paths for file-scoped rules', () => {
  const files = renderAgentFiles(['claude'], [commonRule, customCommonRule, scopedRule])
  const commonClaude = files.find((file) => file.path === '.claude/rules/lingar/common-security.md')!.content
  const customCommonClaude = files.find((file) => file.path === '.claude/rules/lingar/custom-common-audit.md')!.content
  const scopedClaude = files.find((file) => file.path === '.claude/rules/lingar/frontend-typescript.md')!.content

  assert.equal(commonClaude, commonRule.content)
  assert.doesNotMatch(commonClaude, /^---\npaths:/u)
  assert.equal(customCommonClaude, customCommonRule.content)
  assert.match(scopedClaude, /^---\npaths:\n {2}- "\*\*\/\*\.ts"\n---\n\n# TypeScript/u)
})

test('codex keeps detailed rules outside the size-limited AGENTS.md block', () => {
  const largeRule = { ...scopedRule, content: `# TypeScript\n\n${'Detailed rule.\n'.repeat(4_000)}` }
  const files = renderAgentFiles(['codex'], [largeRule])
  const agents = files.find((file) => file.path === 'AGENTS.md')!.content
  const detail = files.find((file) => file.path.includes('.lingar/rules/codex/'))!.content

  assert.ok(Buffer.byteLength(agents, 'utf8') < 32 * 1024)
  assert.match(agents, /修改匹配文件前，必须读取/u)
  assert.equal(detail, largeRule.content)
  assert.doesNotMatch(agents, /Detailed rule/u)
})

test('managed blocks preserve and remove unmanaged content', () => {
  const block = renderAgentFiles(['codex'], [scopedRule]).find((file) => file.path === 'AGENTS.md')!.content
  const merged = mergeManagedBlock('# User content\n', block)
  assert.match(merged, /# User content/u)
  assert.equal(extractManagedBlock(merged), block)
  assert.equal(removeManagedBlock(merged), '# User content')
})
