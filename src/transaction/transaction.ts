import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { extractManagedBlock, mergeManagedBlock, removeManagedBlock } from '../adapters/adapters.js'
import { RuleCastError } from '../errors.js'
import { MANIFEST_PATH, serializeManifest, sha256 } from '../manifest/manifest.js'
import type { CandidateFile, CoordinationPlan, Manifest, PlannedFile } from '../types.js'
import { assertNoSymlinkAncestors } from '../config/safePath.js'

export async function createPlan(projectRoot: string, candidates: CandidateFile[], manifest: Manifest, previous: Manifest | undefined, force = false): Promise<CoordinationPlan> {
  const planned: PlannedFile[] = []
  const previousByPath = new Map(previous?.files.map((file) => [file.path, file]) ?? [])

  for (const candidate of candidates) {
    const existing = await readOptional(projectRoot, candidate.path)
    const old = previousByPath.get(candidate.path)
    let finalContent: string
    if (candidate.kind === 'managed-block') {
      if (old !== undefined && existing !== undefined) assertHash(candidate.path, extractManagedBlock(existing), old.hash, force)
      finalContent = mergeManagedBlock(existing, candidate.content)
    } else {
      if (old !== undefined && existing !== undefined) assertHash(candidate.path, existing, old.hash, force)
      if (old === undefined && existing !== undefined && !force) {
        throw new RuleCastError(`目标文件已存在且不属于 RuleCast：${candidate.path}`, { exitCode: 2, errorCode: 'FILE_CONFLICT', path: candidate.path, recovery: '检查差异后使用 --force 授权备份与覆盖。' })
      }
      finalContent = candidate.content
    }
    planned.push({
      path: candidate.path,
      action: existing === undefined ? 'add' : existing === finalContent ? 'skip' : 'modify',
      kind: candidate.kind,
      candidate,
      ...(old === undefined ? {} : { previous: old }),
      finalContent,
    })
    previousByPath.delete(candidate.path)
  }

  for (const old of previousByPath.values()) {
    const existing = await readOptional(projectRoot, old.path)
    if (existing === undefined) {
      planned.push({ path: old.path, action: 'skip', kind: old.kind, previous: old })
      continue
    }
    if (old.kind === 'managed-block') {
      assertHash(old.path, extractManagedBlock(existing), old.hash, force)
      const remaining = removeManagedBlock(existing)
      planned.push({ path: old.path, action: 'delete', kind: old.kind, previous: old, finalContent: remaining })
    } else {
      assertHash(old.path, existing, old.hash, force)
      planned.push({ path: old.path, action: 'delete', kind: old.kind, previous: old })
    }
  }
  return { files: planned.sort((a, b) => a.path.localeCompare(b.path, 'en')), manifest }
}

export async function commitPlan(projectRoot: string, plan: CoordinationPlan, configContent?: string, options: { failAfterWrites?: number } = {}): Promise<{ backupDirectory?: string; changed: number }> {
  const operations: Operation[] = []
  const existingConfig = configContent === undefined ? undefined : await readOptional(projectRoot, '.rulecast/rulecast.config.yaml')
  if (configContent !== undefined && existingConfig !== configContent) {
    operations.push({ path: '.rulecast/rulecast.config.yaml', action: existingConfig === undefined ? 'add' : 'modify', content: configContent, ...(existingConfig === undefined ? {} : { previousContent: existingConfig }) })
  }
  for (const file of plan.files) {
    if (file.action === 'skip') continue
    const previousContent = await readOptional(projectRoot, file.path)
    const content = file.action === 'delete' ? file.finalContent : file.finalContent
    operations.push({ path: file.path, action: file.action, ...(content === undefined ? {} : { content }), ...(previousContent === undefined ? {} : { previousContent }) })
  }
  const manifestContent = serializeManifest(plan.manifest)
  const oldManifest = await readOptional(projectRoot, MANIFEST_PATH)
  if (oldManifest !== manifestContent) operations.push({ path: MANIFEST_PATH, action: oldManifest === undefined ? 'add' : 'modify', content: manifestContent, ...(oldManifest === undefined ? {} : { previousContent: oldManifest }) })
  if (operations.length === 0) return { changed: 0 }

  const backupDirectory = `.rulecast/backups/${operationId()}`
  const absoluteBackup = path.join(projectRoot, backupDirectory)
  await assertNoSymlinkAncestors(projectRoot, backupDirectory)
  await mkdir(absoluteBackup, { recursive: true })
  const journal: Journal = { createdAt: new Date().toISOString(), completed: false, operations: [] }

  try {
    for (const operation of operations) {
      if (operation.previousContent !== undefined) {
        const backupPath = `files/${operation.path}`
        await atomicWrite(path.join(absoluteBackup, backupPath), operation.previousContent)
        operation.backupPath = backupPath
      }
      journal.operations.push({ path: operation.path, action: operation.action, priorHash: operation.previousContent === undefined ? null : sha256(operation.previousContent), backupPath: operation.backupPath ?? null })
    }
    await atomicWrite(path.join(absoluteBackup, 'operation.json'), `${JSON.stringify(journal, null, 2)}\n`)
    let writes = 0
    for (const operation of operations.filter((item) => item.path !== MANIFEST_PATH)) {
      await applyOperation(projectRoot, operation)
      writes += 1
      if (options.failAfterWrites === writes) throw new Error('Injected transaction failure')
    }
    const manifestOperation = operations.find((item) => item.path === MANIFEST_PATH)
    if (manifestOperation !== undefined) await applyOperation(projectRoot, manifestOperation)
    journal.completed = true
    await atomicWrite(path.join(absoluteBackup, 'operation.json'), `${JSON.stringify(journal, null, 2)}\n`)
    return { backupDirectory, changed: operations.length }
  } catch (error) {
    const failures: string[] = []
    for (const operation of [...operations].reverse()) {
      try {
        if (operation.previousContent === undefined) await rm(path.join(projectRoot, operation.path), { force: true })
        else await atomicWrite(path.join(projectRoot, operation.path), operation.previousContent)
      } catch {
        failures.push(operation.path)
      }
    }
    throw new RuleCastError(failures.length === 0 ? '写入失败，已恢复操作前状态' : `写入及回滚失败：${failures.join(', ')}`, {
      exitCode: 3,
      errorCode: failures.length === 0 ? 'TRANSACTION_ROLLED_BACK' : 'ROLLBACK_FAILED',
      recovery: `备份位于 ${backupDirectory}`,
      cause: error,
    })
  }
}

