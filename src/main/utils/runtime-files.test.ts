import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveRuntimeCopyEntry } from './runtime-files'

test('copies old sub-store bundle js source into the cjs runtime target', () => {
  const entry = resolveRuntimeCopyEntry(
    'sub-store.bundle.cjs',
    (name) => name === 'sub-store.bundle.js'
  )

  assert.deepEqual(entry, {
    sourceName: 'sub-store.bundle.js',
    targetName: 'sub-store.bundle.cjs'
  })
})

test('prefers the cjs sub-store bundle when the source exists', () => {
  const entry = resolveRuntimeCopyEntry(
    'sub-store.bundle.cjs',
    (name) => name === 'sub-store.bundle.cjs' || name === 'sub-store.bundle.js'
  )

  assert.deepEqual(entry, {
    sourceName: 'sub-store.bundle.cjs',
    targetName: 'sub-store.bundle.cjs'
  })
})

test('uses the requested file name for normal runtime files', () => {
  const entry = resolveRuntimeCopyEntry('geoip.dat', (name) => name === 'geoip.dat')

  assert.deepEqual(entry, {
    sourceName: 'geoip.dat',
    targetName: 'geoip.dat'
  })
})
