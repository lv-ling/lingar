import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createManifest, sha256, validateManifest } from '../../src/manifest/manifest.js'
import { commitPlan, createPlan } from '../../src/transaction/transaction.js'
import type { CandidateFile, Manifest } from '../../src/types.js'

test('transaction failure restores prior files and removes partial additions', async () => {
  const project = await mkdtemp(path.join(tmpdir(), 'rulecast-rollback-'))
  await writeFile(path.join(project, 'a.md'), 'old\n')
  const previous: Manifest = {
    schemaVersion: 1,
    generator: { name: 'rulecast', version: '1.0.0' },
    catalog: { version: '1.0.0' },
    explicitModules: [],
    resolvedModules: [],
    agents: ['cursor'],
    files: [{ path: 'a.md', kind: 'exclusive', owners: ['cursor'], sources: ['old@1'], hash: sha256('old\n') }],
  }
  const candidates: CandidateFile[] = [
    { path: 'a.md', kind: 'exclusive', owners: ['cursor'], sources: ['new@1'], content: 'new\n' },
    { path: 'b.md', kind: 'exclusive', owners: ['cursor'], sources: ['new@1'], content: 'added\n' },
  ]
  const manifest = createManifest({ catalogVersion: '1.0.0', explicitModules: [], resolvedModules: [], agents: ['cursor'], candidates })
  assert.equal(manifest.generator.name, 'rulecast')
  const plan = await createPlan(project, candidates, manifest, previous)
  await assert.rejects(commitPlan(project, plan, undefined, { failAfterWrites: 1 }))
  assert.equal(await readFile(path.join(project, 'a.md'), 'utf8'), 'old\n')
  await assert.rejects(access(path.join(project, 'b.md')))
  await assert.rejects(access(path.join(project, '.rulecast/manifest.json')))
})

test('manifest validation accepts both rulecast and legacy generator name and normalizes to rulecast', () => {
  const legacyGeneratorName = ['rulecast', 'cli'].join('-')
  const parsed = validateManifest({
    schemaVersion: 1,
    generator: { name: legacyGeneratorName, version: '1.0.0' },
    catalog: { version: '1.3.0' },
    explicitModules: ['frontend.vue'],
    resolvedModules: ['frontend.typescript', 'frontend.vue'],
    agents: ['cursor'],
    files: [],
  })
  assert.equal(parsed.generator.name, 'rulecast')
})
