import { access, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { RuleCastError } from '../errors.js'

export async function resolveGlobalRoot(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const envHome = env.RULECAST_GLOBAL_HOME?.trim()
  const home = envHome !== undefined && envHome.length > 0 ? path.resolve(envHome) : path.resolve(os.homedir())
  try {
    if (!(await stat(home)).isDirectory()) throw new Error('not a directory')
  } catch (error) {
    throw new RuleCastError(`全局用户目录不可访问：${home}`, { errorCode: 'GLOBAL_ROOT_INVALID', path: home, cause: error })
  }
  return home
}

export async function resolveProjectRoot(cwdOption?: string): Promise<string> {
  const start = path.resolve(cwdOption ?? process.cwd())
  try {
    if (!(await stat(start)).isDirectory()) throw new Error('not a directory')
  } catch (error) {
    throw new RuleCastError(`项目目录不可访问：${start}`, { errorCode: 'PROJECT_ROOT_INVALID', path: start, cause: error })
  }
  if (cwdOption !== undefined) return start

  let current = start
  while (true) {
    try {
      await access(path.join(current, '.git'))
      return current
    } catch {
      const parent = path.dirname(current)
      if (parent === current) return start
      current = parent
    }
  }
}
