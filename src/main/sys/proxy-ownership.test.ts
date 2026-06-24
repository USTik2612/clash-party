import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createSysProxyOwnershipTracker } from './proxy-ownership'

test('automatic proxy cleanup is skipped until TianTi owns the system proxy', () => {
  const tracker = createSysProxyOwnershipTracker()

  assert.equal(tracker.shouldCleanupOnExit(), false)

  tracker.markEnabled()
  assert.equal(tracker.shouldCleanupOnExit(), true)

  tracker.markReleased()
  assert.equal(tracker.shouldCleanupOnExit(), false)
})

test('app lifecycle uses owned proxy cleanup helpers for automatic exit cleanup', async () => {
  const lifecycleSource = await readFile(new URL('../lifecycle.ts', import.meta.url), 'utf8')

  assert.match(lifecycleSource, /disableOwnedSysProxy/)
  assert.doesNotMatch(lifecycleSource, /disableSysProxySync\(\)/)
  assert.doesNotMatch(lifecycleSource, /triggerSysProxy\(false\)/)
})