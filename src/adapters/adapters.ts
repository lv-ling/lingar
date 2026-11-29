import { RuleCastError } from '../errors.js'
import type { Agent, CandidateFile, RuleScope, RuleSource } from '../types.js'

const START = '<!-- rulecast:managed:start routing-v1 -->'
const END = '<!-- rulecast:managed:end routing-v1 -->'

export function renderAgentFiles(agents: Agent[], rules: RuleSource[], scope: RuleScope = 'project'): CandidateFile[] {
  const files: CandidateFile[] = []
  for (const agent of agents) {
    if (agent === 'cursor') files.push(...renderCursor(rules, scope))
    if (agent === 'codex') files.push(...renderCodex(rules, scope))
    if (agent === 'claude') files.push(...renderClaude(rules, scope))
    if (agent === 'qoder') files.push(...renderQoder(rules, scope))
    if (agent === 'vscode') files.push(...renderCopilot(rules, scope))
  }
  if (scope === 'project') {
    const sharedOwners = agents.filter((agent): agent is 'codex' | 'qoder' => agent === 'codex' || agent === 'qoder')
    if (sharedOwners.length > 0) files.push(renderAgentsBlock(sharedOwners, rules))
  }
  return files.sort((a, b) => a.path.localeCompare(b.path, 'en'))
}

export function mergeManagedBlock(existing: string | undefined, block: string): string {
  if (existing === undefined || existing.length === 0) return block
  const startCount = existing.split(START).length - 1
  const endCount = existing.split(END).length - 1
  if (startCount === 0 && endCount === 0) return `${existing.trimEnd()}\n\n${block}`
  if (startCount !== 1 || endCount !== 1 || existing.indexOf(START) > existing.indexOf(END)) {
    throw new RuleCastError('共享文件的 RuleCast 受管标记损坏', { exitCode: 2, errorCode: 'MANAGED_BLOCK_INVALID' })
  }
  const start = existing.indexOf(START)
  const end = existing.indexOf(END) + END.length
  return `${existing.slice(0, start)}${block.trimEnd()}${existing.slice(end)}`.replace(/\r\n?/gu, '\n').replace(/\n*$/u, '\n')
}

export function extractManagedBlock(content: string): string | undefined {
  const start = content.indexOf(START)
  const end = content.indexOf(END)
  if (start < 0 && end < 0) return undefined
  if (start < 0 || end < start) throw new RuleCastError('共享文件的 RuleCast 受管标记损坏', { exitCode: 2, errorCode: 'MANAGED_BLOCK_INVALID' })
  return `${content.slice(start, end + END.length).trimEnd()}\n`
}

export function removeManagedBlock(content: string): string {
  const start = content.indexOf(START)
  const end = content.indexOf(END)
  if (start < 0 && end < 0) return content
  if (start < 0 || end < start) throw new RuleCastError('共享文件的 RuleCast 受管标记损坏', { exitCode: 2, errorCode: 'MANAGED_BLOCK_INVALID' })
  return `${content.slice(0, start).trimEnd()}\n${content.slice(end + END.length).trimStart()}`.trim()
}

function renderCursor(rules: RuleSource[], scope: RuleScope): CandidateFile[] {
  if (scope === 'global') {
    return rules.map((rule) => {
      const skillName = `rulecast-${slug(rule.id)}`
      return {
        path: `.cursor/skills/${skillName}/SKILL.md`,
        kind: 'exclusive',
        owners: ['cursor'],
        sources: [rule.source],
        content: `---\nname: ${yamlString(skillName)}\ndescription: ${yamlString(`${rule.description}（适用范围：${rule.globs.join(', ')}）`)}\n---\n\n${rule.content}`,
      }
    })
  }
  return rules.map((rule) => ({
    path: `.cursor/rules/rulecast-${slug(rule.id)}.mdc`,
    kind: 'exclusive',
    owners: ['cursor'],
    sources: [rule.source],
    content: `---\ndescription: ${yamlString(rule.description)}\nglobs:\n${rule.globs.map((glob) => `  - ${yamlString(glob)}`).join('\n')}\nalwaysApply: ${isCommonRule(rule.id) ? 'true' : 'false'}\n---\n\n${rule.content}`,
  }))
}

