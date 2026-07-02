import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type {
  TianTiAccount,
  TianTiAnnouncementResponse,
  TianTiProfileResponse
} from './gateway-client'

export interface TianTiStoredSession {
  accessToken: string
  refreshToken: string
  expiresAt: string
  updatedAt: string
  profile: TianTiProfileResponse
  account: TianTiAccount
  announcements: TianTiAnnouncementResponse['announcements']
}

export interface FileTianTiSessionStoreOptions {
  sessionFilePath: string
}

function containsPasswordKey(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some((item) => containsPasswordKey(item))
  return Object.entries(value as Record<string, unknown>).some(
    ([key, child]) => key.toLowerCase() === 'password' || containsPasswordKey(child)
  )
}

export class FileTianTiSessionStore {
  constructor(private readonly options: FileTianTiSessionStoreOptions) {}

  async loadSession(): Promise<TianTiStoredSession | null> {
    try {
      const text = await readFile(this.options.sessionFilePath, 'utf8')
      return JSON.parse(text.replace(/^\uFEFF/, '')) as TianTiStoredSession
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  async saveSession(session: TianTiStoredSession): Promise<void> {
    if (containsPasswordKey(session)) {
      throw new Error('TianTi session must not contain password data')
    }
    await mkdir(dirname(this.options.sessionFilePath), { recursive: true })
    await writeFile(this.options.sessionFilePath, JSON.stringify(session, null, 2), 'utf8')
  }

  async clearSession(): Promise<void> {
    await rm(this.options.sessionFilePath, { force: true })
  }
}
