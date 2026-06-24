export interface SysProxyOwnershipTracker {
  markEnabled(): void
  markReleased(): void
  shouldCleanupOnExit(): boolean
}

export function createSysProxyOwnershipTracker(): SysProxyOwnershipTracker {
  let owned = false

  return {
    markEnabled(): void {
      owned = true
    },
    markReleased(): void {
      owned = false
    },
    shouldCleanupOnExit(): boolean {
      return owned
    }
  }
}

export const sysProxyOwnership = createSysProxyOwnershipTracker()