import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const repoRoot = process.cwd()

test('renderer auth gate wraps mihomo data providers before they mount', () => {
  const mainSource = readFileSync(join(repoRoot, 'src/renderer/src/main.tsx'), 'utf8')
  const authGateIndex = mainSource.indexOf('<TiantiAuthGate>')
  const groupsProviderIndex = mainSource.indexOf('<GroupsProvider>')
  const rulesProviderIndex = mainSource.indexOf('<RulesProvider>')

  assert.notEqual(authGateIndex, -1)
  assert.ok(authGateIndex < groupsProviderIndex)
  assert.ok(authGateIndex < rulesProviderIndex)
})

test('App does not mount its own auth gate after mihomo hooks have run', () => {
  const appSource = readFileSync(join(repoRoot, 'src/renderer/src/App.tsx'), 'utf8')

  assert.equal(appSource.includes('<TiantiAuthGate>'), false)
})