import { lstat } from 'node:fs/promises'
import path from 'node:path'
import { RuleCastError } from '../errors.js'

export async function assertNoSymlinkAncestors(projectRoot: string, relativePath: string): Promise<void> {
  if (path.isAbsolute(relativePath) || relativePath.split(/[\\/]/).includes('..')) {
    throw new RuleCastError(`路径逃逸项目根：${relativePath}`, { errorCode: 'PATH_ESCAPE', path: relativePath })
  }
  let current = path.resolve(projectRoot)
  for (const segment of relativePath.split(/[\\/]/).filter(Boolean)) {
    current = path.join(current, segment)
    try {
      if ((await lstat(current)).isSymbolicLink()) {
        throw new RuleCastError(`项目路径包含符号链接：${relativePath}`, { exitCode: 2, errorCode: 'PATH_SYMLINK', path: relativePath })
      }
    } catch (error) {
      if (error instanceof RuleCastError) throw error
      if (isRecord(error) && error.code === 'ENOENT') return
      throw error
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
