import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const repoRoot = process.cwd()

test('safe smoke can force Electron userData into the sandbox', () => {
  const dirsSource = readFileSync(join(repoRoot, 'src/main/utils/dirs.ts'), 'utf8')

  assert.match(dirsSource, /TIANTI_USER_DATA_DIR/)
  assert.ok(dirsSource.includes("app.setPath('userData'"))
})
