import { execFileSync } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const errors = []
const semverPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u

if (pkg.name !== '@linglab/rulecast') errors.push('package name must be @linglab/rulecast')
if (typeof pkg.version !== 'string' || !semverPattern.test(pkg.version)) {
  errors.push(`package version must be valid semver, got: ${String(pkg.version)}`)
}
if (pkg.type !== 'module') errors.push('package type must be module')
if (pkg.bin?.rulecast !== 'dist/cli.js') errors.push('bin.rulecast must target dist/cli.js')
if (pkg.engines?.node !== '>=22') errors.push('engines.node must be >=22')
if (pkg.publishConfig?.access !== 'public') errors.push('publishConfig.access must be public')
if (pkg.publishConfig?.registry !== 'https://registry.npmjs.org/') {
  errors.push('publishConfig.registry must point to https://registry.npmjs.org/')
}
if (Object.keys(pkg.dependencies ?? {}).length !== 0) errors.push('published CLI must not have runtime dependencies')
if (typeof pkg.description !== 'string' || pkg.description.length < 10) errors.push('description is required')
if (!Array.isArray(pkg.keywords) || pkg.keywords.length === 0) errors.push('keywords are required')
if (typeof pkg.author !== 'string' || pkg.author.length === 0) errors.push('author is required')
if (pkg.repository?.type !== 'git' || pkg.repository?.url !== 'git+https://github.com/lv-ling/rulecast.git') {
  errors.push('repository must point to git+https://github.com/lv-ling/rulecast.git')
}
if (pkg.homepage !== 'https://github.com/lv-ling/rulecast#readme') {
  errors.push('homepage must point to https://github.com/lv-ling/rulecast#readme')
}
if (pkg.bugs?.url !== 'https://github.com/lv-ling/rulecast/issues') {
  errors.push('bugs.url must point to https://github.com/lv-ling/rulecast/issues')
}

for (const path of ['dist/cli.js', 'rules/catalog.json', 'README.md', 'LICENSE', 'CHANGELOG.md']) {
  try {
    await access(new URL(`../${path}`, import.meta.url), constants.R_OK)
  } catch {
    errors.push(`missing package file: ${path}`)
  }
}

try {
  const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url))
  const bundle = await readFile(cliPath, 'utf8')
  for (const forbidden of [process.cwd(), '/node_modules/', '/.npm/_npx/']) {
    if (bundle.includes(forbidden)) errors.push(`bundle contains forbidden path: ${forbidden}`)
  }
  const cliVersion = execFileSync(process.execPath, [cliPath, '--version'], { encoding: 'utf8' }).trim()
  if (cliVersion !== pkg.version) {
    errors.push(`dist/cli.js --version (${cliVersion}) must match package.json version (${String(pkg.version)})`)
  }
} catch {
  // The missing-file error above is more specific.
}

if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log('Package contract is valid.')
}