export function formatPlan(plan: CoordinationPlan): string {
  const lines = plan.files.map((file) => `${file.action.toUpperCase().padEnd(6)} ${file.path}`)
  return lines.length === 0 ? 'SKIP   无文件变化' : lines.join('\n')
}

function assertHash(filePath: string, content: string | undefined, expected: string, force: boolean): void {
  if (content !== undefined && sha256(content) === expected) return
  if (!force) throw new RuleCastError(`检测到受管文件漂移：${filePath}`, { exitCode: 2, errorCode: 'FILE_DRIFT', path: filePath, recovery: '先检查 diff；确认覆盖时使用 --force。' })
}

async function applyOperation(projectRoot: string, operation: Operation): Promise<void> {
  await assertNoSymlinkAncestors(projectRoot, operation.path)
  const target = safeTarget(projectRoot, operation.path)
  if (operation.action === 'delete' && (operation.content === undefined || operation.content.length === 0)) {
    await rm(target, { force: true })
    await pruneEmptyDirectories(projectRoot, path.dirname(target))
  } else if (operation.content !== undefined) {
    await atomicWrite(target, operation.content)
  }
}

async function pruneEmptyDirectories(projectRoot: string, startDirectory: string): Promise<void> {
  const root = path.resolve(projectRoot)
  let current = path.resolve(startDirectory)
  while (current !== root && path.dirname(current) !== root) {
    const relative = path.relative(root, current)
    if (relative.startsWith('..') || path.isAbsolute(relative)) return
    try {
      await rmdir(current)
      current = path.dirname(current)
    } catch {
      return
    }
  }
}

async function atomicWrite(target: string, content: string): Promise<void> {
  await mkdir(path.dirname(target), { recursive: true })
  const temporary = `${target}.rulecast-${process.pid}-${randomBytes(4).toString('hex')}.tmp`
  await writeFile(temporary, content, { encoding: 'utf8', mode: 0o600 })
  await rename(temporary, target)
}

async function readOptional(projectRoot: string, relativePath: string): Promise<string | undefined> {
  try {
    await assertNoSymlinkAncestors(projectRoot, relativePath)
    return await readFile(safeTarget(projectRoot, relativePath), 'utf8')
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') return undefined
    throw error
  }
}

function safeTarget(projectRoot: string, relativePath: string): string {
  if (path.isAbsolute(relativePath) || relativePath.split(/[\\/]/).includes('..')) throw new RuleCastError(`路径逃逸项目根：${relativePath}`, { errorCode: 'PATH_ESCAPE' })
  const target = path.resolve(projectRoot, relativePath)
  const relative = path.relative(path.resolve(projectRoot), target)
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new RuleCastError(`路径逃逸项目根：${relativePath}`, { errorCode: 'PATH_ESCAPE' })
  return target
}

function operationId(): string {
  const now = new Date()
  const timestamp = now.toISOString().replace(/[-:]/gu, '').replace(/\.\d{3}Z$/u, 'Z')
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
  const bytes = randomBytes(26)
  return `${timestamp}-${[...bytes].map((byte) => alphabet[byte! % alphabet.length]).join('')}`
}

interface Operation {
  path: string
  action: 'add' | 'modify' | 'delete'
  content?: string
  previousContent?: string
  backupPath?: string
}

interface Journal {
  createdAt: string
  completed: boolean
  operations: Array<{ path: string; action: string; priorHash: string | null; backupPath: string | null }>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
