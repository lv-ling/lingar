import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadCustomRules } from '../../src/rules/rules.js'

test('custom rules validate frontmatter and domain routing', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'lingar-custom-'))
  const directory = path.join(root, '.lingar/rules/custom/backend/java/general')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'transaction.md'), '---\nid: custom.backend.java.transaction\ntitle: 事务\ndescription: 事务边界\nglobs:\n  - "src/main/java/**/*.java"\n---\n# 事务\n\n必须明确事务边界。\n')
  const rules = await loadCustomRules(root, '.lingar/rules/custom')
  assert.equal(rules.length, 1)
  assert.equal(rules[0]!.id, 'custom.backend.java.transaction')
})

test('custom rules reject escaping globs', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'lingar-custom-invalid-'))
  const directory = path.join(root, '.lingar/rules/custom/common')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'invalid.md'), '---\nid: custom.common.invalid\ntitle: Invalid\ndescription: Invalid\nglobs:\n  - "../outside"\n---\n# Invalid\n')
  await assert.rejects(loadCustomRules(root, '.lingar/rules/custom'))
})
