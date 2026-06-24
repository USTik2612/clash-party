export interface RuntimeCopyEntry {
  sourceName: string
  targetName: string
}

type SourceExists = (name: string) => boolean

export function resolveRuntimeCopyEntry(
  fileName: string,
  sourceExists: SourceExists
): RuntimeCopyEntry {
  if (
    fileName === 'sub-store.bundle.cjs' &&
    !sourceExists('sub-store.bundle.cjs') &&
    sourceExists('sub-store.bundle.js')
  ) {
    return {
      sourceName: 'sub-store.bundle.js',
      targetName: 'sub-store.bundle.cjs'
    }
  }

  return {
    sourceName: fileName,
    targetName: fileName
  }
}