function renderCodex(rules: RuleSource[], scope: RuleScope): CandidateFile[] {
  const files: CandidateFile[] = rules.map((rule) => ({
    path: `.rulecast/rules/codex/rulecast-${slug(rule.id)}.md`,
    kind: 'exclusive',
    owners: ['codex'],
    sources: [rule.source],
    content: rule.content,
  }))
  if (scope === 'global') {
    files.push(renderGlobalCodexAgentsBlock(rules))
  }
  return files
}

function renderClaude(rules: RuleSource[], scope: RuleScope): CandidateFile[] {
  const files: CandidateFile[] = rules.map((rule) => ({
    path: `.claude/rules/rulecast/${slug(rule.id)}.md`,
    kind: 'exclusive',
    owners: ['claude'],
    sources: [rule.source],
    content: isUniversalGlobs(rule.globs)
      ? rule.content
      : `---\npaths:\n${rule.globs.map((glob) => `  - ${yamlString(glob)}`).join('\n')}\n---\n\n${rule.content}`,
  }))
  files.push({
    path: scope === 'global' ? '.claude/CLAUDE.md' : 'CLAUDE.md',
    kind: 'managed-block',
    owners: ['claude'],
    sources: ['routing@1'],
    content: managedBlock('Claude Code', rules, scope, scope === 'global' ? '~/.claude/rules/rulecast/' : '.claude/rules/rulecast/'),
  })
  return files
}

function renderQoder(rules: RuleSource[], scope: RuleScope): CandidateFile[] {
  const files = rules.map((rule): CandidateFile => ({
    path: `.qoder/rules/rulecast/${slug(rule.id)}.md`,
    kind: 'exclusive',
    owners: ['qoder'],
    sources: [rule.source],
    content: `---\ntype: specific-files\nfiles:\n${rule.globs.map((glob) => `  - ${yamlString(glob)}`).join('\n')}\n---\n\n${rule.content}`,
  }))
  const size = files.reduce((total, file) => total + file.content.length, 0)
  if (size > 100_000) throw new RuleCastError('Qoder 活跃规则总字符数超过 100,000', { errorCode: 'QODER_SIZE_LIMIT' })
  if (scope === 'global') {
    files.push(renderGlobalQoderAgentsBlock(rules))
  }
  return files
}

function renderCopilot(rules: RuleSource[], scope: RuleScope): CandidateFile[] {
  const instructionsDir = scope === 'global' ? '.copilot/instructions' : '.github/instructions'
  const summaryPath = scope === 'global' ? '.copilot/copilot-instructions.md' : '.github/copilot-instructions.md'
  const files: CandidateFile[] = rules.map((rule) => ({
    path: `${instructionsDir}/rulecast-${slug(rule.id)}.instructions.md`,
    kind: 'exclusive',
    owners: ['vscode'],
    sources: [rule.source],
    content: `---\napplyTo: ${yamlString(rule.globs.join(','))}\n---\n\n${rule.content}`,
  }))
  files.push({
    path: summaryPath,
    kind: 'managed-block',
    owners: ['vscode'],
    sources: ['routing@1'],
    content: managedBlock('GitHub Copilot', rules, scope, scope === 'global' ? '~/.copilot/instructions/' : '.github/instructions/'),
  })
  return files
}

function renderAgentsBlock(owners: ('codex' | 'qoder')[], rules: RuleSource[]): CandidateFile {
  const lines = [
    START,
    `# RuleCast 路由（Codex/Qoder：${owners.join(', ')}）`,
    '',
    '以下内容由 RuleCast 管理；项目自定义规则优先于同主题官方规则。',
  ]
  if (owners.includes('codex')) {
    lines.push('', 'Codex 详细规则不会自动加载；修改匹配文件前，必须读取下列对应的 `.rulecast/rules/codex/` 文件。')
  }
  if (owners.includes('qoder')) {
    lines.push('', 'Qoder 详细规则位于 `.qoder/rules/rulecast/`，由其文件作用域机制加载。')
  }
  lines.push('')
  for (const rule of rules) {
    lines.push(`## ${rule.title}`, '', `适用：${rule.globs.join(', ')}`)
    if (owners.includes('codex')) lines.push('', `Codex 规则：.rulecast/rules/codex/rulecast-${slug(rule.id)}.md`)
    if (owners.includes('qoder')) lines.push('', `Qoder 规则：.qoder/rules/rulecast/${slug(rule.id)}.md`)
    lines.push('')
  }
  lines.push(END, '')
  const content = lines.join('\n')
  if (Buffer.byteLength(content, 'utf8') > 32 * 1024) throw new RuleCastError('根 AGENTS.md RuleCast 区块超过 32 KiB', { errorCode: 'CODEX_SIZE_LIMIT' })
  return { path: 'AGENTS.md', kind: 'managed-block', owners, sources: rules.map((rule) => rule.source), content }
}

