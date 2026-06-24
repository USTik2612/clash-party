import assert from 'node:assert/strict'
import test from 'node:test'
import {
  shouldRunBlindMihomoProcessCleanup,
  shouldRunWindowsNamedPipeProcessCleanup
} from '../utils/process-safety'

test('does not blindly terminate mihomo processes by default', () => {
  assert.equal(shouldRunBlindMihomoProcessCleanup({}), false)
})

test('only enables blind mihomo cleanup with an explicit development override', () => {
  assert.equal(
    shouldRunBlindMihomoProcessCleanup({ TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP: 'true' }),
    true
  )
  assert.equal(
    shouldRunBlindMihomoProcessCleanup({ TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP: '1' }),
    false
  )
})
test('does not terminate named-pipe mihomo processes by default', () => {
  assert.equal(shouldRunWindowsNamedPipeProcessCleanup({}), false)
})

test('only enables named-pipe process cleanup with an explicit development override', () => {
  assert.equal(
    shouldRunWindowsNamedPipeProcessCleanup({ TIANTI_ALLOW_PIPE_PROCESS_CLEANUP: 'true' }),
    true
  )
  assert.equal(
    shouldRunWindowsNamedPipeProcessCleanup({ TIANTI_ALLOW_PIPE_PROCESS_CLEANUP: '1' }),
    false
  )
})
