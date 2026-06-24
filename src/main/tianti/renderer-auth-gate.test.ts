import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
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

test('signed-in renderer mounts the TianTi simple app instead of the expert console', () => {
  const mainSource = readFileSync(join(repoRoot, 'src/renderer/src/main.tsx'), 'utf8')

  assert.equal(mainSource.includes("import App from '@renderer/App'"), false)
  assert.match(mainSource, /tianti-simple-app/)
  assert.match(mainSource, /<TianTiSimpleApp \/>/)
})

test('TianTi simple app uses native session and mihomo APIs, not fake account data', () => {
  const simpleAppPath = join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx')

  assert.equal(existsSync(simpleAppPath), true, 'missing TianTi simple app component')

  const simpleAppSource = readFileSync(simpleAppPath, 'utf8')

  for (const token of [
    'useTiantiSession',
    'useAppConfig',
    'useControledMihomoConfig',
    'useGroups',
    'triggerSysProxy',
    'patchMihomoConfig',
    'mihomoChangeProxy',
    'mihomoCloseAllConnections'
  ]) {
    assert.match(simpleAppSource, new RegExp(token))
  }

  assert.equal(simpleAppSource.includes('mock'), false)
  assert.equal(simpleAppSource.includes('fake'), false)
})