function renderGlobalCodexAgentsBlock(rules: RuleSource[]): CandidateFile {
  const lines = [
    START,
    '# RuleCast 路由（Codex）',
    '',
    '以下内容由 RuleCast 管理；全局自定义规则优先于同主题官方规则。',
    '',
    'Codex 详细规则不会自动加载；修改匹配文件前，必须读取下列对应的 `~/.rulecast/rules/codex/` 文件。',
    '',
  ]
  for (const rule of rules) {
    lines.push(
      `## ${rule.title}`,
      '',
      `适用：${rule.globs.join(', ')}`,
      '',
      `Codex 规则：~/.rulecast/rules/codex/rulecast-${slug(rule.id)}.md`,
      '',
    )
  }
  lines.push(END, '')
  const content = lines.join('\n')
  if (Buffer.byteLength(content, 'utf8') > 32 * 1024) throw new RuleCastError('全局 .codex/AGENTS.md RuleCast 区块超过 32 KiB', { errorCode: 'CODEX_SIZE_LIMIT' })
  return { path: '.codex/AGENTS.md', kind: 'managed-block', owners: ['codex'], sources: rules.map((rule) => rule.source), content }
}

function renderGlobalQoderAgentsBlock(rules: RuleSource[]): CandidateFile {
  const lines = [
    START,
    '# RuleCast 路由（Qoder）',
    '',
    '以下内容由 RuleCast 管理；全局自定义规则优先于同主题官方规则。',
    '',
    'Qoder 详细规则位于 `~/.qoder/rules/rulecast/`，由其文件作用域机制加载。',
    '',
  ]
  for (const rule of rules) {
    lines.push(
      `## ${rule.title}`,
      '',
      `适用：${rule.globs.join(', ')}`,
      '',
      `Qoder 规则：~/.qoder/rules/rulecast/${slug(rule.id)}.md`,
      '',
    )
  }
  lines.push(END, '')
  return { path: '.qoder/AGENTS.md', kind: 'managed-block', owners: ['qoder'], sources: rules.map((rule) => rule.source), content: lines.join('\n') }
}

function managedBlock(target: string, rules: RuleSource[], scope: RuleScope = 'project', detailDirectory?: string): string {
  const summary = scope === 'global'
    ? '以下内容由 RuleCast 管理；全局自定义规则优先于同主题官方规则。'
    : '以下内容由 RuleCast 管理；项目自定义规则优先于同主题官方规则。'
  const lines = [START, `# RuleCast 路由（${target}）`, '', summary]
  if (detailDirectory !== undefined) {
    lines.push('', `已启用 ${rules.length} 份聚焦规则，详细正文位于 \`${detailDirectory}\` 并按文件作用域自动挂载：`, '')
    for (const rule of rules) {
      lines.push(`- ${rule.title}（\`${rule.source}\`）`)
    }
    lines.push('')
  } else {
    lines.push('')
    for (const rule of rules) {
      lines.push(`## ${rule.title}`, '', `适用：${rule.globs.join(', ')}`, '')
      lines.push(`来源：${rule.source}`, '')
    }
  }
  lines.push(END, '')
  return lines.join('\n')
}

function isCommonRule(id: string): boolean {
  return id === 'common' || id.startsWith('common.') || id === 'custom.common' || id.startsWith('custom.common.')
}

function isUniversalGlobs(globs: string[]): boolean {
  return globs.length > 0 && globs.every((glob) => glob === '**/*' || glob === '**')
}

function slug(id: string): string {
  return id.replace(/^custom\./u, 'custom-').replace(/\./gu, '-')
}

function yamlString(value: string): string {
  return JSON.stringify(value)
}
